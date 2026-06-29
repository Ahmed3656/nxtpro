import cv2
import numpy as np
import os
from src.utils import CommonUtils
from .agility import AgilityModule
from .archetype import ArchetypeModule
from .burpees import BurpeeModule
from .high_knees import HighKneesModule
from .jump import JumpModule

class PhysicalService:
    def __init__(self):
        self.utils = CommonUtils()

    def _get_fresh_utils(self):
        return CommonUtils()

    def _create_rotated_temp(self, input_path, rot_code, utils):
        temp_path = input_path.replace(".mp4", "_rot.mp4")
        cap = cv2.VideoCapture(input_path)
        fps = cap.get(cv2.CAP_PROP_FPS)
        w = int(cap.get(3))
        h = int(cap.get(4))
        
        if rot_code in [cv2.ROTATE_90_CLOCKWISE, cv2.ROTATE_90_COUNTERCLOCKWISE]:
            out = utils.create_video_writer(temp_path, fps, h, w) 
        else:
            out = utils.create_video_writer(temp_path, fps, w, h)
            
        while True:
            ret, frame = cap.read()
            if not ret: break
            frame = cv2.rotate(frame, rot_code)
            out.write(frame)
            
        cap.release()
        out.release()
        return temp_path

    def process_archetype(self, image_path, height_cm=None):
        utils = self._get_fresh_utils()
        mod = ArchetypeModule(utils)
        frame = cv2.imread(image_path)
        if frame is None: return None

        height_result = mod.resolve_height_cm(
            image_path=image_path,
            user_height_cm=height_cm,
        )
        resolved_height_cm = height_result.get('height_cm')
        height_source = height_result.get('height_source', 'unresolved')
        height_confidence = float(height_result.get('height_confidence', 0.0))
        height_error = height_result.get('height_error')
        height_debug = height_result.get('height_debug', {})
        if resolved_height_cm is None:
            return {
                'height_error': height_error,
                'height_source': height_source,
                'height_confidence': height_confidence,
                'height_debug': height_debug,
            }
            
        width, data, debugs = mod.process_image(frame, resolved_height_cm)
        return {
            'h_class': data[0], 'w_class': data[1],
            'title': data[2], 'desc': data[3],
            'width': width, 
            'debug_img': debugs,
            'raw_img': frame,
            'player_height_cm': resolved_height_cm,
            'height_source': height_source,
            'height_confidence': round(height_confidence, 3),
            'height_debug': height_debug,
        }

    def process_jump(self, video_path, output_path, user_height_cm=0, progress_callback=None):
        utils = self._get_fresh_utils()
        mod = JumpModule(utils)
        
        cap = cv2.VideoCapture(video_path)
        rot_code, w, h = utils.check_and_fix_orientation(cap)
        cap.release()
        
        final_input_path = video_path
        if rot_code is not None:
            final_input_path = self._create_rotated_temp(video_path, rot_code, utils)

        metrics, fps, img = mod.process_video(final_input_path, output_path, user_height_cm=user_height_cm, progress_callback=progress_callback)
        return {
            'height_cm': metrics['height_cm'],
            'flight_time': metrics['flight_time'],
            'total_reach': metrics.get('total_reach', 0),
            'debug_img': img,
            'video': output_path
        }

    def process_high_knees(self, video_path, output_path, progress_callback=None):
        utils = self._get_fresh_utils()
        mod = HighKneesModule(utils)
        
        cap = cv2.VideoCapture(video_path)
        rot_code, w, h = utils.check_and_fix_orientation(cap)
        cap.release()
        
        final_input_path = video_path
        if rot_code is not None:
            final_input_path = self._create_rotated_temp(video_path, rot_code, utils)

        hist, fps, reps, img = mod.process_video(final_input_path, output_path, progress_callback)
        dur = len(hist)/fps if fps and hist else 1
        return {
            'hz': round(reps/dur, 2) if dur > 0 else 0,
            'reps': reps,
            'duration': dur,
            'debug_img': img,
            'video': output_path
        }

    def process_agility(self, video_path, output_path, progress_callback=None):
        utils = self._get_fresh_utils()
        mod = AgilityModule(utils)
        
        cap = cv2.VideoCapture(video_path)
        rot_code, w, h = utils.check_and_fix_orientation(cap)
        cap.release()
        
        final_input_path = video_path
        if rot_code is not None:
            final_input_path = self._create_rotated_temp(video_path, rot_code, utils)

        reps, frames, fps, img = mod.process_video(final_input_path, output_path, progress_callback)
        dur = frames/fps if fps else 1
        return {
            'hz': round(reps/dur, 2) if dur > 0 else 0,
            'reps': reps,
            'duration': dur,
            'debug_img': img,
            'video': output_path
        }

    def process_burpees(self, video_path, output_path, progress_callback=None):
        utils = self._get_fresh_utils()
        mod = BurpeeModule(utils)
        
        cap = cv2.VideoCapture(video_path)
        rot_code, w, h = utils.check_and_fix_orientation(cap)
        cap.release()
        
        final_input_path = video_path
        if rot_code is not None:
            final_input_path = self._create_rotated_temp(video_path, rot_code, utils)

        reps, frames, fps, img = mod.process_video(final_input_path, output_path, progress_callback)
        dur = frames/fps if fps else 1
        return {
            'hz': round(reps/dur, 2) if dur > 0 else 0,
            'reps': reps,
            'duration': dur,
            'debug_img': img,
            'video': output_path
        }

    def process_batch(self, inputs, height_cm, output_dir='temp', progress_callback=None):
        if not os.path.exists(output_dir):
            os.makedirs(output_dir)
        results = {}
        
        if 'arch' in inputs:
            if progress_callback: progress_callback(0, 100, "Processing Archetype")
            res = self.process_archetype(inputs['arch'], height_cm)
            if res:
                results['arch'] = {
                    'h_class': res['h_class'], 'w_class': res['w_class'],
                    'title': res['title'], 'desc': res['desc'],
                    'width': res['width'], 
                    'debug_img': res['debug_img'],
                    'debug': res['debug_img'].get('skeleton') if res['debug_img'] else None
                }

        if 'hk' in inputs:
            out = os.path.join(output_dir, "proc_hk.mp4")
            cb = lambda c, t: progress_callback(c, t, "High Knees") if progress_callback else None
            res = self.process_high_knees(inputs['hk'], out, progress_callback=cb)
            results['hk'] = {'hz': res['hz'], 'reps': res['reps'], 'duration': res['duration'], 'debug': res['debug_img']}

        if 'jump' in inputs:
            out = os.path.join(output_dir, "proc_jump.mp4")
            cb = lambda c, t: progress_callback(c, t, "Vertical Jump") if progress_callback else None
            res = self.process_jump(inputs['jump'], out, user_height_cm=height_cm, progress_callback=cb)
            results['jump'] = {
                'height_cm': res['height_cm'], 
                'flight_time': res['flight_time'], 
                'total_reach': res.get('total_reach', 0),
                'debug': res['debug_img']
            }

        if 'agil' in inputs:
            out = os.path.join(output_dir, "proc_agil.mp4")
            cb = lambda c, t: progress_callback(c, t, "Agility") if progress_callback else None
            res = self.process_agility(inputs['agil'], out, progress_callback=cb)
            results['agil'] = {'hz': res['hz'], 'reps': res['reps'], 'duration': res['duration'], 'debug': res['debug_img']}

        if 'burp' in inputs:
            out = os.path.join(output_dir, "proc_burp.mp4")
            cb = lambda c, t: progress_callback(c, t, "Burpees") if progress_callback else None
            res = self.process_burpees(inputs['burp'], out, progress_callback=cb)
            results['burp'] = {'hz': res['hz'], 'reps': res['reps'], 'duration': res['duration'], 'debug': res['debug_img']}

        if progress_callback: progress_callback(100, 100, "Finalizing")
        return self._calculate_scores(results)

    def _calculate_scores(self, data):
        if not all(k in data for k in ['jump', 'hk', 'agil', 'burp', 'arch']):
            return data 

        sc_jump = min(100, (data['jump']['height_cm'] / 115.0) * 100)
        sc_hk = min(100, (data['hk']['hz'] / 7.0) * 100)
        sc_agil = min(100, (data['agil']['hz'] / 4.5) * 100)
        sc_burp = min(100, (data['burp']['hz'] / 0.8) * 100)
        
        h_map = {"Short": 0, "Below Avg": 1, "Average": 2, "Tall": 3, "Very Tall": 4}
        w_map = {"Very Narrow": 0, "Narrow": 1, "Medium": 2, "Broad": 3, "Heavy": 4}
        
        h_val = h_map.get(data['arch']['h_class'], 2)
        w_val = w_map.get(data['arch']['w_class'], 2)
        diff = abs(h_val - w_val)
        
        if diff == 0: arch_score = 95
        elif diff == 1: arch_score = 85
        elif diff == 2: arch_score = 75
        else: arch_score = 65

        final = int((sc_jump * 0.25) + (sc_hk * 0.25) + (sc_agil * 0.20) + (sc_burp * 0.20) + (arch_score * 0.10))
        data['final_score'] = min(99, final)
        data['arch_score'] = arch_score
        return data