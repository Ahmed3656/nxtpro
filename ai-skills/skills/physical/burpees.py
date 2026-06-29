import cv2
import numpy as np

class BurpeeModule:
    def __init__(self, utils):
        self.utils = utils
        self.state = "STAND"
        self.reps = 0
        self.max_spine = 0.0
        self.cooldown = 0
        self.frames = 0

    def process_video(self, input_path, output_path, progress_callback=None):
        cap = cv2.VideoCapture(input_path)
        fps = cap.get(cv2.CAP_PROP_FPS)
        total_frames = int(cap.get(cv2.CAP_PROP_FRAME_COUNT))
        w, h = int(cap.get(3)), int(cap.get(4))
        out = self.utils.create_video_writer(output_path, fps, w, h)
        
        last_frame = np.zeros((h, w, 3), dtype=np.uint8)

        while cap.isOpened():
            ret, frame = cap.read()
            if not ret: break
            
            if progress_callback and self.frames % 5 == 0:
                progress_callback(self.frames, total_frames)

            lms, obj = self.utils.get_pose_landmarks(frame)
            status = "WAIT"
            if lms:
                self.utils.draw_skeleton(frame, obj)
                self._update_logic(lms)
                status = self.state if self.frames > 30 else "CALIB"
            
            seconds = self.frames / fps if fps > 0 else 1
            hz = round(self.reps / seconds, 2) if seconds > 1 else 0.0
            
            p_color = (0, 0, 180) if status == "FLOOR" else (0, 200, 0)
            if status == "CALIB": p_color = (100, 100, 100)
            
            frame = self.utils.draw_modern_hud(frame, self.reps, f"{hz}Hz", "--", status, p_color)
            out.write(frame)
            last_frame = frame
            
        cap.release(); out.release()
        return self.reps, self.frames, fps, last_frame

    def _update_logic(self, lms):
        self.frames += 1
        if self.cooldown > 0: self.cooldown -= 1
        
        shoulder_y = (lms[11].y + lms[12].y) / 2
        hip_y = (lms[23].y + lms[24].y) / 2
        spine = abs(hip_y - shoulder_y)
        
        if spine > self.max_spine: 
            self.max_spine = spine
        else:
            self.max_spine *= 0.9995 
        
        if self.frames < 30: return 

        stand_thresh = self.max_spine * 0.65
        floor_thresh = self.max_spine * 0.40
        
        if self.state == "STAND" and spine < floor_thresh:
            self.state = "FLOOR"
        
        elif self.state == "FLOOR" and spine > stand_thresh and self.cooldown == 0:
            self.reps += 1
            self.state = "STAND"
            self.cooldown = 20