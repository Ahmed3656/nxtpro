import sys
import os
import cv2
import time
import numpy as np
import streamlit as st
import tempfile
from pathlib import Path

current_file_path = Path(__file__).resolve()
project_root = current_file_path.parents[2]
sys.path.append(str(project_root))

from src.utils import CommonUtils
from skills.passing.analyzer import TrackerEngine, PassSession, PassScorer, PassUtils

BASE_DIR = current_file_path.parent
TEMP_DIR = BASE_DIR / "temp"
os.makedirs(TEMP_DIR, exist_ok=True)

st.set_page_config(page_title="Pass AI Analysis", layout="wide", initial_sidebar_state="collapsed")

def load_css():
    css_path = BASE_DIR / "assets" / "style.css"
    
    custom_css = """
    <style>
        @keyframes float {
            0%, 100% { transform: translateY(0px); }
            50% { transform: translateY(-10px); }
        }
        
        .hero-title {
            font-size: 3rem;
            font-weight: 900;
            text-align: center;
            color: #FFD700;
            animation: float 3s ease-in-out infinite;
            margin: 30px 0 20px 0;
            letter-spacing: 2px;
            cursor: pointer;
            transition: all 0.3s ease;
            font-family: 'Arial Black', sans-serif;
            position: relative;
            text-shadow: none;
        }
        
        .hero-title:hover {
            transform: scale(1.05) translateY(-5px);
            letter-spacing: 4px;
            color: #FFA500;
        }
        
        .subtitle {
            text-align: center;
            color: #bbb;
            font-size: 1.2rem;
            margin-bottom: 50px;
            letter-spacing: 1px;
            font-weight: 400;
            animation: float 4s ease-in-out infinite;
        }
        
        .hero-container {
            padding: 20px 0 30px 0;
            border-bottom: 2px solid rgba(255, 215, 0, 0.3);
            margin-bottom: 30px;
            background: linear-gradient(180deg, rgba(0,0,0,0.3) 0%, rgba(0,0,0,0) 100%);
        }

        .metric-box {
            background: #222;
            border: 1px solid #FFD700;
            border-radius: 10px;
            padding: 15px;
            text-align: center;
        }
        .metric-val { font-size: 2rem; font-weight: bold; color: white; }
        .metric-lbl { font-size: 0.9rem; color: #888; text-transform: uppercase; }
    </style>
    """
    st.markdown(custom_css, unsafe_allow_html=True)

    if css_path.exists():
        with open(css_path, encoding='utf-8') as f:
            st.markdown(f'<style>{f.read()}</style>', unsafe_allow_html=True)

load_css()

def save_temp_file(uploaded):
    if uploaded is None: return None
    uploaded.seek(0)
    suffix = Path(uploaded.name).suffix
    tfile = tempfile.NamedTemporaryFile(delete=False, suffix=suffix, dir=str(TEMP_DIR))
    tfile.write(uploaded.read())
    tfile.close()
    return tfile

if 'utils' not in st.session_state:
    st.session_state.utils = CommonUtils(app_mode="pass")

def draw_visuals(frame, players, ball, active_pass, main_id):
    overlay = frame.copy()
    
    if active_pass:
        pts = active_pass.get("ball_positions", [])
        if len(pts) > 1:
            for i in range(1, len(pts)):
                p1 = (int(pts[i-1][0]), int(pts[i-1][1]))
                p2 = (int(pts[i][0]), int(pts[i][1]))
                cv2.line(overlay, p1, p2, (255, 215, 0), 2)

    for p in players:
        x1, y1, x2, y2 = p["bbox"]
        pid = p["id"]
        
        color = (0, 255, 0)
        label = f"P{pid}"
        
        if pid == main_id:
            color = (0, 165, 255)
            label = "HERO"
        
        cv2.rectangle(overlay, (x1, y1), (x2, y2), color, 2)
        cv2.putText(overlay, label, (x1, y1 - 10), cv2.FONT_HERSHEY_SIMPLEX, 0.5, color, 2)

    if ball:
        bx1, by1, bx2, by2 = ball["bbox"]
        cx, cy = int((bx1+bx2)/2), int((by1+by2)/2)
        cv2.circle(overlay, (cx, cy), 6, (0, 0, 255), -1)
        cv2.circle(overlay, (cx, cy), 8, (255, 255, 255), 1)

    cv2.addWeighted(overlay, 0.7, frame, 0.3, 0, frame)
    return frame

