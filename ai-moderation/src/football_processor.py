import torch
import torch.nn as nn
import cv2
import numpy as np
from pathlib import Path
import random
from ultralytics import YOLO
from transformers import XCLIPModel, CLIPImageProcessor

YOLO_MODEL_PATH = "models/football_yolo_v11.pt" 
XCLIP_MODEL_PATH = "models/xclip-3datasets-finetuned.pt"
DEVICE = torch.device('cuda' if torch.cuda.is_available() else 'cpu')
NUM_FRAMES = 180
NUM_CLIPS = 80
LABELS = {0: "Irrelevant", 1: "Non-Professional", 2: "Professional"}

def rotate_frame(frame, angle_code):
    if angle_code == "0":
        return frame
    elif angle_code == "90 Clockwise":
        return cv2.rotate(frame, cv2.ROTATE_90_CLOCKWISE)
    elif angle_code == "90 Counter-Clockwise":
        return cv2.rotate(frame, cv2.ROTATE_90_COUNTERCLOCKWISE)
    elif angle_code == "180":
        return cv2.rotate(frame, cv2.ROTATE_180)
    return frame

def apply_clahe(frame):
    lab = cv2.cvtColor(frame, cv2.COLOR_BGR2LAB)
    l, a, b = cv2.split(lab)
    clahe = cv2.createCLAHE(clipLimit=2.0, tileGridSize=(8,8))
    cl = clahe.apply(l)
    return cv2.cvtColor(cv2.merge((cl,a,b)), cv2.COLOR_LAB2BGR)

def extract_first_frame(video_path):
    cap = cv2.VideoCapture(video_path)
    ret, frame = cap.read()
    cap.release()
    if ret:
        return cv2.cvtColor(frame, cv2.COLOR_BGR2RGB)
    return None

def load_yolo(model_path=YOLO_MODEL_PATH):
    if not Path(model_path).exists():
        raise FileNotFoundError(f"Custom YOLO model not found: {model_path}")
    return YOLO(model_path)

def load_xclip(model_path=XCLIP_MODEL_PATH):
    if not Path(model_path).exists():
        raise FileNotFoundError(f"XCLIP model not found: {model_path}")
    
    processor = CLIPImageProcessor.from_pretrained("microsoft/xclip-base-patch32")
    model = XCLIPModel.from_pretrained("microsoft/xclip-base-patch32")
    
    model.classifier = nn.Linear(model.config.projection_dim, 3)
    
    state_dict = torch.load(model_path, map_location=DEVICE)
    from collections import OrderedDict
    new_state_dict = OrderedDict((k[7:] if k.startswith('module.') else k, v) for k, v in state_dict.items())
    
    model.load_state_dict(new_state_dict)
    model.to(DEVICE)
    model.eval()
    return model, processor

