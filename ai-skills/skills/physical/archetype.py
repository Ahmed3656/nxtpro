import cv2
import numpy as np
from pathlib import Path
from typing import Any, Dict, Optional

from src.height_estimator import AutoHeightEstimator

class ArchetypeModule:
    _shared_height_estimator: Optional[AutoHeightEstimator] = None

    def __init__(self, utils):
        self.utils = utils
        self.project_root = Path(__file__).resolve().parents[2]
        self.person_detector_path = self.project_root / "models" / "yolov8n.pt"
        self.ball_detector_path = self.project_root / "models" / "yolo26_ball_v1.pt"
        if ArchetypeModule._shared_height_estimator is None:
            ArchetypeModule._shared_height_estimator = AutoHeightEstimator()
        self.height_estimator = ArchetypeModule._shared_height_estimator
        
        self.height_classes = [
            (167, "Short"),
            (175, "Below Avg"),
            (183, "Average"),
            (191, "Tall"),
            (250, "Very Tall")
        ]
        
        self.width_classes = [
            (35.0, "Very Narrow"),
            (40.0, "Narrow"),
            (45.0, "Medium"),
            (50.0, "Broad"),
            (100.0, "Heavy") 
        ]
        
        self.archetype_matrix = {
            ("Short", "Very Narrow"): ("Pocket Rocket", "Extremely agile with minimal drag."),
            ("Short", "Narrow"):      ("Compact Speedster", "Low center of gravity, high acceleration."),
            ("Short", "Medium"):      ("Balanced Compact", "Sturdy but small."),
            ("Short", "Broad"):       ("Stocky Brawler", "Excellent balance and low center of gravity."),
            ("Short", "Heavy"):       ("Tank / Cube", "Maximum density. Hard to displace."),

            ("Below Avg", "Very Narrow"): ("Wire Frame", "Lightweight, good stamina, lacks mass."),
            ("Below Avg", "Narrow"):      ("Agile Runner", "Standard build for endurance."),
            ("Below Avg", "Medium"):      ("Utility / Standard", "Versatile build."),
            ("Below Avg", "Broad"):       ("Power Compact", "Generates significant force."),
            ("Below Avg", "Heavy"):       ("Bulwark", "Stopping power and mass."),

            ("Average", "Very Narrow"): ("Lean / Ectomorph", "Good strength-to-weight, low collision mass."),
            ("Average", "Narrow"):      ("Athletic Slim", "Classic runner's build."),
            ("Average", "Medium"):      ("Prototypical Athlete", "Balanced mix of speed and strength."),
            ("Average", "Broad"):       ("Robust Athlete", "Good for contact sports."),
            ("Average", "Heavy"):       ("Bruiser", "Uses mass to dominate space."),

            ("Tall", "Very Narrow"): ("Lanky / Rangy", "Exceptional reach, slight frame."),
            ("Tall", "Narrow"):      ("Dynamic Tall", "Good reach with mobility."),
            ("Tall", "Medium"):      ("Strong Forward", "Height and functional muscle."),
            ("Tall", "Broad"):       ("Enforcer", "Controls large areas physically."),
            ("Tall", "Heavy"):       ("Heavyweight", "Dominant physical presence."),

            ("Very Tall", "Very Narrow"): ("Beanstalk", "Extreme reach, needs stability."),
            ("Very Tall", "Narrow"):      ("Tower", "High catch radius."),
            ("Very Tall", "Medium"):      ("Titan", "Rare mass and extreme height."),
            ("Very Tall", "Broad"):       ("Colossus", "Overwhelming physical force."),
            ("Very Tall", "Heavy"):       ("Mountain", "Stationary dominance."),
        }

    def _estimate_height_from_football_debug(self, image_path: str) -> Dict[str, Any]:
        debug: Dict[str, Any] = {
            "method": "football_reference_photo",
            "success": False,
            "failure_reason": None,
            "metrics": {},
            "images": {},
        }

        frame_raw = cv2.imread(image_path)
        if frame_raw is None:
            debug["failure_reason"] = "Could not read input image."
            return debug

        original_h, original_w = frame_raw.shape[:2]
        max_dim = max(original_h, original_w)
        resize_ratio = 1.0
        frame = frame_raw
        if max_dim > 1280:
            resize_ratio = 1280.0 / float(max_dim)
            resized_w = int(round(original_w * resize_ratio))
            resized_h = int(round(original_h * resize_ratio))
            frame = cv2.resize(frame_raw, (resized_w, resized_h), interpolation=cv2.INTER_AREA)

        if not self.person_detector_path.exists():
            debug["failure_reason"] = f"Person detector model missing: {self.person_detector_path}"
            return debug

        try:
            person_detector = self.height_estimator._get_football_model(str(self.person_detector_path))
        except Exception:
            debug["failure_reason"] = "Could not load person detector model."
            return debug

        ball_detector = None
        if self.ball_detector_path.exists():
            try:
                ball_detector = self.height_estimator._get_football_model(str(self.ball_detector_path))
            except Exception:
                ball_detector = None

        person_box = None
        ball_box = None
        selected_ball_conf = 0.0
        selected_ball_area_ratio = 0.0

        # Detect person with COCO detector (stable for person boxes).
        try:
            person_result = person_detector.predict(frame, conf=0.15, classes=[0], verbose=False)[0]
            if person_result.boxes is not None and len(person_result.boxes) > 0:
                people = []
                for box in person_result.boxes:
                    x1, y1, x2, y2 = [int(v) for v in box.xyxy[0].tolist()]
                    conf = float(box.conf[0].item())
                    if conf < 0.18:
                        continue
                    if x2 <= x1 or y2 <= y1:
                        continue
                    area = (x2 - x1) * (y2 - y1)
                    people.append((x1, y1, x2, y2, conf, area))

                if people:
                    people.sort(key=lambda p: p[5] * max(0.35, p[4]), reverse=True)
                    person_box = people[0][:4]
        except Exception:
            person_box = None

        # Detect ball with the same dribbling model used in dribbling modules.
        if ball_detector is not None:
            try:
                ball_result = ball_detector.predict(frame, conf=0.10, verbose=False)[0]
                if ball_result.boxes is not None and len(ball_result.boxes) > 0:
                    candidates = []
                    frame_area = float(frame.shape[0] * frame.shape[1])
                    for box in ball_result.boxes:
                        x1, y1, x2, y2 = [int(v) for v in box.xyxy[0].tolist()]
                        conf = float(box.conf[0].item())
                        if conf < 0.20:
                            continue
                        if x2 <= x1 or y2 <= y1:
                            continue
                        bw = float(x2 - x1)
                        bh = float(y2 - y1)
                        area = float(bw * bh)
                        area_ratio = area / max(frame_area, 1.0)
                        aspect = bw / max(bh, 1e-6)

                        # Reject implausible ball boxes early.
                        if area_ratio < 0.00001 or area_ratio > 0.02:
                            continue
                        if aspect < 0.45 or aspect > 2.2:
                            continue

                        area = float((x2 - x1) * (y2 - y1))
                        candidates.append((x1, y1, x2, y2, conf, area, area_ratio))

                    if candidates:
                        # Prefer candidate near feet of detected person, otherwise highest confidence.
                        if person_box is not None:
                            px1, py1, px2, py2 = person_box
                            pw = max(1.0, float(px2 - px1))
                            ph = max(1.0, float(py2 - py1))
                            near_feet = []
                            for bx1, by1, bx2, by2, bconf, barea, barea_ratio in candidates:
                                cx = (bx1 + bx2) / 2.0
                                cy = (by1 + by2) / 2.0
                                inside_x = (px1 - 0.30 * pw) <= cx <= (px2 + 0.30 * pw)
                                near_y = (py1 + 0.45 * ph) <= cy <= (py2 + 0.35 * ph)
                                if inside_x and near_y:
                                    near_feet.append((bx1, by1, bx2, by2, bconf, barea, barea_ratio))

                            if near_feet:
                                near_feet.sort(key=lambda b: (b[4], b[5]), reverse=True)
                                ball_box = near_feet[0][:4]
                                selected_ball_conf = float(near_feet[0][4])
                                selected_ball_area_ratio = float(near_feet[0][6])

                        if ball_box is None:
                            candidates.sort(key=lambda b: (b[4], b[5]), reverse=True)
                            ball_box = candidates[0][:4]
                            selected_ball_conf = float(candidates[0][4])
                            selected_ball_area_ratio = float(candidates[0][6])
            except Exception:
                ball_box = None

        # Fallback if either box missing.
        if person_box is None or ball_box is None:
            person_fb, ball_fb = self.height_estimator._person_and_ball_boxes(
                frame,
                person_detector,
                fallback_ball_detector=ball_detector,
            )
            person_box = person_box or person_fb
            ball_box = ball_box or ball_fb
            if ball_box is not None and selected_ball_conf <= 0.0:
                selected_ball_conf = 0.0

        detect_img = frame.copy()
        if person_box is not None:
            px1, py1, px2, py2 = person_box
            cv2.rectangle(detect_img, (px1, py1), (px2, py2), (0, 255, 0), 2)
            cv2.putText(detect_img, "Person", (px1, max(25, py1 - 10)), cv2.FONT_HERSHEY_SIMPLEX, 0.7, (0, 255, 0), 2)
        if ball_box is not None:
            bx1, by1, bx2, by2 = ball_box
            cv2.rectangle(detect_img, (bx1, by1), (bx2, by2), (0, 165, 255), 2)
            cv2.putText(detect_img, "Ball", (bx1, max(25, by1 - 10)), cv2.FONT_HERSHEY_SIMPLEX, 0.7, (0, 165, 255), 2)
        debug["images"]["height_detection"] = detect_img

        if person_box is None or ball_box is None:
            debug["failure_reason"] = "Ensure one full-body player and one visible football are in the photo."
            return debug

        pose_data = self.height_estimator._pose_height_pixels_in_person(frame, person_box)
        if pose_data is None:
            debug["failure_reason"] = "Could not detect reliable head and feet landmarks."
            return debug

        ball_diameter_cm = 21.5

        bx1, by1, bx2, by2 = ball_box
        ball_w = max(1.0, float(bx2 - bx1))
        ball_h = max(1.0, float(by2 - by1))
        ball_diameter_px_bbox = (ball_w + ball_h) / 2.0
        ball_diameter_px_refined = self.height_estimator._refine_ball_diameter_px(frame, ball_box)
        if ball_diameter_px_refined is None:
            ball_diameter_px_final = float(ball_diameter_px_bbox)
        else:
            # Robust fuse: if circle refinement disagrees too much with bbox size,
            # trust the smaller diameter to reduce background over-expansion.
            refine_ratio = float(ball_diameter_px_refined / max(ball_diameter_px_bbox, 1e-6))
            if refine_ratio > 1.20 or refine_ratio < 0.80:
                ball_diameter_px_final = float(min(ball_diameter_px_refined, ball_diameter_px_bbox))
            else:
                ball_diameter_px_final = float(0.60 * ball_diameter_px_refined + 0.40 * ball_diameter_px_bbox)

        person_height_px_pose = float(pose_data["height_px"])
        person_height_px_bbox = float(pose_data["bbox_height_px"])
        person_height_px_final = (0.70 * person_height_px_pose + 0.30 * person_height_px_bbox) * 1.045

        min_ball_diameter_px = 6.0
        min_ball_roundness = 0.45
        min_ankle_visibility = 0.25
        min_proximity = 0.55
        min_ball_confidence = 0.20

        px1, py1, px2, py2 = person_box
        ph = max(1.0, float(py2 - py1))
        head_margin = float(pose_data["head_y_px"] - py1)
        foot_margin = float(py2 - pose_data["foot_y_px"])

        ball_roundness = 1.0 - min(1.0, abs(ball_w - ball_h) / max(ball_w, ball_h))

        ball_cx = (bx1 + bx2) / 2.0
        ball_cy = (by1 + by2) / 2.0
        pw = max(1.0, float(px2 - px1))
        near_feet_x = 1.0 if (px1 - 0.30 * pw) <= ball_cx <= (px2 + 0.30 * pw) else 0.0
        near_feet_y = 1.0 if (py1 + 0.45 * ph) <= ball_cy <= (py2 + 0.35 * ph) else 0.0
        proximity = 0.5 * near_feet_x + 0.5 * near_feet_y

        passes = {
            "ball_size": ball_diameter_px_final >= min_ball_diameter_px,
            "ball_confidence": selected_ball_conf >= min_ball_confidence,
            "head_margin": head_margin <= 0.25 * ph,
            "foot_margin": foot_margin <= 0.22 * ph,
            "ankle_visibility": min(float(pose_data["left_ankle_vis"]), float(pose_data["right_ankle_vis"])) >= min_ankle_visibility,
            "ball_roundness": ball_roundness >= min_ball_roundness,
            "proximity": proximity >= min_proximity,
            "ball_refined_circle": ball_diameter_px_refined is not None,
        }

        scale_cm_per_px = float(ball_diameter_cm / max(ball_diameter_px_final, 1e-6))
        est_height_cm = float(np.clip(person_height_px_final * scale_cm_per_px, 120.0, 220.0))
        ball_size_score = float(np.clip((ball_diameter_px_final - min_ball_diameter_px) / 18.0, 0.0, 1.0))
        pose_conf = float(pose_data["pose_conf"])
        frame_conf = float(np.clip(0.50 * pose_conf + 0.22 * ball_roundness + 0.18 * proximity + 0.10 * ball_size_score, 0.0, 1.0))

        overlay = frame.copy()
        cv2.rectangle(overlay, (px1, py1), (px2, py2), (0, 255, 0), 2)
        cv2.rectangle(overlay, (bx1, by1), (bx2, by2), (0, 165, 255), 2)

        head_y = int(round(pose_data["head_y_px"]))
        foot_y = int(round(pose_data["foot_y_px"]))
        cv2.line(overlay, (0, head_y), (overlay.shape[1] - 1, head_y), (255, 255, 0), 2)
        cv2.line(overlay, (0, foot_y), (overlay.shape[1] - 1, foot_y), (255, 0, 255), 2)

        l_ax = int(round(pose_data["left_ankle_x"]))
        l_ay = int(round(pose_data["left_ankle_y"]))
        r_ax = int(round(pose_data["right_ankle_x"]))
        r_ay = int(round(pose_data["right_ankle_y"]))
        cv2.circle(overlay, (l_ax, l_ay), 5, (0, 255, 255), -1)
        cv2.circle(overlay, (r_ax, r_ay), 5, (0, 255, 255), -1)

        text_lines = [
            f"ball_px bbox/ref/final: {ball_diameter_px_bbox:.1f} / {ball_diameter_px_refined if ball_diameter_px_refined is not None else -1:.1f} / {ball_diameter_px_final:.1f}",
            f"person_px pose/bbox/final: {person_height_px_pose:.1f} / {person_height_px_bbox:.1f} / {person_height_px_final:.1f}",
            f"scale cm/px: {scale_cm_per_px:.4f}",
            f"height_cm est: {est_height_cm:.1f} conf: {frame_conf:.3f}",
            f"checks size/round/prox: {int(passes['ball_size'])}/{int(passes['ball_roundness'])}/{int(passes['proximity'])}",
            f"checks head/foot/ankle: {int(passes['head_margin'])}/{int(passes['foot_margin'])}/{int(passes['ankle_visibility'])}",
        ]
        y0 = 26
        for i, line in enumerate(text_lines):
            y = y0 + i * 24
            cv2.putText(overlay, line, (12, y), cv2.FONT_HERSHEY_SIMPLEX, 0.56, (255, 255, 255), 2)

        debug["images"]["height_overlay"] = overlay
        debug["metrics"] = {
            "input_image_shape": [int(original_h), int(original_w)],
            "processed_image_shape": [int(frame.shape[0]), int(frame.shape[1])],
            "resize_ratio": round(float(resize_ratio), 6),
            "person_box": [int(v) for v in person_box],
            "ball_box": [int(v) for v in ball_box],
            "ball_confidence": round(float(selected_ball_conf), 4),
            "ball_area_ratio": round(float(selected_ball_area_ratio), 6),
            "ball_diameter_px_bbox": round(ball_diameter_px_bbox, 3),
            "ball_diameter_px_refined": None if ball_diameter_px_refined is None else round(float(ball_diameter_px_refined), 3),
            "ball_diameter_px_final": round(ball_diameter_px_final, 3),
            "ball_diameter_cm_used": round(ball_diameter_cm, 3),
            "person_height_px_pose": round(person_height_px_pose, 3),
            "person_height_px_bbox": round(person_height_px_bbox, 3),
            "person_height_px_final": round(person_height_px_final, 3),
            "scale_cm_per_px": round(scale_cm_per_px, 6),
            "estimated_height_cm": int(round(est_height_cm)),
            "pose_confidence": round(pose_conf, 4),
            "height_confidence": round(frame_conf, 4),
            "ball_roundness": round(ball_roundness, 4),
            "proximity": round(proximity, 4),
            "head_margin_px": round(head_margin, 3),
            "foot_margin_px": round(foot_margin, 3),
            "left_ankle_visibility": round(float(pose_data["left_ankle_vis"]), 4),
            "right_ankle_visibility": round(float(pose_data["right_ankle_vis"]), 4),
            "checks": passes,
        }

        if all(passes.values()) and frame_conf >= 0.45:
            debug["success"] = True
            debug["height_cm"] = int(round(est_height_cm))
            debug["confidence"] = frame_conf
            return debug

        debug["failure_reason"] = (
            "Football-photo rules failed. Keep full body visible, football near ankles, and stand straight."
        )
        return debug

    def resolve_height_cm(
        self,
        image_path: str,
        user_height_cm: Optional[int] = None,
    ) -> Dict[str, Any]:
        if user_height_cm is not None and user_height_cm > 0:
            return {
                "height_cm": int(user_height_cm),
                "height_source": "user_input",
                "height_confidence": 1.0,
                "height_error": None,
                "height_debug": {
                    "method": "user_input",
                    "success": True,
                    "metrics": {"provided_height_cm": int(user_height_cm)},
                    "images": {},
                },
            }

        football_debug = self._estimate_height_from_football_debug(image_path)
        if football_debug.get("success"):
            football_height = int(football_debug["height_cm"])
            football_conf = float(football_debug.get("confidence", 0.0))

            # Cross-check with pose-world estimate for robustness.
            pose_estimate = self.height_estimator.estimate_from_image(image_path)
            if pose_estimate is not None:
                pose_height = int(pose_estimate.height_cm)
                pose_conf = float(pose_estimate.confidence)
                ratio = float(football_height / max(pose_height, 1))

                football_debug.setdefault("metrics", {})["pose_world_height_cm"] = pose_height
                football_debug["metrics"]["pose_world_confidence"] = round(pose_conf, 4)
                football_debug["metrics"]["football_to_pose_ratio"] = round(ratio, 4)

                # If ball-based estimate is far from pose estimate, prefer pose estimate.
                if ratio < 0.86 or ratio > 1.14:
                    football_debug["metrics"]["final_height_decision"] = "pose_override_due_mismatch"
                    football_debug["metrics"]["selected_height_cm"] = pose_height
                    football_debug["metrics"]["selected_height_source"] = "hybrid_pose_override"
                    return {
                        "height_cm": pose_height,
                        "height_source": "hybrid_pose_override",
                        "height_confidence": float(np.clip(0.65 * pose_conf + 0.35 * football_conf, 0.0, 1.0)),
                        "height_error": None,
                        "height_debug": football_debug,
                    }

                football_debug["metrics"]["final_height_decision"] = "football_reference_kept"
                football_debug["metrics"]["selected_height_cm"] = football_height
                football_debug["metrics"]["selected_height_source"] = "football_reference_photo"

            return {
                "height_cm": football_height,
                "height_source": football_debug.get("method", "football_reference_photo"),
                "height_confidence": football_conf,
                "height_error": None,
                "height_debug": football_debug,
            }

        failure_message = football_debug.get("failure_reason") or (
            "Could not estimate height from image. Upload a full-body photo with "
            "a clear football near the feet, player standing straight."
        )
        return {
            "height_cm": None,
            "height_source": "unresolved",
            "height_confidence": 0.0,
            "height_error": failure_message,
            "height_debug": football_debug,
        }

    def process_image(self, frame, height_cm):
        lms, obj = self.utils.get_pose_landmarks(frame, True)
        
        model = self.utils.get_yolo()
        results = model.predict(frame, conf=0.4, classes=[0], retina_masks=True, verbose=False)
        
        mask = None
        best_box = None
        
        if lms and results and len(results[0].boxes) > 0:
            h, w = frame.shape[:2]
            
            x_coords = [lm.x * w for lm in lms]
            y_coords = [lm.y * h for lm in lms]
            skel_x1, skel_x2 = min(x_coords), max(x_coords)
            skel_y1, skel_y2 = min(y_coords), max(y_coords)
            
            skel_area = (skel_x2 - skel_x1) * (skel_y2 - skel_y1)
            
            best_iou = -1
            best_idx = -1
            
            for i, box in enumerate(results[0].boxes.xyxy):
                box = box.cpu().numpy()
                b_x1, b_y1, b_x2, b_y2 = box
                
                i_x1 = max(skel_x1, b_x1)
                i_y1 = max(skel_y1, b_y1)
                i_x2 = min(skel_x2, b_x2)
                i_y2 = min(skel_y2, b_y2)
                
                inter_area = max(0, i_x2 - i_x1) * max(0, i_y2 - i_y1)
                box_area = (b_x2 - b_x1) * (b_y2 - b_y1)
                
                iou = inter_area / float(box_area + skel_area - inter_area + 1e-6)
                
                if iou > best_iou:
                    best_iou = iou
                    best_idx = i
            
            if best_idx != -1 and results[0].masks is not None:
                mask = (results[0].masks.data[best_idx].cpu().numpy() > 0).astype(np.uint8)
                best_box = results[0].boxes.xyxy[best_idx].cpu().numpy().astype(int)

        metrics, debug_data = self._calculate_build_metrics(mask, height_cm, lms, frame.shape[:2])
        real_width, archetype_data = metrics
        
        debugs = self._generate_debugs(frame, best_box, obj, debug_data, mask)
        
        return real_width, archetype_data, debugs

    def _calculate_build_metrics(self, mask, real_height_cm, landmarks, img_shape):
        fail_response = ((0.0, ("Unknown", "Unknown", "Error", "No description")), None)
        
        if mask is None or not landmarks: return fail_response
        
        h, w = img_shape
        
        if mask.shape[:2] != (h, w):
            mask = cv2.resize(mask, (w, h), interpolation=cv2.INTER_NEAREST)

        l_sh = landmarks[11]
        r_sh = landmarks[12]
        l_hip = landmarks[23]
        r_hip = landmarks[24]
        
        y_top = int((l_sh.y + r_sh.y) / 2 * h)
        y_bottom = int((l_hip.y + r_hip.y) / 2 * h)
        
        y_top = max(0, y_top)
        y_bottom = min(h, y_bottom)
        
        if y_bottom <= y_top: return fail_response

        roi_mask = mask[y_top:y_bottom, :]
        
        total_pixels = np.sum(roi_mask)
        height_px_roi = y_bottom - y_top
        
        avg_width_px = total_pixels / height_px_roi if height_px_roi > 0 else 0

        full_y_ind, _ = np.where(mask > 0)
        if len(full_y_ind) > 0:
            full_height_px = np.max(full_y_ind) - np.min(full_y_ind)
        else:
            full_height_px = height_px_roi 
            
        if full_height_px == 0: full_height_px = 1
        
        cm_per_pixel = real_height_cm / full_height_px
        real_width = avg_width_px * cm_per_pixel
        
        h_class = "Very Tall" 
        for thresh, label in self.height_classes:
            if real_height_cm <= thresh:
                h_class = label
                break
                
        w_class = "Heavy"
        for thresh, label in self.width_classes:
            if real_width <= thresh:
                w_class = label
                break
        
        default_desc = f"A unique combination of {h_class} height and {w_class} build."
        title, desc = self.archetype_matrix.get((h_class, w_class), (f"{h_class} / {w_class}", default_desc))
        
        debug_data = {
            'y_range': (y_top, y_bottom)
        }
        
        return (round(real_width, 2), (h_class, w_class, title, desc)), debug_data

    def _generate_debugs(self, frame, best_box, obj, debug_data, mask_binary):
        debugs = {'original': frame.copy()}
        
        yolo_frame = frame.copy()
        if best_box is not None:
            cv2.rectangle(yolo_frame, (best_box[0], best_box[1]), (best_box[2], best_box[3]), (0, 255, 0), 2)
        debugs['yolo'] = yolo_frame

        seg_frame = np.zeros_like(frame)
        if mask_binary is not None:
            resized_mask = cv2.resize(mask_binary, (frame.shape[1], frame.shape[0]), interpolation=cv2.INTER_NEAREST)
            seg_frame[resized_mask > 0] = [60, 60, 60] 
            
            if debug_data:
                y_top, y_bottom = debug_data['y_range']
                
                working_area = resized_mask.copy()
                working_area[:y_top, :] = 0
                working_area[y_bottom:, :] = 0
                
                seg_frame[working_area > 0] = [0, 255, 0]
                
                h, w = frame.shape[:2]
                cv2.line(seg_frame, (0, y_top), (w, y_top), (0, 0, 255), 2) 
                cv2.line(seg_frame, (0, y_bottom), (w, y_bottom), (255, 0, 0), 2) 

        debugs['mask_cut'] = seg_frame
        
        skel_frame = frame.copy()
        if obj:
            self.utils.draw_skeleton(skel_frame, obj)
        
        if debug_data:
            y_top, y_bottom = debug_data['y_range']
            h, w = frame.shape[:2]
            cv2.line(skel_frame, (0, y_top), (w, y_top), (0, 0, 255), 2)
            cv2.line(skel_frame, (0, y_bottom), (w, y_bottom), (255, 0, 0), 2)

        debugs['skeleton'] = skel_frame
        debugs['debug'] = seg_frame
        
        return debugs