def main():
    st.markdown("""
    <div class='hero-container'>
        <h1 class='hero-title'>PASSING INTELLIGENCE</h1>
        <p class='subtitle'>Elite Vision & Distribution Analytics</p>
    </div>
    """, unsafe_allow_html=True)

    c_upload, c_info = st.columns([1, 2])
    
    with c_upload:
        st.markdown("### Upload Footage")
        video_file = st.file_uploader("Select MP4/MOV", type=["mp4", "mov"])
        
    with c_info:
        st.markdown("### Analysis Modules")
        m1, m2, m3 = st.columns(3)
        with m1:
            st.markdown("""
            <div class="task-box accent-gold" style="height:120px; padding:1rem;">
                <div class="task-number" style="font-size:2rem;">🎯</div>
                <div class="task-name">Accuracy</div>
            </div>
            """, unsafe_allow_html=True)
        with m2:
            st.markdown("""
            <div class="task-box accent-gold" style="height:120px; padding:1rem;">
                <div class="task-number" style="font-size:2rem;">⚡</div>
                <div class="task-name">Speed</div>
            </div>
            """, unsafe_allow_html=True)
        with m3:
            st.markdown("""
            <div class="task-box accent-gold" style="height:120px; padding:1rem;">
                <div class="task-number" style="font-size:2rem;">🧠</div>
                <div class="task-name">Vision</div>
            </div>
            """, unsafe_allow_html=True)

    if video_file:
        st.divider()
        if st.button("RUN ANALYSIS", type="primary"):
            tfile = save_temp_file(video_file)
            output_path = str(TEMP_DIR / "pass_result.mp4")
            
            progress_bar = st.progress(0)
            status_text = st.empty()
            
            model = st.session_state.utils.get_yolo()
            tracker = TrackerEngine(model)
            session = PassSession()
            
            cap = cv2.VideoCapture(tfile.name)
            width = int(cap.get(cv2.CAP_PROP_FRAME_WIDTH))
            height = int(cap.get(cv2.CAP_PROP_FRAME_HEIGHT))
            fps = int(cap.get(cv2.CAP_PROP_FPS))
            total_frames = int(cap.get(cv2.CAP_PROP_FRAME_COUNT))
            
            out = cv2.VideoWriter(output_path, cv2.VideoWriter_fourcc(*'avc1'), fps, (width, height))
            if not out.isOpened():
                out = cv2.VideoWriter(output_path, cv2.VideoWriter_fourcc(*'mp4v'), fps, (width, height))
            
            frame_idx = 0
            
            while cap.isOpened():
                ret, frame = cap.read()
                if not ret: break
                frame_idx += 1
                
                res = tracker.process_frame(frame)
                session_state = session.update(frame_idx, res["players"], res["ball"])
                
                frame = draw_visuals(
                    frame, 
                    res["players"], 
                    res["ball"], 
                    session_state["active_pass"],
                    session_state["main_player_id"]
                )
                
                out.write(frame)
                
                if frame_idx % 5 == 0:
                    pct = min(1.0, frame_idx / total_frames)
                    progress_bar.progress(pct)
                    status_text.text(f"Tracking Objects... {int(pct*100)}%")
            
            cap.release()
            out.release()
            
            progress_bar.progress(1.0)
            status_text.text("Finalizing Metrics...")
            time.sleep(0.5)
            progress_bar.empty()
            status_text.empty()
            
            passes = session.completed_passes
            pass_metrics = []
            for p in passes:
                m = PassScorer.extract_pass_features(p)
                if m: pass_metrics.append(m)
            
            avg_score = 0
            avg_speed = 0
            avg_acc = 0
            
            if pass_metrics:
                scores = [x['score'] for x in pass_metrics]
                speeds = [x['speed'] for x in pass_metrics]
                accs = [x['accuracy'] for x in pass_metrics]
                
                avg_score = int(sum(scores) / len(scores))
                avg_speed = sum(speeds) / len(speeds)
                avg_acc = (sum(accs) / len(accs)) * 100
            
            c_res_vid, c_res_stats = st.columns([1.2, 1])
            
            with c_res_vid:
                st.video(output_path)
            
            with c_res_stats:
                html_card = f"""
<div style="background: linear-gradient(145deg, #111, #1a1a1a); border: 2px solid #FFD700; border-radius: 15px; padding: 20px; text-align: center; box-shadow: 0 0 20px rgba(255, 215, 0, 0.2);">
<h3 style="color:#FFD700; margin:0; letter-spacing:3px; font-size:1.2rem;">PAS SCORE</h3>
<h1 style="color:#fff; font-size:5rem; margin:10px 0; font-family:sans-serif;">{avg_score}</h1>
<div style="background:#222; border-radius:10px; padding:15px; margin-top:20px; text-align:left;">
<div style="display:flex; justify-content:space-between; margin-bottom:10px; border-bottom:1px solid #444; padding-bottom:5px;">
<span style="color:#aaa;">Completed Passes</span>
<span style="color:#fff; font-weight:bold;">{len(pass_metrics)}</span>
</div>
<div style="display:flex; justify-content:space-between; margin-bottom:10px; border-bottom:1px solid #444; padding-bottom:5px;">
<span style="color:#aaa;">Avg Accuracy</span>
<span style="color:#fff; font-weight:bold;">{int(avg_acc)}%</span>
</div>
<div style="display:flex; justify-content:space-between;">
<span style="color:#aaa;">Ball Speed</span>
<span style="color:#fff; font-weight:bold;">{avg_speed:.1f} px/f</span>
</div>
</div>
</div>
"""
                st.markdown(html_card, unsafe_allow_html=True)
            
            if pass_metrics:
                st.markdown("### Pass Breakdown")
                for i, pm in enumerate(pass_metrics):
                    with st.expander(f"Pass #{i+1} - Score: {int(pm['score'])}"):
                        cols = st.columns(3)
                        cols[0].metric("Accuracy", f"{int(pm['accuracy']*100)}%")
                        cols[1].metric("Speed", f"{pm['speed']:.2f}")
                        cols[2].metric("Distance", f"{int(pm.get('distance', 0) or 0)}")

            try:
                os.remove(tfile.name)
            except:
                pass

if __name__ == "__main__":
    main()