def yolo_filter(video_path, yolo_model, ball_t, goal_t, player_t, green_t, num_debug, rotation):
    cap = cv2.VideoCapture(video_path)
    total = int(cap.get(cv2.CAP_PROP_FRAME_COUNT))
    
    if total == 0:
        cap.release()
        return False, {"reason": "Invalid video", "frames": [], "ball_pct": 0, "player_pct": 0, "goal_pct": 0, "green_pct": 0}
    
    samples = max(10, min(30, total // 10))
    idxs = np.linspace(0, total-1, samples, dtype=int)
    
    ball_count = 0
    player_count = 0
    goal_count = 0
    green_count = 0
    debug_frames = []
    
    if samples > 0:
        debug_indices = set([int(x) for x in np.linspace(0, samples-1, min(num_debug, samples), dtype=int)])
    else:
        debug_indices = set()
    
    for i, idx in enumerate(idxs):
        cap.set(cv2.CAP_PROP_POS_FRAMES, idx)
        ret, frame = cap.read()
        if not ret: continue
        
        frame = rotate_frame(frame, rotation)
        enhanced = apply_clahe(frame)
        
        results = yolo_model(enhanced, conf=0.25, verbose=False)[0]
        
        frame_balls = 0
        frame_players = 0
        frame_goals = 0
        
        for box in results.boxes:
            cls_id = int(box.cls[0])
            cls_name = results.names[cls_id]
            if cls_name.lower() == "ball": frame_balls += 1
            elif cls_name.lower() == "player": frame_players += 1
            elif cls_name.lower() == "goal": frame_goals += 1

        if frame_balls > 0: ball_count += 1
        if frame_goals > 0: goal_count += 1
        if frame_players >= 2: player_count += 1
            
        if i in debug_indices:
            res_plotted = results.plot() 
            debug_frames.append(cv2.cvtColor(res_plotted, cv2.COLOR_BGR2RGB))
        
        hsv = cv2.cvtColor(enhanced, cv2.COLOR_BGR2HSV)
        mask = cv2.inRange(hsv, (35,50,50), (85,255,255))
        if np.mean(mask > 0) > 0.25:
            green_count += 1
    
    cap.release()
    
    b_pct = ball_count / samples if samples > 0 else 0
    p_pct = player_count / samples if samples > 0 else 0
    g_pct = goal_count / samples if samples > 0 else 0
    green_pct = green_count / samples if samples > 0 else 0
    
    has_ball = (b_pct >= ball_t)
    has_goal = (g_pct >= goal_t)
    has_players = (p_pct >= player_t)
    
    if has_ball or has_goal or has_players:
        passed = True
        components = []
        if has_ball: components.append(f"Ball {b_pct:.0%}")
        if has_goal: components.append(f"Goal {g_pct:.0%}")
        if has_players: components.append(f"Players {p_pct:.0%}")
        reason = f"PASSED: {' + '.join(components)}"
    else:
        passed = False
        reason = f"BLOCKED: No Football Objects (B{b_pct:.0%}|G{g_pct:.0%}|P{p_pct:.0%})"
    
    return passed, {
        "reason": reason,
        "frames": debug_frames,
        "ball_pct": b_pct,
        "player_pct": p_pct,
        "goal_pct": g_pct,
        "green_pct": green_pct
    }

def extract_and_predict_clips(
    video_path,
    xclip_model,
    processor,
    yolo_model,
    num_samples,
    rotation,
    ball_t,
    goal_t,
    player_t,
    green_t,
    bias_strength,
    progress_callback=None,
    detailed_progress_callback=None,
):
    cap = cv2.VideoCapture(video_path)
    total = int(cap.get(cv2.CAP_PROP_FRAME_COUNT))
    if total == 0:
        cap.release()
        return [], [], [], [], torch.tensor([1.0,0,0]), torch.tensor([1.0,0,0]), False, "N/A", None, {}
    
    idxs = np.linspace(0, total-1, NUM_FRAMES, dtype=int)
    all_frames = []
    for sample_i, idx in enumerate(idxs):
        cap.set(cv2.CAP_PROP_POS_FRAMES, idx)
        ret, f = cap.read()
        if ret and f.mean() > 10: 
            f = rotate_frame(f, rotation)
            f = cv2.resize(f, (224,224))
            all_frames.append(cv2.cvtColor(f, cv2.COLOR_BGR2RGB))

        if detailed_progress_callback:
            detailed_progress_callback(
                stage="sampling_frames",
                frame_current=int(idx) + 1,
                frame_total=max(total, 1),
                sampled_current=sample_i + 1,
                sampled_total=len(idxs),
            )
    cap.release()
    
    if len(all_frames) < 8:
        return [], [], [], [], torch.tensor([1.0,0,0]), torch.tensor([1.0,0,0]), False, "Not Enough Frames", None, {}
    
    clips = []
    step = max(1, len(all_frames) // NUM_CLIPS)
    for i in range(0, len(all_frames) - 16, step):
        clip = all_frames[i:i+16:2]
        if len(clip) >= 8:
            clips.append(clip[:8])
        if len(clips) >= NUM_CLIPS:
            break
            
    all_raw_probs = []
    
    for i in range(0, len(clips), 10):
        batch = clips[i:i+10]
        flat = [f for c in batch for f in c]
        inputs = processor(images=flat, return_tensors="pt")
        pv = inputs.pixel_values.view(len(batch), 8, 3, 224, 224).to(DEVICE)
        
        with torch.no_grad():
            out = xclip_model.vision_model(pixel_values=pv.flatten(0,1))
            feats = xclip_model.visual_projection(out.pooler_output.view(len(batch),8,-1)).mean(1)
            logits = xclip_model.classifier(feats)
            probs = torch.softmax(logits, dim=1).cpu()
            all_raw_probs.append(probs)
        
        if progress_callback:
            progress_callback((i + len(batch)) / len(clips))
        if detailed_progress_callback:
            detailed_progress_callback(
                stage="xclip_inference",
                frame_current=max(total, 1),
                frame_total=max(total, 1),
                sampled_current=min(i + len(batch), len(clips)),
                sampled_total=len(clips),
            )
        
    raw_tensor = torch.cat(all_raw_probs)
    final_tensor = raw_tensor.clone()
    
    bias_applied = False
    bias_status_text = "Bias NOT Applied"
    bias_details = {} 
    
    _, yolo_info = yolo_filter(video_path, yolo_model, ball_t, goal_t, player_t, green_t, 2, rotation)
    
    if yolo_info and bias_strength > 0:
        b = yolo_info["ball_pct"]
        p = yolo_info["player_pct"]
        g = yolo_info["goal_pct"] 
        
        object_detected = (b >= 0.15) or (g >= 0.15) or (p >= 0.40)
        
        if object_detected:
            current_avg = raw_tensor.mean(dim=0)
            
            score_non_pro = current_avg[1].item()
            score_pro = current_avg[2].item()
            
            if score_pro > score_non_pro:
                winner_idx = 2
            else:
                winner_idx = 1
                
            winner_label = LABELS[winner_idx]
            old_score = current_avg[winner_idx].item()
            
            final_tensor[:, winner_idx] += bias_strength
            
            final_tensor = final_tensor / final_tensor.sum(dim=1, keepdim=True)
            
            new_avg = final_tensor.mean(dim=0)
            new_score = new_avg[winner_idx].item()
            
            bias_applied = True
            bias_status_text = f"Bias (+{bias_strength}) applied to {winner_label}"
            
            bias_details = {
                "winner": winner_label,
                "old": old_score,
                "new": new_score
            }
        else:
            bias_status_text = "Bias Skipped (No Objects Detected)"

    sample_indices = random.sample(range(len(clips)), min(num_samples, len(clips)))
    sample_clips = [clips[i] for i in sample_indices]
    sample_raw = [raw_tensor[i] for i in sample_indices]
    sample_final = [final_tensor[i] for i in sample_indices]
    
    return clips, sample_clips, sample_raw, sample_final, raw_tensor.mean(0), final_tensor.mean(0), bias_applied, bias_status_text, yolo_info, bias_details