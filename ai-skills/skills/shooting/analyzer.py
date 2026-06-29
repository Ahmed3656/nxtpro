import math
from collections import deque
from dataclasses import dataclass
from typing import Dict, List, Optional, Tuple

import cv2
import numpy as np


BBox = Tuple[int, int, int, int]
Point = Tuple[float, float]


@dataclass
class ShootingConfig:
    ball_class_id: int = 0
    goal_class_id: int = 2
    conf_threshold: float = 0.12
    iou_threshold: float = 0.45
    gating_distance_px: float = 130.0
    max_missed_frames: int = 12
    shot_speed_threshold_px_s: float = 240.0
    post_bar_margin_px: int = 14
    fps_fallback: int = 30
    min_ball_conf: float = 0.16
    min_ball_area_ratio: float = 0.000015
    max_ball_area_ratio: float = 0.02
    bootstrap_min_consecutive: int = 2
    bootstrap_distance_px: float = 78.0
    max_step_ratio: float = 0.18
    flow_max_step_ratio: float = 0.14
    max_reasonable_speed_px_s: float = 2600.0
    speed_outlier_factor: float = 2.8
    speed_history_window: int = 6
    trajectory_min_points: int = 5


class BallKalmanTracker:
    def __init__(self, config: ShootingConfig):
        self.config = config
        self.kf = cv2.KalmanFilter(4, 2)
        self.kf.transitionMatrix = np.array(
            [[1, 0, 1, 0], [0, 1, 0, 1], [0, 0, 1, 0], [0, 0, 0, 1]],
            dtype=np.float32,
        )
        self.kf.measurementMatrix = np.array(
            [[1, 0, 0, 0], [0, 1, 0, 0]],
            dtype=np.float32,
        )
        self.kf.processNoiseCov = np.eye(4, dtype=np.float32) * 0.03
        self.kf.measurementNoiseCov = np.eye(2, dtype=np.float32) * 0.5
        self.kf.errorCovPost = np.eye(4, dtype=np.float32)

        self.initialized = False
        self.missed_frames = 0
        self.last_center: Optional[Point] = None
        self.bootstrap_center: Optional[Point] = None
        self.bootstrap_hits = 0

    @staticmethod
    def _distance(a: Point, b: Point) -> float:
        return math.hypot(a[0] - b[0], a[1] - b[1])

    @staticmethod
    def _bbox_center(bbox: BBox) -> Point:
        x1, y1, x2, y2 = bbox
        return ((x1 + x2) / 2.0, (y1 + y2) / 2.0)

    @staticmethod
    def _bbox_size(bbox: BBox) -> Tuple[float, float]:
        x1, y1, x2, y2 = bbox
        return (max(4.0, x2 - x1), max(4.0, y2 - y1))

    def _initialize(self, center: Point):
        self.kf.statePost = np.array(
            [[np.float32(center[0])], [np.float32(center[1])], [0.0], [0.0]],
            dtype=np.float32,
        )
        self.initialized = True
        self.missed_frames = 0
        self.last_center = center
        self.bootstrap_center = None
        self.bootstrap_hits = 0

    def correct_with_point(self, center: Point):
        if not self.initialized:
            self._initialize(center)
            return

        measure = np.array([[np.float32(center[0])], [np.float32(center[1])]], dtype=np.float32)
        self.kf.correct(measure)
        self.last_center = center
        self.missed_frames = 0

    def _predict_center(self) -> Optional[Point]:
        if not self.initialized:
            return None

        pred = self.kf.predict()
        return (float(pred[0][0]), float(pred[1][0]))

    def update(self, detections: List[Dict]) -> Tuple[Optional[Point], Optional[BBox], str, float]:
        predicted_center = self._predict_center()

        chosen_det = None
        if detections:
            if predicted_center is None:
                confident = [d for d in detections if d["conf"] >= self.config.min_ball_conf]
                if confident:
                    chosen_det = max(confident, key=lambda d: d["conf"])
            else:
                closest = min(
                    detections,
                    key=lambda d: self._distance(d["center"], predicted_center),
                )
                if self._distance(closest["center"], predicted_center) <= self.config.gating_distance_px:
                    chosen_det = closest

        if chosen_det is not None:
            center = chosen_det["center"]
            measure = np.array([[np.float32(center[0])], [np.float32(center[1])]], dtype=np.float32)

            if not self.initialized:
                if self.bootstrap_center is None:
                    self.bootstrap_center = center
                    self.bootstrap_hits = 1
                    return None, None, "bootstrap", float(chosen_det["conf"])

                dist = self._distance(center, self.bootstrap_center)
                if dist <= self.config.bootstrap_distance_px:
                    self.bootstrap_hits += 1
                    alpha = 1.0 / max(1, self.bootstrap_hits)
                    self.bootstrap_center = (
                        (1 - alpha) * self.bootstrap_center[0] + alpha * center[0],
                        (1 - alpha) * self.bootstrap_center[1] + alpha * center[1],
                    )
                else:
                    self.bootstrap_center = center
                    self.bootstrap_hits = 1

                if self.bootstrap_hits < self.config.bootstrap_min_consecutive:
                    return None, None, "bootstrap", float(chosen_det["conf"])

                self._initialize(center)
            self.kf.correct(measure)

            self.last_center = center
            self.missed_frames = 0
            return center, chosen_det["bbox"], "detected", float(chosen_det["conf"])

        if self.initialized and self.missed_frames < self.config.max_missed_frames:
            self.missed_frames += 1
            if predicted_center is None:
                predicted_center = self.last_center

            if predicted_center is None:
                return None, None, "lost", 0.0

            self.last_center = predicted_center
            px, py = predicted_center
            return (px, py), None, "predicted", 0.0

        self.initialized = False
        self.last_center = None
        self.bootstrap_center = None
        self.bootstrap_hits = 0
        return None, None, "lost", 0.0


