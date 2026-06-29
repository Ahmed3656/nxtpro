import cv2
import os
from src.utils import CommonUtils
from .figure8 import run_figure8
from .slalom import run_slalom


class DribblingService:
    """
    Memory-efficient pipeline for dribbling skill analysis.
    Streams video frames from disk only as needed - no full video loading into RAM.
    """
    
    def __init__(self):
        self.utils = CommonUtils(app_mode="dribbling")

    def _get_fresh_utils(self):
        """Get a fresh utils instance for each process."""
        return CommonUtils(app_mode="dribbling")

    def _create_rotated_temp(self, input_path, rot_code, utils):
        """
        Create a rotated version of the video, streaming frames to avoid RAM bloat.
        Only holds one frame in memory at a time.
        """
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
            if not ret: 
                break
            frame = cv2.rotate(frame, rot_code)
            out.write(frame)
            # Frame is released after writing (not stored)
            
        cap.release()
        out.release()
        return temp_path

    def process_figure8(self, video_path, output_path, model=None, progress_callback=None):
        """
        Process figure-8 dribbling with memory-efficient streaming.
        
        Args:
            video_path: Path to input video
            output_path: Path to save output video
            model: Optional pre-loaded YOLO model
            progress_callback: Optional callback for progress updates
            
        Returns:
            Dict with analysis results and video path
        """
        utils = self._get_fresh_utils()
        
        # Handle orientation correction
        cap = cv2.VideoCapture(video_path)
        rot_code, w, h = utils.check_and_fix_orientation(cap)
        cap.release()
        
        final_input_path = video_path
        if rot_code is not None:
            final_input_path = self._create_rotated_temp(video_path, rot_code, utils)
        
        # Process with streaming - figure8 module handles frame-by-frame
        final_video, raw_metrics = run_figure8(
            final_input_path,
            output_path,
            model=model,
            progress_callback=progress_callback,
        )
        if isinstance(raw_metrics, tuple) and len(raw_metrics) >= 3:
            figure8_count, crossings, cycles_per_second = raw_metrics[0], raw_metrics[1], raw_metrics[2]
            metrics = {
                'count': int(figure8_count),
                'crossings': int(crossings),
                'cycles_per_second': float(cycles_per_second),
            }
        elif isinstance(raw_metrics, dict):
            metrics = raw_metrics
        else:
            metrics = {'count': 0, 'crossings': 0, 'cycles_per_second': 0.0}
        
        # Clean up rotated temp file if created
        if rot_code is not None and os.path.exists(final_input_path):
            try:
                os.remove(final_input_path)
            except Exception as e:
                print(f"[DribblingService] Could not cleanup temp rotation file: {e}")
        
        return {
            'figure8_count': metrics.get('count', 0) if isinstance(metrics, dict) else 0,
            'metrics': metrics,
            'video': final_video
        }

    def process_slalom(self, video_path, output_path, model=None, progress_callback=None):
        """
        Process slalom dribbling with memory-efficient streaming.
        
        Args:
            video_path: Path to input video
            output_path: Path to save output video
            model: Optional pre-loaded YOLO model
            progress_callback: Optional callback for progress updates
            
        Returns:
            Dict with analysis results and video path
        """
        utils = self._get_fresh_utils()
        
        # Handle orientation correction
        cap = cv2.VideoCapture(video_path)
        rot_code, w, h = utils.check_and_fix_orientation(cap)
        cap.release()
        
        final_input_path = video_path
        if rot_code is not None:
            final_input_path = self._create_rotated_temp(video_path, rot_code, utils)
        
        # Process with streaming - slalom module handles frame-by-frame
        final_video, raw_metrics = run_slalom(
            final_input_path,
            output_path,
            model=model,
            progress_callback=progress_callback,
        )
        if isinstance(raw_metrics, tuple) and len(raw_metrics) >= 3:
            passes, direction_changes, cones_per_second = raw_metrics[0], raw_metrics[1], raw_metrics[2]
            metrics = {
                'passes': int(passes),
                'direction_changes': int(direction_changes),
                'cones_per_second': float(cones_per_second),
            }
        elif isinstance(raw_metrics, dict):
            metrics = raw_metrics
        else:
            metrics = {'passes': 0, 'direction_changes': 0, 'cones_per_second': 0.0}
        
        # Clean up rotated temp file if created
        if rot_code is not None and os.path.exists(final_input_path):
            try:
                os.remove(final_input_path)
            except Exception as e:
                print(f"[DribblingService] Could not cleanup temp rotation file: {e}")
        
        return {
            'slalom_count': metrics.get('passes', 0) if isinstance(metrics, dict) else 0,
            'duration': metrics.get('duration', 0) if isinstance(metrics, dict) else 0,
            'metrics': metrics,
            'video': final_video
        }



    def process_batch(self, inputs, output_dir='temp', progress_callback=None):
        """
        Process multiple dribbling exercises with memory-efficient streaming.
        Only loads video frames into RAM as needed for processing.
        Calculates FIFA-style dribbling score (0-99) based on both exercises.
        
        Args:
            inputs: Dict with keys 'figure8', 'slalom' (required)
            output_dir: Directory to save output videos
            progress_callback: Optional callback for progress updates
            
        Returns:
            Dict with results from each exercise and combined dribbling score
        """
        if not os.path.exists(output_dir):
            os.makedirs(output_dir)
        
        results = {}
        
        if 'figure8' in inputs:
            if progress_callback: 
                progress_callback(0, 100, "Processing Figure-8")
            try:
                output_path = os.path.join(output_dir, 'figure8_output.mp4')
                res = self.process_figure8(inputs['figure8'], output_path, progress_callback=progress_callback)
                results['figure8'] = res
            except Exception as e:
                print(f"[DribblingService] Figure8 processing failed: {e}")
                results['figure8'] = {'error': str(e)}
        
        if 'slalom' in inputs:
            if progress_callback: 
                progress_callback(50, 100, "Processing Slalom")
            try:
                output_path = os.path.join(output_dir, 'slalom_output.mp4')
                res = self.process_slalom(inputs['slalom'], output_path, progress_callback=progress_callback)
                results['slalom'] = res
            except Exception as e:
                print(f"[DribblingService] Slalom processing failed: {e}")
                results['slalom'] = {'error': str(e)}
        
        if progress_callback: 
            progress_callback(100, 100, "Complete")
        
        return self._calculate_dribbling_score(results)

    def _calculate_dribbling_score(self, results):
        """
        Calculate FIFA-style dribbling score (0-99) based on slalom and figure-8 metrics.
        
        Scoring breakdown:
        - Speed Score (40%): How fast they process patterns
        - Accuracy Score (35%): Pattern completion quality
        - Agility Score (25%): Direction change ability
        
        Args:
            results: Dict with 'figure8' and 'slalom' results
            
        Returns:
            Updated results dict with dribbling_score and score_breakdown
        """
        
        # Extract metrics
        slalom_metrics = results.get('slalom', {}).get('metrics', {})
        figure8_metrics = results.get('figure8', {}).get('metrics', {})
        
        # Get raw values with safe defaults
        slalom_passes = slalom_metrics.get('passes') if isinstance(slalom_metrics, dict) else 0
        slalom_dirs = slalom_metrics.get('direction_changes') if isinstance(slalom_metrics, dict) else 0
        slalom_cps = slalom_metrics.get('cones_per_second') if isinstance(slalom_metrics, dict) else 0
        
        figure8_count = figure8_metrics.get('count') if isinstance(figure8_metrics, dict) else 0
        figure8_cross = figure8_metrics.get('crossings') if isinstance(figure8_metrics, dict) else 0
        figure8_cps = figure8_metrics.get('cycles_per_second') if isinstance(figure8_metrics, dict) else 0
        
        # ===== SPEED SCORE (40%) =====
        # Based on cones/cycles per second
        # Baseline: slalom ~1.0 cps, figure8 ~0.8 cps
        speed_slalom = min(100, (slalom_cps / 1.2) * 100) if slalom_cps else 0
        speed_figure8 = min(100, (figure8_cps / 1.0) * 100) if figure8_cps else 0
        speed_score = (speed_slalom * 0.5) + (speed_figure8 * 0.5)
        
        # ===== ACCURACY SCORE (35%) =====
        # Based on pattern completion and passes
        # Baseline: 10+ passes, 4+ figure8 patterns
        accuracy_passes = min(100, (slalom_passes / 12.0) * 100) if slalom_passes else 0
        accuracy_figure8 = min(100, (figure8_count / 5.0) * 100) if figure8_count else 0
        accuracy_crossings = min(100, (figure8_cross / 10.0) * 100) if figure8_cross else 0
        accuracy_score = (accuracy_passes * 0.4) + (accuracy_figure8 * 0.3) + (accuracy_crossings * 0.3)
        
        # ===== AGILITY SCORE (25%) =====
        # Based on direction changes in slalom (indicator of quick direction switching)
        # Baseline: 20+ direction changes is excellent
        agility_score = min(100, (slalom_dirs / 20.0) * 100) if slalom_dirs else 0
        
        # ===== FINAL DRIBBLING SCORE =====
        dribbling_score = int(
            (speed_score * 0.40) + 
            (accuracy_score * 0.35) + 
            (agility_score * 0.25)
        )
        dribbling_score = min(99, dribbling_score)  # Cap at 99
        
        # Add score breakdown to results
        results['dribbling_score'] = dribbling_score
        results['score_breakdown'] = {
            'speed_score': int(speed_score),
            'accuracy_score': int(accuracy_score),
            'agility_score': int(agility_score)
        }
        
        return results
