import cv2
import numpy as np

class JumpModule:
    def __init__(self, utils):
        self.utils = utils

    def process_video(self, input_path, output_path, user_height_cm=0, progress_callback=None):
        cap = cv2.VideoCapture(input_path)
        fps = cap.get(cv2.CAP_PROP_FPS)
        total_frames = int(cap.get(cv2.CAP_PROP_FRAME_COUNT))
        w, h = int(cap.get(3)), int(cap.get(4))
        out = self.utils.create_video_writer(output_path, fps, w, h)
        
        state = "IDLE"  
        ground_buffer = []      
        locked_ground_y = 0     
        
        takeoff_frame = 0
        landing_frame = 0
        max_height_y = 1.0      
        
        final_flight_time = 0.0
        final_jump_height = 0.0
        
        frame_count = 0
        last_frame = np.zeros((h, w, 3), dtype=np.uint8)

        while cap.isOpened():
            ret, frame = cap.read()
            if not ret: break
            
            frame_count += 1
            if progress_callback and frame_count % 5 == 0:
                progress_callback(frame_count, total_frames)

            lms, obj = self.utils.get_pose_landmarks(frame)
            
            status_text = "READY"
            status_color = (200, 200, 200)
            
            if lms:
                self.utils.draw_skeleton(frame, obj)
                
                left_toe = lms[31].y
                right_toe = lms[32].y
                curr_y = (left_toe + right_toe) / 2.0
                
                if state == "IDLE":
                    ground_buffer.append(curr_y)
                    if len(ground_buffer) > 15: ground_buffer.pop(0)
                    
                    current_ground = np.median(ground_buffer)
                    
                    if curr_y < (current_ground - 0.04):
                        state = "JUMPING"
                        locked_ground_y = current_ground 
                        takeoff_frame = max(0, frame_count - 2) 
                        max_height_y = curr_y

                elif state == "JUMPING":
                    status_text = "AIRBORNE"
                    status_color = (0, 165, 255)
                    
                    if curr_y < max_height_y: max_height_y = curr_y
                        
                    if curr_y >= locked_ground_y:
                        state = "LANDED"
                        landing_frame = frame_count + 2
                        
                        flight_frames = landing_frame - takeoff_frame
                        final_flight_time = flight_frames / fps
                        
                        t_peak = final_flight_time / 2
                        height_m = 0.5 * 9.81 * (t_peak ** 2)
                        final_jump_height = height_m * 100 
                        
                        if final_jump_height < 5.0: 
                            state = "IDLE" 
                            final_jump_height = 0
                            final_flight_time = 0
                
                elif state == "LANDED":
                    status_text = "COMPLETED"
                    status_color = (0, 200, 0)

            line_y_norm = locked_ground_y if state != "IDLE" and locked_ground_y > 0 else (np.median(ground_buffer) if ground_buffer else 0)
            if line_y_norm > 0:
                ly = int(line_y_norm * h)
                lc = (0, 255, 0) if state != "IDLE" else (0, 255, 255)
                cv2.line(frame, (0, ly), (w, ly), lc, 2)
                cv2.putText(frame, "GROUND", (10, ly - 10), cv2.FONT_HERSHEY_SIMPLEX, 0.5, lc, 1)

            self._draw_stats(frame, status_text, status_color, final_jump_height, final_flight_time, user_height_cm)

            out.write(frame)
            last_frame = frame
            
        cap.release(); out.release()
        
        return {
            'height_cm': round(final_jump_height, 1),
            'flight_time': round(final_flight_time, 3),
            'total_reach': round(final_jump_height + user_height_cm, 1) if user_height_cm > 0 else 0
        }, fps, last_frame

    def _draw_stats(self, frame, status, color, height, time, u_h):
        h, w = frame.shape[:2]
        cv2.rectangle(frame, (w-260, 20), (w-20, 160), (20, 20, 20), -1)
        cv2.rectangle(frame, (w-260, 20), (w-20, 160), color, 2)
        cv2.putText(frame, f"STATUS: {status}", (w-240, 50), cv2.FONT_HERSHEY_SIMPLEX, 0.6, color, 2)
        if height > 0:
            cv2.putText(frame, f"JUMP: {height:.1f} cm", (w-240, 80), cv2.FONT_HERSHEY_SIMPLEX, 0.6, (255, 255, 255), 2)
            if u_h > 0:
                cv2.putText(frame, f"REACH: {height+u_h:.1f} cm", (w-240, 110), cv2.FONT_HERSHEY_SIMPLEX, 0.6, (0, 255, 255), 2)
            cv2.putText(frame, f"AIR TIME: {time:.2f} s", (w-240, 140), cv2.FONT_HERSHEY_SIMPLEX, 0.6, (200, 200, 200), 1)
        else:
            cv2.putText(frame, "JUMP TO START", (w-240, 100), cv2.FONT_HERSHEY_SIMPLEX, 0.6, (150, 150, 150), 1)
        return frame