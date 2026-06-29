import numpy as np
import math
from deep_sort_realtime.deepsort_tracker import DeepSort

class PassUtils:
    @staticmethod
    def ball_center(bbox):
        x1, y1, x2, y2 = bbox
        return ((x1 + x2) / 2, (y1 + y2) / 2)

    @staticmethod
    def feet_center(bbox):
        x1, y1, x2, y2 = bbox
        return ((x1 + x2) / 2, y2)

    @staticmethod
    def euclidean(p1, p2):
        return math.sqrt((p1[0] - p2[0])**2 + (p1[1] - p2[1])**2)

    @staticmethod
    def normalized_ball_player_distance(ball_bbox, player_bbox):
        bc = PassUtils.ball_center(ball_bbox)
        fc = PassUtils.feet_center(player_bbox)

        dist = PassUtils.euclidean(bc, fc)

        px1, py1, px2, py2 = player_bbox
        pw, ph = px2 - px1, py2 - py1
        player_diag = np.sqrt(pw ** 2 + ph ** 2)

        bx1, by1, bx2, by2 = ball_bbox
        bw, bh = bx2 - bx1, by2 - by1
        ball_size = np.sqrt(bw ** 2 + bh ** 2)

        return dist / max(player_diag + 0.5 * ball_size, 1.0)

class PassScorer:
    @staticmethod
    def compute_pass_score(accuracy, speed):
        """FIFA-like pass scoring."""
        scaled_acc = accuracy ** 1.5
        speed_norm = min(speed / 20.0, 1.0)
        score = 100 * (0.7 * scaled_acc + 0.3 * speed_norm)
        return max(0, min(100, score))

    @staticmethod
    def directional_accuracy(pass_event):
        positions = pass_event["ball_positions"]
        if len(positions) < 2:
            return 0

        ball_start = positions[0]
        ball_end = positions[-1]

        pass_vec = (ball_end[0] - ball_start[0], ball_end[1] - ball_start[1])
        pass_length = math.hypot(pass_vec[0], pass_vec[1])
        if pass_length == 0:
            return 1.0

        pass_dir = (pass_vec[0] / pass_length, pass_vec[1] / pass_length)

        start = pass_event["receiver_start_feet"]
        end = pass_event["receiver_end_feet"]
        recv_vec = (end[0] - start[0], end[1] - start[1])

        parallel = (recv_vec[0] * pass_dir[0] + recv_vec[1] * pass_dir[1])
        perp_vec = (
            recv_vec[0] - parallel * pass_dir[0],
            recv_vec[1] - parallel * pass_dir[1]
        )

        sideways_error = math.hypot(perp_vec[0], perp_vec[1])
        rx1, ry1, rx2, ry2 = pass_event["receiver_bbox"]
        receiver_height = max(1, ry2 - ry1)

        NOISE_TOLERANCE = 5
        effective_error = max(0, sideways_error - NOISE_TOLERANCE)

        accuracy = 1.0 - min(effective_error / receiver_height, 1.0)
        return accuracy

    @staticmethod
    def extract_pass_features(pass_event):
        positions = pass_event["ball_positions"]
        if len(positions) < 2:
            return None

        total_distance = 0
        for i in range(1, len(positions)):
            total_distance += PassUtils.euclidean(positions[i - 1], positions[i])

        duration_frames = pass_event["end_frame"] - pass_event["start_frame"]
        if duration_frames <= 0:
            return None

        speed = total_distance / duration_frames
        accuracy = PassScorer.directional_accuracy(pass_event)
        score = PassScorer.compute_pass_score(accuracy, speed)

        return {
            "from": pass_event["from"],
            "to": pass_event["to"],
            "speed": speed,
            "accuracy": accuracy,
            "score": score,
            "distance": total_distance 
        }