class GoalBoxSmoother:
    def __init__(self, max_history: int = 8):
        self.history = deque(maxlen=max_history)

    def update(self, goal_detections: List[Dict]) -> Optional[BBox]:
        if goal_detections:
            best = max(goal_detections, key=lambda d: d["conf"])
            self.history.append(best["bbox"])
        return self.get()

    def get(self) -> Optional[BBox]:
        if not self.history:
            return None

        data = np.array(list(self.history), dtype=np.float32)
        mean_box = np.mean(data, axis=0)
        return tuple(int(v) for v in mean_box)


class ShootingAnalyzer:
    def __init__(self, model, config: Optional[ShootingConfig] = None):
        self.model = model
        self.config = config or ShootingConfig()
        self.ball_tracker = BallKalmanTracker(self.config)
        self.goal_smoother = GoalBoxSmoother()
        self.ball_area_history: deque = deque(maxlen=20)

    @staticmethod
    def _center_from_bbox(bbox: BBox) -> Point:
        x1, y1, x2, y2 = bbox
        return ((x1 + x2) / 2.0, (y1 + y2) / 2.0)

    @staticmethod
    def _distance(a: Point, b: Point) -> float:
        return math.hypot(a[0] - b[0], a[1] - b[1])

    @staticmethod
    def _rect_distance(point: Point, box: BBox) -> float:
        x, y = point
        x1, y1, x2, y2 = box
        dx = max(x1 - x, 0.0, x - x2)
        dy = max(y1 - y, 0.0, y - y2)
        return math.hypot(dx, dy)

    @staticmethod
    def _bbox_area(bbox: BBox) -> float:
        x1, y1, x2, y2 = bbox
        return max(1.0, float((x2 - x1) * (y2 - y1)))

    @staticmethod
    def _bbox_aspect_ratio(bbox: BBox) -> float:
        x1, y1, x2, y2 = bbox
        w = max(1.0, float(x2 - x1))
        h = max(1.0, float(y2 - y1))
        ratio = max(w / h, h / w)
        return ratio

    def _is_candidate_plausible(self, det: Dict, width: int, height: int) -> bool:
        bbox = det["bbox"]
        area = self._bbox_area(bbox)
        area_ratio = area / max(1.0, float(width * height))
        if area_ratio < self.config.min_ball_area_ratio or area_ratio > self.config.max_ball_area_ratio:
            return False

        if det["conf"] < self.config.min_ball_conf:
            return False

        if self._bbox_aspect_ratio(bbox) > 2.9:
            return False

        if len(self.ball_area_history) >= 5:
            med = float(np.median(np.array(self.ball_area_history, dtype=np.float32)))
            if med > 0:
                rel = area / med
                if rel < 0.33 or rel > 3.2:
                    return False

        return True

    def _filter_ball_candidates(self, ball_dets: List[Dict], width: int, height: int) -> List[Dict]:
        return [d for d in ball_dets if self._is_candidate_plausible(d, width, height)]

    def _track_with_optical_flow(
        self,
        prev_gray,
        gray,
        prev_center: Point,
        flow_max_step_px: float,
    ) -> Optional[Point]:
        p0 = np.array([[[np.float32(prev_center[0]), np.float32(prev_center[1])]]], dtype=np.float32)
        p1, st, _ = cv2.calcOpticalFlowPyrLK(
            prev_gray,
            gray,
            p0,
            None,
            winSize=(19, 19),
            maxLevel=2,
            criteria=(cv2.TERM_CRITERIA_EPS | cv2.TERM_CRITERIA_COUNT, 20, 0.03),
        )

        if p1 is None or st is None or st[0][0] != 1:
            return None

        cx, cy = float(p1[0][0][0]), float(p1[0][0][1])
        if not np.isfinite(cx) or not np.isfinite(cy):
            return None

        if self._distance(prev_center, (cx, cy)) > flow_max_step_px:
            return None

        return (cx, cy)

    def _is_speed_reasonable(self, speed_px_s: float, speed_history: deque) -> bool:
        if speed_px_s > self.config.max_reasonable_speed_px_s:
            return False

        if len(speed_history) < 3:
            return True

        med = float(np.median(np.array(speed_history, dtype=np.float32)))
        threshold = med * self.config.speed_outlier_factor + 120.0
        return speed_px_s <= threshold

    def _estimate_impact_point(self, trajectory: List[Dict], goal_box: Optional[BBox]) -> Optional[Point]:
        if not trajectory:
            return None

        points = [(float(p["x"]), float(p["y"])) for p in trajectory]
        if goal_box is None:
            return points[-1]

        gx1, gy1, gx2, gy2 = goal_box

        inside = [pt for pt in points if gx1 <= pt[0] <= gx2 and gy1 <= pt[1] <= gy2]
        if inside:
            return inside[0]

        return min(points, key=lambda pt: self._rect_distance(pt, goal_box))

    def _trajectory_quality(self, tracking_conf: float, trajectory_len: int, jump_rejections: int) -> str:
        if tracking_conf >= 0.72 and trajectory_len >= 8 and jump_rejections <= 2:
            return "high"
        if tracking_conf >= 0.50 and trajectory_len >= 5 and jump_rejections <= 6:
            return "medium"
        return "low"

    def _should_treat_as_goal(self, cls_id: int) -> bool:
        if cls_id == self.config.goal_class_id:
            return True

        names = getattr(self.model, "names", {})
        if isinstance(names, dict):
            label = str(names.get(cls_id, "")).lower()
        elif isinstance(names, list) and 0 <= cls_id < len(names):
            label = str(names[cls_id]).lower()
        else:
            label = ""

        return any(token in label for token in ("goal", "post", "net"))

    def _detect_frame(self, frame) -> Dict[str, List[Dict]]:
        results = self.model(
            frame,
            conf=self.config.conf_threshold,
            iou=self.config.iou_threshold,
            verbose=False,
        )[0]

        ball_dets: List[Dict] = []
        goal_dets: List[Dict] = []

        if results.boxes is None:
            return {"ball": ball_dets, "goal": goal_dets}

        boxes = results.boxes.xyxy.cpu().numpy()
        confs = results.boxes.conf.cpu().numpy()
        classes = results.boxes.cls.cpu().numpy().astype(int)

        for box, conf, cls_id in zip(boxes, confs, classes):
            x1, y1, x2, y2 = [int(v) for v in box]
            bbox = (x1, y1, x2, y2)
            item = {
                "bbox": bbox,
                "center": self._center_from_bbox(bbox),
                "conf": float(conf),
                "cls_id": int(cls_id),
            }

            if cls_id == self.config.ball_class_id:
                ball_dets.append(item)
            elif self._should_treat_as_goal(cls_id):
                goal_dets.append(item)

        return {"ball": ball_dets, "goal": goal_dets}

    def _classify_target_zone(self, point: Point, goal_box: BBox) -> str:
        gx1, gy1, gx2, gy2 = goal_box
        width = max(1.0, gx2 - gx1)
        height = max(1.0, gy2 - gy1)
        rx = (point[0] - gx1) / width
        ry = (point[1] - gy1) / height

        if rx < 0.5:
            side = "left"
        else:
            side = "right"

        if ry < 0.35:
            row = "top"
        elif ry > 0.65:
            row = "bottom"
        else:
            row = "middle"

        return f"{row}_{side}" if row != "middle" else "center"

    def _classify_outcome(self, final_point: Optional[Point], goal_box: Optional[BBox]) -> Dict[str, str]:
        if final_point is None:
            return {"outcome": "unknown", "target_zone": "unknown"}
        if goal_box is None:
            return {"outcome": "unknown_goal", "target_zone": "unknown"}

        x, y = final_point
        gx1, gy1, gx2, gy2 = goal_box
        margin = self.config.post_bar_margin_px

        inside = gx1 <= x <= gx2 and gy1 <= y <= gy2
        near_post = (abs(x - gx1) <= margin or abs(x - gx2) <= margin) and (gy1 - margin <= y <= gy2 + margin)
        near_bar = abs(y - gy1) <= margin and (gx1 - margin <= x <= gx2 + margin)

        if inside:
            return {
                "outcome": "goal",
                "target_zone": self._classify_target_zone(final_point, goal_box),
            }
        if near_post or near_bar:
            return {"outcome": "post_or_bar", "target_zone": "frame_contact"}
        return {"outcome": "outside", "target_zone": "missed_goal"}

    @staticmethod
    def _compose_score(outcome: str, zone: str, peak_speed_px_s: float, tracking_conf: float) -> int:
        base = {
            "goal": 65,
            "post_or_bar": 45,
            "outside": 22,
            "unknown": 10,
            "unknown_goal": 12,
        }.get(outcome, 10)

        zone_bonus = {
            "top_left": 16,
            "top_right": 16,
            "bottom_left": 11,
            "bottom_right": 11,
            "center": 7,
            "frame_contact": 6,
            "missed_goal": 0,
            "unknown": 0,
        }.get(zone, 0)

        speed_bonus = min(12.0, peak_speed_px_s / 55.0)
        tracking_bonus = 8.0 * max(0.0, min(1.0, tracking_conf))

        total = base + zone_bonus + speed_bonus + tracking_bonus
        return int(max(0, min(99, round(total))))

    def _draw_overlay(
        self,
        frame,
        goal_box: Optional[BBox],
        tracked_center: Optional[Point],
        source: str,
        trajectory: List[Dict],
        info_label: str,
    ):
        canvas = frame.copy()

        if goal_box is not None:
            gx1, gy1, gx2, gy2 = goal_box
            cv2.rectangle(canvas, (gx1, gy1), (gx2, gy2), (0, 220, 255), 2)
            cv2.putText(canvas, "GOAL", (gx1, max(20, gy1 - 6)), cv2.FONT_HERSHEY_SIMPLEX, 0.55, (0, 220, 255), 2)

        if len(trajectory) > 1:
            for i in range(1, len(trajectory)):
                p1 = (int(trajectory[i - 1]["x"]), int(trajectory[i - 1]["y"]))
                p2 = (int(trajectory[i]["x"]), int(trajectory[i]["y"]))
                cv2.line(canvas, p1, p2, (60, 255, 120), 2)

        if tracked_center is not None:
            cx, cy = int(tracked_center[0]), int(tracked_center[1])
            color = (0, 255, 0) if source == "detected" else (30, 144, 255)
            cv2.circle(canvas, (cx, cy), 6, color, -1)
            cv2.circle(canvas, (cx, cy), 10, (255, 255, 255), 1)

        cv2.putText(canvas, info_label, (16, 30), cv2.FONT_HERSHEY_SIMPLEX, 0.7, (255, 255, 255), 2)
        return canvas

    def analyze_video(self, video_path: str, output_path: str, progress_callback=None) -> Dict:
        cap = cv2.VideoCapture(video_path)
        if not cap.isOpened():
            raise ValueError("Could not open input video")

        width = int(cap.get(cv2.CAP_PROP_FRAME_WIDTH))
        height = int(cap.get(cv2.CAP_PROP_FRAME_HEIGHT))
        fps_raw = int(cap.get(cv2.CAP_PROP_FPS))
        fps = fps_raw if fps_raw > 0 else self.config.fps_fallback
        total_frames = max(1, int(cap.get(cv2.CAP_PROP_FRAME_COUNT)))

        out = cv2.VideoWriter(output_path, cv2.VideoWriter_fourcc(*"avc1"), fps, (width, height))
        if not out.isOpened():
            out = cv2.VideoWriter(output_path, cv2.VideoWriter_fourcc(*"mp4v"), fps, (width, height))

        frame_idx = 0
        prev_gray = None
        last_valid_center: Optional[Point] = None

        shot_started = False
        shot_start_frame: Optional[int] = None
        shot_end_frame: Optional[int] = None

        detected_frames = 0
        tracked_frames = 0
        predicted_frames = 0
        flow_frames = 0
        bootstrap_frames = 0
        goal_detected_frames = 0
        jump_rejections = 0

        speeds_px_s: List[float] = []
        speed_history: deque = deque(maxlen=self.config.speed_history_window)
        trajectory: List[Dict] = []
        fast_run = 0

        max_step_px = max(width, height) * self.config.max_step_ratio
        flow_max_step_px = max(width, height) * self.config.flow_max_step_ratio

        while cap.isOpened():
            ok, frame = cap.read()
            if not ok:
                break

            frame_idx += 1
            gray = cv2.cvtColor(frame, cv2.COLOR_BGR2GRAY)
            detections = self._detect_frame(frame)

            goal_box = self.goal_smoother.update(detections["goal"])
            if goal_box is not None:
                goal_detected_frames += 1

            ball_candidates = self._filter_ball_candidates(detections["ball"], width, height)
            center, bbox, source, conf = self.ball_tracker.update(ball_candidates)

            if source == "bootstrap":
                bootstrap_frames += 1

            # Fallback: optical flow when detector is weak/missing.
            if (center is None or source in ("predicted", "lost")) and prev_gray is not None and last_valid_center is not None:
                flow_center = self._track_with_optical_flow(prev_gray, gray, last_valid_center, flow_max_step_px)
                if flow_center is not None:
                    center = flow_center
                    source = "flow"
                    conf = max(conf, 0.35)
                    self.ball_tracker.correct_with_point(flow_center)

            speed = 0.0
            if center is not None and last_valid_center is not None:
                step_px = self._distance(center, last_valid_center)
                speed = step_px * fps

                # Reject impossible jumps before using point in metrics/trajectory.
                if step_px > max_step_px or not self._is_speed_reasonable(speed, speed_history):
                    center = None
                    bbox = None
                    source = "jump_rejected"
                    conf = 0.0
                    jump_rejections += 1

            if center is not None:
                tracked_frames += 1
                if source == "detected":
                    detected_frames += 1
                elif source == "predicted":
                    predicted_frames += 1
                elif source == "flow":
                    flow_frames += 1

                if bbox is not None:
                    self.ball_area_history.append(self._bbox_area(bbox))

                if last_valid_center is not None and speed > 0:
                    speeds_px_s.append(speed)
                    speed_history.append(speed)

                last_valid_center = center

                if not shot_started and speed >= self.config.shot_speed_threshold_px_s:
                    fast_run += 1
                else:
                    fast_run = max(0, fast_run - 1)

                if not shot_started and fast_run >= 2:
                    shot_started = True
                    shot_start_frame = max(1, frame_idx - 1)

                if shot_started:
                    shot_end_frame = frame_idx
                    trajectory.append(
                        {
                            "frame": frame_idx,
                            "x": float(center[0]),
                            "y": float(center[1]),
                            "speed_px_s": float(speed),
                            "source": source,
                            "conf": float(conf),
                        }
                    )
            else:
                if source == "predicted":
                    predicted_frames += 1
                fast_run = max(0, fast_run - 1)

            status_label = "Ball: Tracking"
            if source == "predicted":
                status_label = "Ball: Predicted"
            elif source == "lost":
                status_label = "Ball: Lost"
            elif source == "flow":
                status_label = "Ball: Optical Flow"
            elif source == "bootstrap":
                status_label = "Ball: Bootstrap"
            elif source == "jump_rejected":
                status_label = "Ball: Jump Rejected"

            frame = self._draw_overlay(frame, goal_box, center, source, trajectory, status_label)
            out.write(frame)

            if progress_callback and frame_idx % 5 == 0:
                progress_callback(min(0.99, frame_idx / total_frames), f"Tracking shot ({frame_idx}/{total_frames})")

            prev_gray = gray

        cap.release()
        out.release()

        final_point = self._estimate_impact_point(trajectory, self.goal_smoother.get())

        goal_box = self.goal_smoother.get()
        if len(trajectory) < self.config.trajectory_min_points:
            outcome_data = {"outcome": "unknown", "target_zone": "unknown"}
        else:
            outcome_data = self._classify_outcome(final_point, goal_box)

        peak_speed = max(speeds_px_s) if speeds_px_s else 0.0
        avg_speed = float(np.mean(speeds_px_s)) if speeds_px_s else 0.0

        weighted_good = detected_frames + 0.6 * flow_frames
        tracking_conf = (weighted_good / tracked_frames) if tracked_frames > 0 else 0.0
        goal_detect_ratio = (goal_detected_frames / max(1, frame_idx))

        trajectory_quality = self._trajectory_quality(tracking_conf, len(trajectory), jump_rejections)

        quality_score = self._compose_score(
            outcome_data["outcome"],
            outcome_data["target_zone"],
            min(peak_speed, self.config.max_reasonable_speed_px_s),
            tracking_conf,
        )

        if progress_callback:
            progress_callback(1.0, "Shooting analysis complete")

        return {
            "video": output_path,
            "fps": fps,
            "total_frames": frame_idx,
            "shot_detected": bool(shot_started),
            "shot_start_frame": shot_start_frame,
            "shot_end_frame": shot_end_frame,
            "outcome": outcome_data["outcome"],
            "target_zone": outcome_data["target_zone"],
            "peak_ball_speed_px_s": round(float(peak_speed), 2),
            "avg_ball_speed_px_s": round(float(avg_speed), 2),
            "tracking_confidence": round(float(tracking_conf), 3),
            "goal_detected_ratio": round(float(goal_detect_ratio), 3),
            "quality_score": int(quality_score),
            "trajectory_quality": trajectory_quality,
            "goal_box": list(goal_box) if goal_box is not None else None,
            "impact_point": None if final_point is None else [round(float(final_point[0]), 2), round(float(final_point[1]), 2)],
            "diagnostics": {
                "detected_frames": int(detected_frames),
                "tracked_frames": int(tracked_frames),
                "predicted_frames": int(predicted_frames),
                "flow_frames": int(flow_frames),
                "bootstrap_frames": int(bootstrap_frames),
                "jump_rejections": int(jump_rejections),
                "valid_speed_samples": int(len(speeds_px_s)),
            },
            "trajectory": trajectory,
        }
