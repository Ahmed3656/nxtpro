import cv2
import numpy as np

class AgilityModule:
    def __init__(self, utils):
        self.utils = utils

    def process_video(self, input_path, output_path, progress_callback=None):
        cap = cv2.VideoCapture(input_path)
        fps = cap.get(cv2.CAP_PROP_FPS)
        total_frames = int(cap.get(cv2.CAP_PROP_FRAME_COUNT))
        w, h = int(cap.get(3)), int(cap.get(4))
        out = self.utils.create_video_writer(output_path, fps, w, h)
        
        history = []
        while True:
            ret, frame = cap.read()
            if not ret: break
            lms, _ = self.utils.get_pose_landmarks(frame)
            if lms: history.append(lms)
            
        x_vals = [(lm[27].x + lm[28].x)/2 for lm in history]
        center_norm = np.median(x_vals) if x_vals else 0.5
        center_px = int(center_norm * w)
        
        cap.set(cv2.CAP_PROP_POS_FRAMES, 0)
        reps = 0
        state = "INIT"
        frame_count = 0
        last_frame = np.zeros((h, w, 3), dtype=np.uint8)

        while True:
            ret, frame = cap.read()
            if not ret: break
            frame_count += 1
            
            if progress_callback and frame_count % 5 == 0:
                progress_callback(frame_count, total_frames)

            lms, obj = self.utils.get_pose_landmarks(frame)
            
            if lms:
                self.utils.draw_skeleton(frame, obj)
                cv2.line(frame, (center_px, 0), (center_px, h), (255, 255, 255), 2)
                mid_ankle = (lms[27].x + lms[28].x) / 2
                
                buffer = 0.03
                if state == "INIT":
                    if mid_ankle < center_norm - buffer: state = "LEFT"
                    elif mid_ankle > center_norm + buffer: state = "RIGHT"
                    else: state = "CENTER"
                elif state == "CENTER":
                    if mid_ankle < center_norm - buffer: state = "LEFT"
                    elif mid_ankle > center_norm + buffer: state = "RIGHT"
                elif state == "LEFT":
                    if mid_ankle > center_norm + buffer: reps += 1; state = "RIGHT"
                elif state == "RIGHT":
                    if mid_ankle < center_norm - buffer: reps += 1; state = "LEFT"
            
            seconds = frame_count / fps if fps > 0 else 1
            hz = round(reps / seconds, 2) if seconds > 0.5 else 0.0
            
            if state == "CENTER": p_color = (0, 200, 0)
            elif state == "LEFT": p_color = (0, 140, 255)
            else: p_color = (255, 100, 0)
            
            frame = self.utils.draw_modern_hud(frame, reps, f"{hz}Hz", "--", state, p_color)
            out.write(frame)
            last_frame = frame
            
        cap.release(); out.release()
        return reps, len(history), fps, last_frame