class TrackerEngine:
    def __init__(self, model, device=None):
        self.model = model
        self.device = device
        
        self.tracker = DeepSort(
            max_age=30,
            n_init=3,
            max_iou_distance=0.7,
            nms_max_overlap=0.7
        )

        self.PLAYER_CLASS_ID = 1
        self.BALL_CLASS_ID = 0
        self.MIN_PLAYER_AREA = 2000
        self.MAX_PLAYERS = 2
        self.last_player_positions = {0: None, 1: None}

    def process_frame(self, frame):
        infer_kwargs = {"conf": 0.25, "iou": 0.45}
        if self.device is not None:
            infer_kwargs["device"] = self.device

        results = self.model(frame, **infer_kwargs)[0]

        player_dets = []
        ball = None

        if results.boxes is not None:
            boxes = results.boxes.xyxy.cpu().numpy()
            scores = results.boxes.conf.cpu().numpy()
            classes = results.boxes.cls.cpu().numpy().astype(int)

            for (x1, y1, x2, y2), conf, cls in zip(boxes, scores, classes):
                w, h = x2 - x1, y2 - y1
                area = w * h

                if cls == self.PLAYER_CLASS_ID and area > self.MIN_PLAYER_AREA:
                    player_dets.append((conf, x1, y1, x2, y2))

                elif cls == self.BALL_CLASS_ID:
                    if ball is None or conf > ball["conf"]:
                        ball = {
                            "bbox": (int(x1), int(y1), int(x2), int(y2)),
                            "conf": conf
                        }

        player_dets.sort(reverse=True, key=lambda x: x[0])
        player_dets = player_dets[:self.MAX_PLAYERS]

        detections = []
        for conf, x1, y1, x2, y2 in player_dets:
            detections.append([
                [float(x1), float(y1), float(x2 - x1), float(y2 - y1)],
                float(conf),
                self.PLAYER_CLASS_ID
            ])

        tracks = self.tracker.update_tracks(detections, frame=frame)

        tracked_players = []
        for track in tracks:
            if not track.is_confirmed():
                continue
            x1, y1, x2, y2 = map(int, track.to_ltrb())
            tracked_players.append({"bbox": (x1, y1, x2, y2)})

        players = []
        if len(tracked_players) == 2:
            tracked_players.sort(key=lambda p: p["bbox"][0])
            for i, p in enumerate(tracked_players):
                players.append({"id": i, "bbox": p["bbox"]})
                self.last_player_positions[i] = p["bbox"]

        elif len(tracked_players) == 1:
            p = tracked_players[0]
            cx = (p["bbox"][0] + p["bbox"][2]) / 2

            if self.last_player_positions[0] is None:
                pid = 0
            elif self.last_player_positions[1] is None:
                pid = 1
            else:
                c0 = (self.last_player_positions[0][0] + self.last_player_positions[0][2]) / 2 if self.last_player_positions[0] else -1
                c1 = (self.last_player_positions[1][0] + self.last_player_positions[1][2]) / 2 if self.last_player_positions[1] else -1
                
                if c0 == -1 and c1 == -1:
                    pid = 0
                elif c0 == -1: 
                    pid = 1
                elif c1 == -1: 
                    pid = 0
                else:
                    pid = 0 if abs(cx - c0) < abs(cx - c1) else 1

            players.append({"id": pid, "bbox": p["bbox"]})
            self.last_player_positions[pid] = p["bbox"]

        return {
            "players": players,
            "ball": None if ball is None else {"bbox": ball["bbox"]}
        }

class PassSession:
    def __init__(self):
        self.main_player_id = None
        self.last_possessor = None
        self.active_pass = None
        self.completed_passes = []

    def update(self, frame_idx, players, ball):
        current_possessor = None
        min_norm_dist = float("inf")
        event = None

        if ball is not None:
            for p in players:
                norm_dist = PassUtils.normalized_ball_player_distance(ball["bbox"], p["bbox"])
                if norm_dist < min_norm_dist:
                    min_norm_dist = norm_dist
                    current_possessor = p["id"]

            if min_norm_dist > 0.3:
                current_possessor = None

        if self.main_player_id is None and current_possessor is not None:
            self.main_player_id = current_possessor

        if (
            self.main_player_id is not None
            and self.last_possessor == self.main_player_id
            and current_possessor is None
            and self.active_pass is None
        ):
            receiver_candidate = next((p for p in players if p["id"] != self.main_player_id), None)
            if receiver_candidate is not None:
                self.active_pass = {
                    "from": self.main_player_id,
                    "start_frame": frame_idx,
                    "ball_positions": [],
                    "receiver_start_feet": PassUtils.feet_center(receiver_candidate["bbox"])
                }
                event = "pass_started"

        if self.active_pass is not None and ball is not None:
            self.active_pass["ball_positions"].append(PassUtils.ball_center(ball["bbox"]))

        if (
            self.active_pass is not None
            and current_possessor is not None
            and current_possessor != self.main_player_id
        ):
            receiver = next((p for p in players if p["id"] == current_possessor), None)
            if receiver is not None:
                self.active_pass["to"] = current_possessor
                self.active_pass["receiver_bbox"] = receiver["bbox"]
                self.active_pass["receiver_end_feet"] = PassUtils.feet_center(receiver["bbox"])
                self.active_pass["end_frame"] = frame_idx

                self.completed_passes.append(self.active_pass)
                self.active_pass = None
                event = "pass_completed"

        if current_possessor is not None:
            self.last_possessor = current_possessor

        return {
            "current_possessor": current_possessor,
            "main_player_id": self.main_player_id,
            "active_pass": self.active_pass,
            "event": event
        }