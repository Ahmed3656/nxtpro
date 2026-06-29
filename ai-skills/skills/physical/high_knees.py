import cv2
import numpy as np
import math

class HighKneesModule:
    def __init__(self, utils):
        self.utils = utils
        
        self.SMOOTH_STRUCTURE = 0.10
        self.SMOOTH_ACTION = 0.85
        self.DEBOUNCE_SECONDS = 0.08
        self.PERSISTENCE_THRESHOLD = 2
        
        self.BOX_VERTICAL_OFFSET = 0.80
        
        self.UP_THRESHOLD_RATIO = 0.3 
        self.DOWN_THRESHOLD_RATIO = 0.2  
        
        self.prev_torso = 0.0
        self.prev_hip_y_l = 0.0
        self.prev_hip_y_r = 0.0
        
        self.left_p_count = 0
        self.right_p_count = 0

    def process_video(self, input_path, output_path, progress_callback=None):
        cap = cv2.VideoCapture(input_path)
        fps = cap.get(cv2.CAP_PROP_FPS)
        total_frames = int(cap.get(cv2.CAP_PROP_FRAME_COUNT))
        w = int(cap.get(cv2.CAP_PROP_FRAME_WIDTH))
        h = int(cap.get(cv2.CAP_PROP_FRAME_HEIGHT))
        
        out = self.utils.create_video_writer(output_path, fps, w, h)
        history = []
        
        left_state, right_state = 0, 0
        left_reps, right_reps = 0, 0
        last_rep_frame_l = -999
        last_rep_frame_r = -999
        min_rep_gap = int(fps * self.DEBOUNCE_SECONDS)
        frame_count = 0
        
        last_frame = np.zeros((h, w, 3), dtype=np.uint8)
        
        while cap.isOpened():
            ret, frame = cap.read()
            if not ret: break
            
            frame_count += 1
            if progress_callback and frame_count % 5 == 0:
                progress_callback(frame_count, total_frames)

            lms, obj = self.utils.get_pose_landmarks(frame)
            
            phase_text = "READY"
            phase_color = (100, 100, 100)
            
            
            if lms:
                history.append(lms)
                self.utils.draw_skeleton(frame, obj)
                
                sh_l, sh_r = lms[11], lms[12]
                hip_l, hip_r = lms[23], lms[24]
                knee_l, knee_r = lms[25], lms[26]
                
                dist_l = math.sqrt((sh_l.x - hip_l.x)**2 + (sh_l.y - hip_l.y)**2)
                dist_r = math.sqrt((sh_r.x - hip_r.x)**2 + (sh_r.y - hip_r.y)**2)
                
                raw_torso = (dist_l + dist_r) / 2
                
                if self.prev_torso == 0: self.prev_torso = raw_torso
                curr_torso = (raw_torso * self.SMOOTH_STRUCTURE) + (self.prev_torso * (1 - self.SMOOTH_STRUCTURE))
                self.prev_torso = curr_torso
                valid_torso = max(curr_torso, 0.10) 

                if self.prev_hip_y_l == 0: self.prev_hip_y_l = hip_l.y
                if self.prev_hip_y_r == 0: self.prev_hip_y_r = hip_r.y
                
                smooth_hip_l = (hip_l.y * self.SMOOTH_STRUCTURE) + (self.prev_hip_y_l * (1 - self.SMOOTH_STRUCTURE))
                smooth_hip_r = (hip_r.y * self.SMOOTH_STRUCTURE) + (self.prev_hip_y_r * (1 - self.SMOOTH_STRUCTURE))
                self.prev_hip_y_l, self.prev_hip_y_r = smooth_hip_l, smooth_hip_r

                offset_pixels_y = valid_torso * self.BOX_VERTICAL_OFFSET
                
                anchor_y_l = smooth_hip_l + offset_pixels_y
                anchor_y_r = smooth_hip_r + offset_pixels_y

                thresh_up_l = anchor_y_l - (valid_torso * self.UP_THRESHOLD_RATIO)
                thresh_down_l = anchor_y_l - (valid_torso * self.DOWN_THRESHOLD_RATIO)
                
                thresh_up_r = anchor_y_r - (valid_torso * self.UP_THRESHOLD_RATIO)
                thresh_down_r = anchor_y_r - (valid_torso * self.DOWN_THRESHOLD_RATIO)

                if left_state == 0: 
                    if knee_l.y < thresh_up_l: 
                        self.left_p_count += 1
                        if self.left_p_count >= self.PERSISTENCE_THRESHOLD:
                            if (frame_count - last_rep_frame_l) > min_rep_gap:
                                left_state = 1
                                left_reps += 1
                                last_rep_frame_l = frame_count
                                self.left_p_count = 0
                    else:
                        self.left_p_count = 0
                else: 
                    if knee_l.y > thresh_down_l: 
                        left_state = 0
                
                if right_state == 0:
                    if knee_r.y < thresh_up_r:
                        self.right_p_count += 1
                        if self.right_p_count >= self.PERSISTENCE_THRESHOLD:
                            if (frame_count - last_rep_frame_r) > min_rep_gap:
                                right_state = 1
                                right_reps += 1
                                last_rep_frame_r = frame_count
                                self.right_p_count = 0
                    else:
                        self.right_p_count = 0
                else:
                    if knee_r.y > thresh_down_r:
                        right_state = 0

                for (hip_x_raw, hip_y_anchor, knee, state, is_left, t_up, t_down) in [
                    (hip_l.x, anchor_y_l, knee_l, left_state, True, thresh_up_l, thresh_down_l), 
                    (hip_r.x, anchor_y_r, knee_r, right_state, False, thresh_up_r, thresh_down_r)
                ]:
                    hx, hy = int(hip_x_raw * w), int(hip_y_anchor * h)
                    kx, ky = int(knee.x * w), int(knee.y * h)
                    py_up, py_down = int(t_up * h), int(t_down * h)
                    
                    color = (0, 255, 0) if state == 1 else (0, 0, 255)
                    offset = -55 if is_left else 55
                    
                    cv2.line(frame, (hx+offset, hy), (hx+offset, py_up), (0, 180, 0), 8)
                    cv2.line(frame, (hx+offset-30, py_up), (hx+offset+30, py_up), (0, 255, 255), 4) 
                    cv2.line(frame, (hx+offset-20, py_down), (hx+offset+20, py_down), (0, 140, 255), 2)
                    cv2.line(frame, (hx+offset, hy), (kx, ky), (150,150,150), 1) 
                    cv2.circle(frame, (kx, ky), 10, color, -1)     

                is_active = (left_state == 1 or right_state == 1)
                phase_text = "SPRINT" if is_active else "RESET"
                phase_color = (0, 255, 0) if is_active else (0, 140, 255)
            else:
                phase_text = "NO POSE"
            
            total_reps = left_reps + right_reps
            duration = len(history) / fps if fps > 0 else 1
            curr_hz = round(total_reps / duration, 1) if duration > 0.5 else 0.0
            
            frame = self.utils.draw_modern_hud(frame, total_reps, f"{curr_hz}Hz", "Speed", phase_text, phase_color)
            out.write(frame)
            last_frame = frame 
        
        cap.release()
        out.release()
        return history, fps, total_reps, last_frame