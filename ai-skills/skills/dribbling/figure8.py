import cv2
import numpy as np
import mediapipe as mp
from collections import deque
from ultralytics import YOLO
from src.utils import CommonUtils

try:
    import torch
except ImportError:
    torch = None


def _create_csrt_tracker():
    if hasattr(cv2, "legacy") and hasattr(cv2.legacy, "TrackerCSRT_create"):
        return cv2.legacy.TrackerCSRT_create()

    if hasattr(cv2, "TrackerCSRT_create"):
        return cv2.TrackerCSRT_create()

    if hasattr(cv2, "TrackerCSRT") and hasattr(cv2.TrackerCSRT, "create"):
        return cv2.TrackerCSRT.create()

    return None


def run_figure8(video_path, output_path, model=None, progress_callback=None):

    utils = CommonUtils(app_mode="dribbling")
    cap = cv2.VideoCapture(video_path)

    fps = cap.get(cv2.CAP_PROP_FPS)
    total_frames = int(cap.get(cv2.CAP_PROP_FRAME_COUNT))

    ret, frame = cap.read()
    if not ret:
        raise RuntimeError("Cannot read video")

    h, w = frame.shape[:2]
    out = utils.create_video_writer(output_path, fps, w, h)

    ball_model = model if model is not None else YOLO("yolov8n.pt")

    if torch is not None and torch.cuda.is_available():
        yolo_device = "cuda:0"
        yolo_predict_device = 0
        try:
            ball_model.to(yolo_device)
            print("[Figure8] YOLO using GPU (cuda:0)")
        except Exception:
            yolo_device = "cpu"
            yolo_predict_device = "cpu"
            print("[Figure8] GPU move failed — falling back to CPU")
    else:
        yolo_device = "cpu"
        yolo_predict_device = "cpu"
        print("[Figure8] CUDA not available — using CPU")

    pose = mp.solutions.pose.Pose(
        min_detection_confidence=0.5,
        min_tracking_confidence=0.5
    )

    tracker = None
    tracking = False

    trajectory = deque(maxlen=240)
    trajectory_frames = deque(maxlen=240)

    figure8_count = 0
    state = "WAIT_LEFT"

    frame_idx = 0
    last_count_frame = -9999
    last_extreme_frame = 0

    # thresholds
    MIN_EXTREME = 0.45
    CENTER_ZONE = 0.15
    MIN_HALF_LOOP = int(0.8 * fps)
    COOLDOWN = int(1.8 * fps)

    while cap.isOpened():

        ret, frame = cap.read()
        if not ret:
            break

        ball_center = None

        # ---------- BALL TRACKING ----------

        if tracking and tracker is not None:

            success, bbox = tracker.update(frame)

            if success:
                x, y, bw, bh = bbox
                ball_center = (int(x + bw/2), int(y + bh/2))
            else:
                tracking = False
                tracker = None

        if not tracking:

            results = ball_model.predict(frame, verbose=False, device=yolo_predict_device)[0]

            for box in results.boxes:

                cls = int(box.cls[0])
                label = ball_model.names[cls]

                if label == "sports ball":

                    x1, y1, x2, y2 = box.xyxy[0]

                    bbox = (
                        int(x1),
                        int(y1),
                        int(x2-x1),
                        int(y2-y1)
                    )

                    tracker = _create_csrt_tracker()

                    if tracker is not None:
                        try:
                            tracker.init(frame, bbox)
                            tracking = True
                        except cv2.error:
                            tracker = None
                            tracking = False
                    else:
                        tracking = False

                    ball_center = (
                        int((x1+x2)/2),
                        int((y1+y2)/2)
                    )

                    break

        # ---------- POSE + TRAJECTORY ----------

        if ball_center is not None:

            rgb = cv2.cvtColor(frame, cv2.COLOR_BGR2RGB)
            pose_results = pose.process(rgb)

            if pose_results.pose_landmarks:

                lm = pose_results.pose_landmarks.landmark
                mp_ids = mp.solutions.pose.PoseLandmark

                L_HIP = lm[mp_ids.LEFT_HIP.value]
                R_HIP = lm[mp_ids.RIGHT_HIP.value]

                if L_HIP.visibility > 0.5 and R_HIP.visibility > 0.5:

                    hip_center = ((L_HIP.x + R_HIP.x) / 2) * w
                    body_width = abs(L_HIP.x - R_HIP.x) * w

                    if body_width < 10:
                        body_width = 10

                    x_norm = (ball_center[0] - hip_center) / body_width

                    trajectory.append(x_norm)
                    trajectory_frames.append(frame_idx)

                    if len(trajectory) > 10:

                        current = np.mean(list(trajectory)[-7:])

                        # ---------- STATE MACHINE ----------

                        # LEFT EXTREME
                        if state == "WAIT_LEFT":

                            if current < -MIN_EXTREME:
                                state = "CROSS_TO_RIGHT"
                                last_extreme_frame = frame_idx

                        # CROSS CENTER
                        elif state == "CROSS_TO_RIGHT":

                            if abs(current) < CENTER_ZONE:
                                state = "WAIT_RIGHT"

                        # RIGHT EXTREME
                        elif state == "WAIT_RIGHT":

                            if current > MIN_EXTREME and \
                               frame_idx - last_extreme_frame > MIN_HALF_LOOP:

                                state = "CROSS_TO_LEFT"
                                last_extreme_frame = frame_idx

                        # CROSS CENTER BACK
                        elif state == "CROSS_TO_LEFT":

                            if abs(current) < CENTER_ZONE:
                                state = "RETURN_LEFT"

                        # RETURN LEFT → COUNT
                        elif state == "RETURN_LEFT":

                            if current < -MIN_EXTREME and \
                               frame_idx - last_extreme_frame > MIN_HALF_LOOP and \
                               frame_idx - last_count_frame > COOLDOWN:

                                figure8_count += 1
                                last_count_frame = frame_idx
                                state = "CROSS_TO_RIGHT"

        # ---- Draw trajectory line with fade effect ----
        if len(trajectory_frames) >= 2:
            frame_copy = frame.copy()
            for i in range(1, len(trajectory_frames)):
                # Calculate trajectory points on the frame
                prev_idx = trajectory_frames[i - 1]
                curr_idx = trajectory_frames[i]
                prev_norm = trajectory[i - 1]
                curr_norm = trajectory[i]
                
                # Map normalized ball position to screen coordinates
                hip_center_est = w // 2
                body_width = w // 8
                
                x1 = int(hip_center_est + prev_norm * body_width)
                x2 = int(hip_center_est + curr_norm * body_width)
                y_pos = int(h * 0.35)
                
                # Fade effect: older = dim, newer = bright
                alpha = i / len(trajectory_frames)
                color = (
                    int(100 + 155 * alpha),  # Blue to Cyan
                    int(150 + 105 * alpha),  # Green
                    int(200 * (1 - alpha))   # Red fade
                )
                thickness = max(1, int(3 * alpha))
                
                cv2.line(frame_copy, (x1, y_pos), (x2, y_pos), color, thickness, cv2.LINE_AA)
            
            cv2.addWeighted(frame_copy, 0.7, frame, 0.3, 0, frame)

        # ---- Draw ball with enhanced visualization ----
        if ball_center is not None:
            # Glowing ball effect
            cv2.circle(frame, ball_center, 10, (0, 200, 255), -1)
            cv2.circle(frame, ball_center, 12, (0, 150, 200), 2)
            # Mini crosshair
            offset = 15
            cv2.line(frame, (ball_center[0] - offset, ball_center[1]), 
                    (ball_center[0] + offset, ball_center[1]), (100, 200, 255), 1, cv2.LINE_AA)
            cv2.line(frame, (ball_center[0], ball_center[1] - offset), 
                    (ball_center[0], ball_center[1] + offset), (100, 200, 255), 1, cv2.LINE_AA)

        # ---------- Performance Rating (Stars) ----
        def get_figure8_rating(cps):
            if cps < 0.3:
                return 1
            elif cps < 0.6:
                return 2
            elif cps < 0.9:
                return 3
            elif cps < 1.2:
                return 4
            else:
                return 5

        elapsed = frame_idx / fps if fps > 0 else 1
        cps = figure8_count / elapsed if elapsed > 1 else 0
        rating = get_figure8_rating(cps)
        rating_color = (50, 255, 100) if rating >= 4 else ((255, 200, 50) if rating >= 3 else (255, 100, 100))
        crossings = figure8_count * 2

        # ---- State indicator with background ----
        state_indicator_bg = frame.copy()
        state_x, state_y = 20, int(h - 65)
        cv2.rectangle(state_indicator_bg, (state_x - 5, state_y - 25), (state_x + 180, state_y + 30), (30, 30, 30), -1)
        cv2.rectangle(state_indicator_bg, (state_x - 5, state_y - 25), (state_x + 180, state_y + 30), rating_color, 2)
        cv2.addWeighted(state_indicator_bg, 0.5, frame, 0.5, 0, frame)
        
        # State text
        cv2.putText(frame, f"State: {state}", (state_x, state_y), cv2.FONT_HERSHEY_SIMPLEX, 0.5, (255, 255, 255), 1, cv2.LINE_AA)
        cv2.putText(frame, f"CPS: {cps:.2f}", (state_x, state_y + 20), cv2.FONT_HERSHEY_SIMPLEX, 0.5, rating_color, 1, cv2.LINE_AA)

        frame = utils.draw_modern_hud(
            frame,
            f"F8:{figure8_count}  X:{crossings}  CPS:{cps:.2f}",
            "FIGURE 8 DETECTOR",
            "Pattern Detection",
            state,
            rating_color
        )

        # ---- Add Stars Rating Overlay ----
        star_x = 25
        star_y = int(h - 40)
        for i in range(5):
            star_color = rating_color if i < rating else (80, 80, 80)
            cv2.circle(frame, (star_x + i * 30, star_y), 8, star_color, -1)
            cv2.putText(frame, "★", (star_x + i * 30 - 5, star_y + 6), cv2.FONT_HERSHEY_SIMPLEX, 0.8, star_color, 2)

        out.write(frame)

        if progress_callback:
            progress_callback(frame_idx, total_frames, "Figure 8 Detection")

        frame_idx += 1

    cap.release()
    out.release()

    return output_path, (figure8_count, crossings, cps)