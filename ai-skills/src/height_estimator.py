from __future__ import annotations

from dataclasses import dataclass
from typing import Any, Dict, List, Optional, Tuple

import cv2
import mediapipe as mp
import numpy as np
from ultralytics import YOLO


@dataclass
class HeightEstimate:
    height_cm: int
    confidence: float
    frames_used: int
    method: str


@dataclass
class HeightEstimateFailure:
    code: str
    message: str


# Minimum acceptable confidence for ball / person detections.
MIN_BALL_CONFIDENCE = 0.15
MIN_PERSON_CONFIDENCE = 0.20

# Maximum pixel distance (as a fraction of person-box height) between
# the ball centre and the nearest ankle before we reject the estimate.
MAX_BALL_ANKLE_DISTANCE_RATIO = 0.55

# Fallback shrink factor applied to YOLO bbox when contour detection fails.
# Only used as a last resort.
BBOX_FALLBACK_SHRINK = 0.75


class AutoHeightEstimator:
    """
    Estimates player height from MediaPipe Pose world landmarks.

    Important: monocular estimation is approximate. This class returns a
    confidence score and rejects low-quality estimates.
    """

    def __init__(self):
        self._mp_pose = mp.solutions.pose
        self._football_model = None
        self._football_model_path: Optional[str] = None

    @staticmethod
    def _frame_football_height_cm(
        frame,
        person_box,
        ball_box,
        pose_data: Dict[str, float],
        ball_diameter_cm: float,
        full_body_head_margin_ratio: float,
        full_body_foot_margin_ratio: float,
        min_ankle_visibility: float,
        min_ball_roundness: float,
        min_ball_diameter_px: float,
        min_proximity: float,
    ) -> Optional[Tuple[float, float]]:
        person_height_px_pose = float(pose_data["height_px"])
        bbox_height_px = float(pose_data["bbox_height_px"])
        # Blend pose-based height (more anatomically precise) with bbox.
        # Increase crown-of-head correction: pose gives forehead, not top of skull.
        person_height_px = 0.75 * person_height_px_pose + 0.25 * bbox_height_px
        person_height_px *= 1.06  # Crown + sole correction
        pose_conf = float(pose_data["pose_conf"])

        bx1, by1, bx2, by2 = ball_box
        ball_w = max(1.0, float(bx2 - bx1))
        ball_h = max(1.0, float(by2 - by1))
        ball_diameter_px_bbox = (ball_w + ball_h) / 2.0

        # --- Primary: contour-based ball diameter ---
        contour_diam = AutoHeightEstimator._measure_ball_diameter_contour(frame, ball_box)

        if contour_diam is not None and contour_diam > min_ball_diameter_px:
            ball_diameter_px = float(contour_diam)
        else:
            # Fallback: corrected bbox (YOLO overestimates by 25-40%)
            ball_diameter_px = float(ball_diameter_px_bbox * BBOX_FALLBACK_SHRINK)

        if ball_diameter_px < min_ball_diameter_px:
            return None

        px1, py1, px2, py2 = person_box
        ph = max(1.0, float(py2 - py1))

        head_margin = float(pose_data["head_y_px"] - py1)
        foot_margin = float(py2 - pose_data["foot_y_px"])
        if head_margin > full_body_head_margin_ratio * ph or foot_margin > full_body_foot_margin_ratio * ph:
            return None

        if min(float(pose_data["left_ankle_vis"]), float(pose_data["right_ankle_vis"])) < min_ankle_visibility:
            return None

        ball_roundness = 1.0 - min(1.0, abs(ball_w - ball_h) / max(ball_w, ball_h))
        if ball_roundness < min_ball_roundness:
            return None

        ball_cx = (bx1 + bx2) / 2.0
        ball_cy = (by1 + by2) / 2.0
        pw = max(1.0, float(px2 - px1))
        near_feet_x = 1.0 if (px1 - 0.30 * pw) <= ball_cx <= (px2 + 0.30 * pw) else 0.0
        near_feet_y = 1.0 if (py1 + 0.45 * ph) <= ball_cy <= (py2 + 0.35 * ph) else 0.0
        proximity = 0.5 * near_feet_x + 0.5 * near_feet_y

        if proximity < min_proximity:
            return None

        # --- Perspective correction ---
        foot_y_px = float(pose_data["foot_y_px"])
        ball_below_feet = max(0.0, ball_cy - foot_y_px)
        perspective_factor = 1.0
        if ball_below_feet > 0 and ph > 0:
            perspective_factor = 1.0 / (1.0 + 0.3 * (ball_below_feet / ph))
        ball_diameter_px *= perspective_factor

        est_height_cm = float(np.clip(
            (person_height_px / ball_diameter_px) * float(ball_diameter_cm),
            120.0, 220.0,
        ))
        ball_size_score = float(np.clip((ball_diameter_px - min_ball_diameter_px) / 18.0, 0.0, 1.0))
        # Boost confidence if contour measurement was successful
        contour_bonus = 0.08 if contour_diam is not None else 0.0
        frame_conf = float(
            np.clip(
                0.45 * pose_conf + 0.20 * ball_roundness + 0.15 * proximity
                + 0.10 * ball_size_score + contour_bonus,
                0.0, 1.0,
            )
        )

        return est_height_cm, frame_conf

    def _get_football_model(self, model_path: str):
        if self._football_model is not None and self._football_model_path == model_path:
            return self._football_model

        self._football_model = YOLO(model_path)
        self._football_model_path = model_path
        return self._football_model

    @staticmethod
    def _person_and_ball_boxes(
        frame,
        detector,
        fallback_ball_detector=None,
    ) -> Tuple[
        Optional[Tuple[int, int, int, int]],
        Optional[Tuple[int, int, int, int]],
        float,
        float,
    ]:
        """Detect person and ball boxes.

        Returns (person_box, ball_box, person_confidence, ball_confidence).
        """
        # COCO IDs in YOLOv8n: person=0, sports ball=32
        PERSON_CLS = 0
        BALL_CLS = 32

        try:
            result = detector.predict(frame, conf=0.10, verbose=False)[0]
        except Exception:
            return None, None, 0.0, 0.0

        if result.boxes is None or len(result.boxes) == 0:
            return None, None, 0.0, 0.0

        people = []
        balls = []
        for box in result.boxes:
            xyxy = box.xyxy[0].tolist()
            cls_id = int(box.cls[0].item())
            conf = float(box.conf[0].item())
            x1, y1, x2, y2 = [int(v) for v in xyxy]

            if x2 <= x1 or y2 <= y1:
                continue

            if cls_id == PERSON_CLS:
                area = (x2 - x1) * (y2 - y1)
                people.append((x1, y1, x2, y2, conf, area))
            elif cls_id == BALL_CLS:
                balls.append((x1, y1, x2, y2, conf))

        person_box = None
        person_conf = 0.0
        if people:
            # Prefer largest confident person (likely the main standing subject)
            people.sort(key=lambda p: p[5] * max(0.35, p[4]), reverse=True)
            person_box = people[0][:4]
            person_conf = float(people[0][4])

        ball_box = None
        ball_conf = 0.0
        if not balls and fallback_ball_detector is not None:
            try:
                fb_res = fallback_ball_detector.predict(frame, conf=0.10, verbose=False)[0]
                if fb_res.boxes is not None and len(fb_res.boxes) > 0:
                    for box in fb_res.boxes:
                        xyxy = box.xyxy[0].tolist()
                        conf = float(box.conf[0].item())
                        x1, y1, x2, y2 = [int(v) for v in xyxy]
                        if x2 > x1 and y2 > y1:
                            balls.append((x1, y1, x2, y2, conf))
            except Exception:
                pass

        if balls:
            if person_box is not None:
                px1, py1, px2, py2 = person_box
                pw = px2 - px1
                ph = py2 - py1

                near_person = []
                for bx1, by1, bx2, by2, bconf in balls:
                    cx = (bx1 + bx2) / 2.0
                    cy = (by1 + by2) / 2.0
                    inside_x = (px1 - 0.25 * pw) <= cx <= (px2 + 0.25 * pw)
                    near_y = (py1 + 0.35 * ph) <= cy <= (py2 + 0.35 * ph)
                    if inside_x and near_y:
                        near_person.append((bx1, by1, bx2, by2, bconf))

                if near_person:
                    near_person.sort(key=lambda b: b[4], reverse=True)
                    ball_box = near_person[0][:4]
                    ball_conf = float(near_person[0][4])

            if ball_box is None:
                balls.sort(key=lambda b: b[4], reverse=True)
                ball_box = balls[0][:4]
                ball_conf = float(balls[0][4])

        return person_box, ball_box, person_conf, ball_conf

    def _pose_height_pixels_in_person(self, frame, person_box) -> Optional[Dict[str, Any]]:
        x1, y1, x2, y2 = person_box
        h, w = frame.shape[:2]

        pad_x = int((x2 - x1) * 0.08)
        pad_y = int((y2 - y1) * 0.08)
        rx1 = max(0, x1 - pad_x)
        ry1 = max(0, y1 - pad_y)
        rx2 = min(w, x2 + pad_x)
        ry2 = min(h, y2 + pad_y)

        if (rx2 - rx1) < 40 or (ry2 - ry1) < 80:
            return None

        crop = frame[ry1:ry2, rx1:rx2]
        with self._mp_pose.Pose(
            static_image_mode=True,
            model_complexity=1,
            min_detection_confidence=0.5,
        ) as pose:
            rgb = cv2.cvtColor(crop, cv2.COLOR_BGR2RGB)
            res = pose.process(rgb)
            if not res.pose_landmarks:
                return None

            lm = res.pose_landmarks.landmark
            ch, cw = crop.shape[:2]

            head_ids = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10]
            foot_ids = [27, 28, 29, 30, 31, 32]

            head_y_candidates = [lm[i].y for i in head_ids if lm[i].visibility >= 0.45]
            foot_y_candidates = [lm[i].y for i in foot_ids if lm[i].visibility >= 0.45]

            if not head_y_candidates or not foot_y_candidates:
                return None

            head_y_px = min(head_y_candidates) * ch + ry1
            foot_y_px = max(foot_y_candidates) * ch + ry1
            height_px = float(foot_y_px - head_y_px)

            if height_px < 80:
                return None

            avg_head_vis = float(np.mean([lm[i].visibility for i in head_ids]))
            avg_foot_vis = float(np.mean([lm[i].visibility for i in foot_ids]))
            pose_conf = float(np.clip((avg_head_vis + avg_foot_vis) / 2.0, 0.0, 1.0))

            left_ankle_x = lm[27].x * cw + rx1
            left_ankle_y = lm[27].y * ch + ry1
            right_ankle_x = lm[28].x * cw + rx1
            right_ankle_y = lm[28].y * ch + ry1

            return {
                "height_px": height_px,
                "pose_conf": pose_conf,
                "head_y_px": float(head_y_px),
                "foot_y_px": float(foot_y_px),
                "bbox_height_px": float(y2 - y1),
                "left_ankle_x": float(left_ankle_x),
                "left_ankle_y": float(left_ankle_y),
                "right_ankle_x": float(right_ankle_x),
                "right_ankle_y": float(right_ankle_y),
                "left_ankle_vis": float(lm[27].visibility),
                "right_ankle_vis": float(lm[28].visibility),
                # All landmarks in full-frame coordinates for debug drawing.
                "landmarks": [
                    (float(lm[i].x * cw + rx1), float(lm[i].y * ch + ry1), float(lm[i].visibility))
                    for i in range(33)
                ],
            }

    @staticmethod
    def _measure_ball_diameter_contour(frame, ball_box) -> Optional[float]:
        """Measure ball diameter using edge detection + contour analysis.

        This is **much** more accurate than using the YOLO bounding box,
        which includes padding / shadow / ground and overestimates diameter
        by 25-40%.  The method:
          1. Crops tightly around the YOLO bbox.
          2. Applies Canny edge detection.
          3. Finds contours and ranks them by circularity.
          4. Fits a minimum-enclosing ellipse on the best circular contour.
          5. Returns the average of the ellipse axes as the ball diameter.
        """
        bx1, by1, bx2, by2 = ball_box
        h, w = frame.shape[:2]
        ball_w = max(1, bx2 - bx1)
        ball_h = max(1, by2 - by1)

        # Crop with a small margin (10%) so the ball edges are inside.
        pad = int(max(3, 0.10 * max(ball_w, ball_h)))
        x1 = max(0, bx1 - pad)
        y1 = max(0, by1 - pad)
        x2 = min(w, bx2 + pad)
        y2 = min(h, by2 + pad)

        crop = frame[y1:y2, x1:x2]
        if crop.size == 0 or crop.shape[0] < 10 or crop.shape[1] < 10:
            return None

        # Convert to grayscale and blur to suppress texture noise.
        gray = cv2.cvtColor(crop, cv2.COLOR_BGR2GRAY)
        gray = cv2.GaussianBlur(gray, (5, 5), 1.5)

        # Also try on the saturation channel (footballs are often
        # colourful against a neutral background).
        hsv = cv2.cvtColor(crop, cv2.COLOR_BGR2HSV)
        sat = hsv[:, :, 1]
        sat = cv2.GaussianBlur(sat, (5, 5), 1.5)

        best_diameter: Optional[float] = None
        best_score: float = -1.0

        for channel in [gray, sat]:
            # Multi-threshold Canny to catch different contrast levels.
            for canny_lo, canny_hi in [(30, 100), (50, 150), (80, 200)]:
                edges = cv2.Canny(channel, canny_lo, canny_hi)

                # Dilate edges slightly to close small gaps.
                kernel = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (3, 3))
                edges = cv2.dilate(edges, kernel, iterations=1)

                contours, _ = cv2.findContours(
                    edges, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE,
                )
                if not contours:
                    continue

                for cnt in contours:
                    # Need at least 5 points for ellipse fitting.
                    if len(cnt) < 5:
                        continue

                    area = cv2.contourArea(cnt)
                    perimeter = cv2.arcLength(cnt, True)
                    if perimeter < 1e-6:
                        continue

                    # Circularity = 4π × area / perimeter² (1.0 = perfect circle).
                    circularity = (4.0 * np.pi * area) / (perimeter * perimeter)
                    if circularity < 0.40:
                        continue

                    # Contour must be a reasonable fraction of the crop area
                    # (not a tiny speck or the entire crop).
                    crop_area = float(crop.shape[0] * crop.shape[1])
                    area_ratio = area / max(crop_area, 1.0)
                    if area_ratio < 0.04 or area_ratio > 0.95:
                        continue

                    # Fit an ellipse.
                    ellipse = cv2.fitEllipse(cnt)
                    (cx, cy), (axis_a, axis_b), angle = ellipse

                    # Reject if ellipse center is far from crop center.
                    crop_cx = crop.shape[1] / 2.0
                    crop_cy = crop.shape[0] / 2.0
                    dist = ((cx - crop_cx) ** 2 + (cy - crop_cy) ** 2) ** 0.5
                    max_center_dist = 0.40 * max(crop.shape[:2])
                    if dist > max_center_dist:
                        continue

                    # Reject very elongated ellipses.
                    minor = min(axis_a, axis_b)
                    major = max(axis_a, axis_b)
                    if minor < 1e-6 or major / minor > 2.0:
                        continue

                    diameter = (axis_a + axis_b) / 2.0
                    if diameter < 8.0:
                        continue

                    # Prefer the candidate with highest circularity × area
                    # (large circular contour = most likely the ball).
                    score = circularity * area
                    if score > best_score:
                        best_diameter = diameter
                        best_score = score

        return best_diameter

    @staticmethod
    def _refine_ball_diameter_px(frame, ball_box) -> Optional[float]:
        """Legacy HoughCircles refinement — kept as additional signal."""
        return AutoHeightEstimator._measure_ball_diameter_contour(frame, ball_box)

    @staticmethod
    def _segment_len(lm_a, lm_b) -> float:
        ax, ay, az = lm_a.x, lm_a.y, lm_a.z
        bx, by, bz = lm_b.x, lm_b.y, lm_b.z
        return float(np.sqrt((ax - bx) ** 2 + (ay - by) ** 2 + (az - bz) ** 2))

    @staticmethod
    def _joint_angle_deg(lm_a, lm_b, lm_c) -> Optional[float]:
        ba = np.array([lm_a.x - lm_b.x, lm_a.y - lm_b.y, lm_a.z - lm_b.z], dtype=float)
        bc = np.array([lm_c.x - lm_b.x, lm_c.y - lm_b.y, lm_c.z - lm_b.z], dtype=float)

        ba_n = float(np.linalg.norm(ba))
        bc_n = float(np.linalg.norm(bc))
        if ba_n < 1e-6 or bc_n < 1e-6:
            return None

        cosang = float(np.dot(ba, bc) / (ba_n * bc_n))
        cosang = float(np.clip(cosang, -1.0, 1.0))
        return float(np.degrees(np.arccos(cosang)))

    def _stature_and_quality_from_world_landmarks(self, wlm) -> Optional[Tuple[float, float]]:
        lm = wlm.landmark

        core_ids = [11, 12, 23, 24]
        if any(lm[i].visibility < 0.45 for i in core_ids):
            return None

        shoulder_mid = type("P", (), {
            "x": (lm[11].x + lm[12].x) / 2,
            "y": (lm[11].y + lm[12].y) / 2,
            "z": (lm[11].z + lm[12].z) / 2,
        })()
        hip_mid = type("P", (), {
            "x": (lm[23].x + lm[24].x) / 2,
            "y": (lm[23].y + lm[24].y) / 2,
            "z": (lm[23].z + lm[24].z) / 2,
        })()

        head_candidates = [0, 7, 8]
        visible_heads = [i for i in head_candidates if lm[i].visibility >= 0.45]
        if not visible_heads:
            return None
        head_idx = max(visible_heads, key=lambda i: lm[i].visibility)

        left_leg_ok = all(lm[i].visibility >= 0.45 for i in [23, 25, 27])
        right_leg_ok = all(lm[i].visibility >= 0.45 for i in [24, 26, 28])
        if not left_leg_ok and not right_leg_ok:
            return None

        head_to_shoulder = self._segment_len(lm[head_idx], shoulder_mid)

        trunk_segments = []
        if lm[11].visibility >= 0.45 and lm[23].visibility >= 0.45:
            trunk_segments.append(self._segment_len(lm[11], lm[23]))
        if lm[12].visibility >= 0.45 and lm[24].visibility >= 0.45:
            trunk_segments.append(self._segment_len(lm[12], lm[24]))
        if not trunk_segments:
            return None
        shoulder_to_hip = float(np.mean(trunk_segments))

        leg_lengths = []
        left_leg = None
        right_leg = None
        if left_leg_ok:
            left_leg = self._segment_len(lm[23], lm[25]) + self._segment_len(lm[25], lm[27])
            leg_lengths.append(left_leg)
        if right_leg_ok:
            right_leg = self._segment_len(lm[24], lm[26]) + self._segment_len(lm[26], lm[28])
            leg_lengths.append(right_leg)

        if not leg_lengths:
            return None

        hip_to_ankle = float(np.median(leg_lengths))

        # Add a calibrated correction because head landmark is not crown and ankles are above floor.
        raw_m = head_to_shoulder + shoulder_to_hip + hip_to_ankle
        corrected_m = raw_m * 1.11

        vis_ids = [0, 7, 8, 11, 12, 23, 24, 25, 26, 27, 28]
        vis_score = float(np.mean([lm[i].visibility for i in vis_ids if lm[i].visibility > 0.0]))

        knee_scores = []
        if left_leg_ok:
            l_ang = self._joint_angle_deg(lm[23], lm[25], lm[27])
            if l_ang is not None:
                knee_scores.append(float(np.clip((l_ang - 115.0) / 45.0, 0.0, 1.0)))
        if right_leg_ok:
            r_ang = self._joint_angle_deg(lm[24], lm[26], lm[28])
            if r_ang is not None:
                knee_scores.append(float(np.clip((r_ang - 115.0) / 45.0, 0.0, 1.0)))
        knee_score = float(np.mean(knee_scores)) if knee_scores else 0.4

        torso_dx = abs(shoulder_mid.x - hip_mid.x)
        torso_dy = abs(shoulder_mid.y - hip_mid.y)
        upright_score = float(np.clip(1.0 - min(1.0, torso_dx / max(torso_dy, 1e-6)), 0.0, 1.0))

        if left_leg is not None and right_leg is not None:
            leg_symmetry = 1.0 - min(1.0, abs(left_leg - right_leg) / max(left_leg, right_leg, 1e-6))
        else:
            leg_symmetry = 0.65

        quality = float(
            np.clip(
                0.45 * vis_score + 0.25 * knee_score + 0.15 * upright_score + 0.15 * leg_symmetry,
                0.0,
                1.0,
            )
        )

        return corrected_m, quality

    def _stature_from_world_landmarks(self, wlm) -> Optional[float]:
        est = self._stature_and_quality_from_world_landmarks(wlm)
        if est is None:
            return None
        return est[0]

    @staticmethod
    def _robust_finalize(samples_m: List[float]) -> Optional[Tuple[int, float]]:
        if len(samples_m) < 4:
            return None

        vals = np.array(samples_m, dtype=float)
        q1, q3 = np.percentile(vals, [25, 75])
        iqr = q3 - q1
        lo = q1 - 1.5 * iqr
        hi = q3 + 1.5 * iqr
        clean = vals[(vals >= lo) & (vals <= hi)]

        if len(clean) < 4:
            return None

        median_m = float(np.median(clean))
        std_m = float(np.std(clean))
        cv = std_m / max(median_m, 1e-6)

        height_cm = int(round(median_m * 100.0))
        height_cm = int(np.clip(height_cm, 120, 220))

        sample_score = min(1.0, len(clean) / 20.0)
        stability_score = max(0.0, 1.0 - min(cv, 0.25) / 0.25)
        confidence = float(0.6 * stability_score + 0.4 * sample_score)

        return height_cm, confidence

    def estimate_from_video(
        self,
        video_path: str,
        max_frames: int = 120,
        sample_stride: int = 2,
        min_confidence: float = 0.45,
    ) -> Optional[HeightEstimate]:
        cap = cv2.VideoCapture(video_path)
        if not cap.isOpened():
            return None

        samples_m: List[float] = []
        quality_samples: List[float] = []
        frame_idx = 0

        with self._mp_pose.Pose(
            static_image_mode=False,
            model_complexity=1,
            min_detection_confidence=0.5,
            min_tracking_confidence=0.5,
        ) as pose:
            while cap.isOpened() and frame_idx < max_frames:
                ok, frame = cap.read()
                if not ok:
                    break

                frame_idx += 1
                if frame_idx % sample_stride != 0:
                    continue

                rgb = cv2.cvtColor(frame, cv2.COLOR_BGR2RGB)
                res = pose.process(rgb)
                if not res.pose_world_landmarks:
                    continue

                est_pair = self._stature_and_quality_from_world_landmarks(res.pose_world_landmarks)
                if est_pair is not None:
                    est, quality = est_pair
                    if quality < 0.35:
                        continue
                    samples_m.append(est)
                    quality_samples.append(quality)

        cap.release()

        finalized = self._robust_finalize(samples_m)
        if not finalized:
            return None

        height_cm, confidence = finalized
        if quality_samples:
            confidence = float(np.clip(0.75 * confidence + 0.25 * float(np.mean(quality_samples)), 0.0, 1.0))
        if confidence < min_confidence:
            return None

        return HeightEstimate(
            height_cm=height_cm,
            confidence=confidence,
            frames_used=len(samples_m),
            method="mediapipe_pose_world_video",
        )

    def estimate_from_image(
        self,
        image_path: str,
        min_confidence: float = 0.35,
    ) -> Optional[HeightEstimate]:
        frame = cv2.imread(image_path)
        if frame is None:
            return None

        with self._mp_pose.Pose(
            static_image_mode=True,
            model_complexity=1,
            min_detection_confidence=0.5,
        ) as pose:
            rgb = cv2.cvtColor(frame, cv2.COLOR_BGR2RGB)
            res = pose.process(rgb)
            if not res.pose_world_landmarks:
                return None

            est_pair = self._stature_and_quality_from_world_landmarks(res.pose_world_landmarks)
            if est_pair is None:
                return None
            est_m, quality = est_pair

            if quality < 0.35:
                return None

            height_cm = int(round(np.clip(est_m * 100.0, 120, 220)))
            confidence = float(np.clip(0.30 + 0.70 * quality, 0.0, 1.0))
            if confidence < min_confidence:
                return None

            return HeightEstimate(
                height_cm=height_cm,
                confidence=confidence,
                frames_used=1,
                method="mediapipe_pose_world_image",
            )

    def estimate_from_image_with_football(
        self,
        image_path: str,
        model_path: str,
        ball_model_path: Optional[str] = None,
        ball_diameter_cm: float = 22.0,
        min_confidence: float = 0.45,
    ) -> Optional[HeightEstimate]:
        estimate, _ = self.estimate_from_image_with_football_validated(
            image_path=image_path,
            model_path=model_path,
            ball_model_path=ball_model_path,
            ball_diameter_cm=ball_diameter_cm,
            min_confidence=min_confidence,
        )
        return estimate

    def estimate_from_image_with_football_validated(
        self,
        image_path: str,
        model_path: str,
        ball_model_path: Optional[str] = None,
        ball_diameter_cm: float = 22.0,
        min_confidence: float = 0.45,
    ) -> Tuple[Optional[HeightEstimate], Optional[HeightEstimateFailure]]:
        frame = cv2.imread(image_path)
        if frame is None:
            return None, HeightEstimateFailure(
                code="image_read_failed",
                message="Could not read input image.",
            )

        try:
            detector = self._get_football_model(model_path)
        except Exception:
            return None, HeightEstimateFailure(
                code="detector_load_failed",
                message="Could not load football detector model.",
            )

        fallback_ball_detector = None
        if ball_model_path:
            try:
                fallback_ball_detector = self._get_football_model(ball_model_path)
            except Exception:
                fallback_ball_detector = None

        person_box, ball_box, person_conf, ball_conf = self._person_and_ball_boxes(
            frame,
            detector,
            fallback_ball_detector=fallback_ball_detector,
        )

        # --- Confidence-based rejection with user-friendly messages ---
        if person_box is None:
            return None, HeightEstimateFailure(
                code="person_missing",
                message="Could not detect a person in the photo. Stand fully visible in the frame with good lighting.",
            )
        if person_conf < MIN_PERSON_CONFIDENCE:
            return None, HeightEstimateFailure(
                code="person_low_confidence",
                message=(
                    "Could not detect you clearly enough (confidence too low). "
                    "Stand fully visible in the frame with good lighting and no obstructions."
                ),
            )

        if ball_box is None:
            return None, HeightEstimateFailure(
                code="ball_missing",
                message="Could not detect a football in the photo. Place a clear football on the ground near your feet.",
            )
        if ball_conf < MIN_BALL_CONFIDENCE:
            return None, HeightEstimateFailure(
                code="ball_low_confidence",
                message=(
                    "Football detected with very low confidence. "
                    "Place the football clearly on the ground near your feet with good lighting."
                ),
            )

        pose_data = self._pose_height_pixels_in_person(frame, person_box)
        if pose_data is None:
            return None, HeightEstimateFailure(
                code="pose_not_reliable",
                message="Could not detect reliable head and feet landmarks. Retake with full body visible.",
            )

        # --- Ball-too-far-from-ankles check ---
        bx1, by1, bx2, by2 = ball_box
        ball_cx = (bx1 + bx2) / 2.0
        ball_cy = (by1 + by2) / 2.0
        l_ax = float(pose_data["left_ankle_x"])
        l_ay = float(pose_data["left_ankle_y"])
        r_ax = float(pose_data["right_ankle_x"])
        r_ay = float(pose_data["right_ankle_y"])
        dist_left = ((ball_cx - l_ax) ** 2 + (ball_cy - l_ay) ** 2) ** 0.5
        dist_right = ((ball_cx - r_ax) ** 2 + (ball_cy - r_ay) ** 2) ** 0.5
        nearest_ankle_dist = min(dist_left, dist_right)
        px1, py1, px2, py2 = person_box
        ph = max(1.0, float(py2 - py1))
        if nearest_ankle_dist > MAX_BALL_ANKLE_DISTANCE_RATIO * ph:
            return None, HeightEstimateFailure(
                code="ball_too_far",
                message=(
                    "The football appears too far from your feet. "
                    "Place it right next to one ankle for accurate height measurement."
                ),
            )

        frame_est = self._frame_football_height_cm(
            frame=frame,
            person_box=person_box,
            ball_box=ball_box,
            pose_data=pose_data,
            ball_diameter_cm=ball_diameter_cm,
            full_body_head_margin_ratio=0.25,
            full_body_foot_margin_ratio=0.22,
            min_ankle_visibility=0.25,
            min_ball_roundness=0.45,
            min_ball_diameter_px=6.0,
            min_proximity=0.55,
        )
        if frame_est is None:
            return None, HeightEstimateFailure(
                code="photo_geometry_invalid",
                message=(
                    "Photo geometry is invalid. Keep full body visible, football clear and near ankles, "
                    "with both feet on ground."
                ),
            )

        est_height_cm_f, confidence = frame_est
        est_height_cm = int(round(est_height_cm_f))

        if confidence < min_confidence:
            return None, HeightEstimateFailure(
                code="low_confidence",
                message="Photo quality/geometry is not stable enough. Retake with camera level and full body visible.",
            )

        return HeightEstimate(
            height_cm=est_height_cm,
            confidence=confidence,
            frames_used=1,
            method="football_reference_photo",
        ), None

    def estimate_from_video_with_football(
        self,
        video_path: str,
        model_path: str,
        ball_model_path: Optional[str] = None,
        ball_diameter_cm: float = 22.0,
        max_frames: int = 140,
        sample_stride: int = 3,
        min_confidence: float = 0.45,
    ) -> Optional[HeightEstimate]:
        cap = cv2.VideoCapture(video_path)
        if not cap.isOpened():
            return None

        try:
            detector = self._get_football_model(model_path)
        except Exception:
            cap.release()
            return None

        fallback_ball_detector = None
        if ball_model_path:
            try:
                fallback_ball_detector = self._get_football_model(ball_model_path)
            except Exception:
                fallback_ball_detector = None

        sample_heights_m: List[float] = []
        frame_confs: List[float] = []
        frame_idx = 0

        while cap.isOpened() and frame_idx < max_frames:
            ok, frame = cap.read()
            if not ok:
                break

            frame_idx += 1
            if frame_idx % sample_stride != 0:
                continue

            person_box, ball_box, _p_conf, _b_conf = self._person_and_ball_boxes(
                frame,
                detector,
                fallback_ball_detector=fallback_ball_detector,
            )
            if person_box is None or ball_box is None:
                continue

            pose_data = self._pose_height_pixels_in_person(frame, person_box)
            if pose_data is None:
                continue

            frame_est = self._frame_football_height_cm(
                frame=frame,
                person_box=person_box,
                ball_box=ball_box,
                pose_data=pose_data,
                ball_diameter_cm=ball_diameter_cm,
                full_body_head_margin_ratio=0.33,
                full_body_foot_margin_ratio=0.30,
                min_ankle_visibility=0.20,
                min_ball_roundness=0.35,
                min_ball_diameter_px=5.0,
                min_proximity=0.50,
            )
            if frame_est is None:
                continue

            est_height_cm, frame_conf = frame_est
            if frame_conf < 0.35:
                continue

            sample_heights_m.append(float(est_height_cm) / 100.0)
            frame_confs.append(float(frame_conf))

        cap.release()

        finalized = self._robust_finalize(sample_heights_m)
        if not finalized:
            return None

        height_cm, robust_conf = finalized
        frame_conf_avg = float(np.mean(frame_confs)) if frame_confs else 0.0
        confidence = float(np.clip(0.70 * robust_conf + 0.30 * frame_conf_avg, 0.0, 1.0))

        if confidence < min_confidence:
            return None

        return HeightEstimate(
            height_cm=height_cm,
            confidence=confidence,
            frames_used=len(sample_heights_m),
            method="football_reference_video",
        )