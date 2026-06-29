import torch
import sys
import os

sys.path.append(os.path.abspath(os.path.join(os.path.dirname(__file__), '..')))

import gc
import shutil
from datetime import datetime
import pandas as pd
import streamlit as st
from src import football_processor as fp

os.environ["KMP_DUPLICATE_LIB_OK"] = "TRUE"

BASE_DIR = os.path.dirname(__file__)
LOG_DIR = os.path.join(BASE_DIR, "logs")
TEMP_DIR = os.path.join(BASE_DIR, "temp")
ASSETS_DIR = os.path.join(BASE_DIR, "assets")

os.makedirs(LOG_DIR, exist_ok=True)
os.makedirs(TEMP_DIR, exist_ok=True)

LOG_FILE = os.path.join(LOG_DIR, "football_analysis_log.csv")
BATCH_LOG_FILE = os.path.join(LOG_DIR, "football_batch_log.csv")


def _safe_pct(value):
    return f"{float(value):.1%}"


def _winner_from_scores(scores):
    idx = int(max(range(len(scores)), key=lambda i: scores[i]))
    return fp.LABELS[idx]

st.set_page_config(page_title="Football Content Classifier", layout="wide", initial_sidebar_state="expanded")

def load_css():
    css_path = os.path.join(ASSETS_DIR, 'style.css')
    if os.path.exists(css_path):
        with open(css_path, encoding='utf-8') as f:
            st.markdown(f'<style>{f.read()}</style>', unsafe_allow_html=True)
    else:
        st.warning(f"Style file not found: {css_path}")

load_css()

@st.cache_resource
def get_yolo_model():
    model_path = os.path.join(BASE_DIR, "..", fp.YOLO_MODEL_PATH)
    return fp.load_yolo(model_path)

@st.cache_resource
def get_xclip_model():
    model_path = os.path.join(BASE_DIR, "..", fp.XCLIP_MODEL_PATH)
    return fp.load_xclip(model_path)

try:
    yolo_model = get_yolo_model()
    xclip_model, processor = get_xclip_model()
except Exception as e:
    st.error(f"Model Loading Error: {e}")
    st.stop()

def display_header():
    st.markdown("""
        <div style="text-align: center; padding: 2rem 0;">
            <h1 class='main-title'>Football Content Classifier</h1>
            <p class='subtitle'>Advanced Video Classification & Content Analysis</p>
        </div>
    """, unsafe_allow_html=True)

def display_section_header(title):
    st.markdown(f"<div class='section-header'>{title}</div>", unsafe_allow_html=True)

def display_upload_header(title):
    st.markdown(f"<div class='upload-header'>{title}</div>", unsafe_allow_html=True)

def display_stats_grid(stats):
    cards_html = ""
    for item in stats:
        if len(item) == 4:
            label, value, color, subtext = item
        else:
            label, value, color = item
            subtext = ""
        sub_html = f"<div class='stat-subtext'>{subtext}</div>" if subtext else ""
        cards_html += f"<div class='stat-box {color}'><div class='stat-value'>{value}</div><div class='stat-label'>{label}</div>{sub_html}</div>"
    
    final_html = f"<div class='stat-container'>{cards_html}</div>"
    st.markdown(final_html, unsafe_allow_html=True)

def display_verdict(verdict_text):
    st.markdown(f"""
        <div class='verdict-container'>
            <div class='verdict-title'>AI Classification Verdict</div>
            <div class='verdict-text'>{verdict_text}</div>
        </div>
    """, unsafe_allow_html=True)

def log_result(
    name,
    verdict,
    final_scores,
    details,
    log_file=LOG_FILE,
    raw_scores=None,
    bias_applied=False,
    bias_strength=0.0,
    bias_details=None,
    yolo_reason="",
    batch_id="",
):
    raw_scores = raw_scores or final_scores
    bias_details = bias_details or {}

    winner_before = _winner_from_scores(raw_scores)
    winner_after = _winner_from_scores(final_scores)

    row = [
        datetime.now().strftime("%Y-%m-%d %H:%M:%S"),
        batch_id,
        name,
        yolo_reason,
        details,
        _safe_pct(raw_scores[0]),
        _safe_pct(raw_scores[1]),
        _safe_pct(raw_scores[2]),
        winner_before,
        _safe_pct(final_scores[0]),
        _safe_pct(final_scores[1]),
        _safe_pct(final_scores[2]),
        winner_after,
        bool(bias_applied),
        bias_details.get("winner", ""),
        _safe_pct(bias_strength) if bias_applied else "0.0%",
        _safe_pct(bias_details["old"]) if "old" in bias_details else "",
        _safe_pct(bias_details["new"]) if "new" in bias_details else "",
        verdict,
    ]
    columns = [
        "Time",
        "BatchId",
        "Video",
        "YOLOReason",
        "Details",
        "IrrelevantBefore",
        "NonProBefore",
        "ProBefore",
        "WinnerBefore",
        "IrrelevantAfter",
        "NonProAfter",
        "ProAfter",
        "WinnerAfter",
        "BiasApplied",
        "BiasWinner",
        "BiasStrength",
        "BiasWinnerBefore",
        "BiasWinnerAfter",
        "Verdict",
    ]

    df = pd.DataFrame(
        [row],
        columns=columns,
    )

    expected_header = ",".join(columns)
    if os.path.exists(log_file):
        with open(log_file, "r", encoding="utf-8", errors="ignore") as existing:
            first_line = existing.readline().strip()
        if first_line and first_line != expected_header:
            legacy_stamp = datetime.now().strftime("%Y%m%d_%H%M%S")
            legacy_path = f"{os.path.splitext(log_file)[0]}_legacy_{legacy_stamp}.csv"
            shutil.move(log_file, legacy_path)

    header = not os.path.exists(log_file)
    df.to_csv(log_file, mode='a', header=header, index=False)

def main():
    display_header()
    
    st.sidebar.markdown("### Control Panel")
    
    with st.sidebar.expander("Object Detection (YOLO)", expanded=True):
        use_yolo = st.checkbox("Enable YOLO Filter", True)
        if use_yolo:
            ball_t = st.slider("Ball Threshold", 0, 100, 40) / 100
            goal_t = st.slider("Goal Threshold", 0, 100, 40) / 100
            player_t = st.slider("Player Threshold", 0, 100, 70) / 100
            green_t = st.slider("Field Green %", 0, 100, 60) / 100
        else:
            ball_t = goal_t = player_t = green_t = 0.0

    with st.sidebar.expander("Advanced Settings", expanded=False):
        bias_strength = st.slider("Bias Strength", 0.0, 0.8, 0.13, 0.01)
        show_debug = st.checkbox("Show Debug Frames", True)
        debug_count = st.slider("Frame Sample Count", 4, 64, 8)

    tab1, tab2 = st.tabs(["SINGLE VIDEO ANALYSIS", "BATCH PROCESSOR"])

    with tab1:
        display_upload_header("1. Upload Source Media")
        video_file = st.file_uploader("Drag and drop video here", type=["mp4","mov","avi","mkv"])
        
        if video_file:
            st.divider()
            col_vid, col_rot = st.columns([3, 1])
            temp_path = os.path.join(TEMP_DIR, "temp_video.mp4")
            with open(temp_path, "wb") as f: f.write(video_file.read())

            with col_rot:
                st.markdown("#### 2. Configuration")
                rotation_option = st.selectbox("Video Rotation", ["0", "90 Clockwise", "90 Counter-Clockwise", "180"], index=0)
                st.info("Adjust rotation if video appears sideways in preview.")

            with col_vid:
                frame = fp.extract_first_frame(temp_path)
                if frame is not None:
                    frame = fp.rotate_frame(frame, rotation_option)
                    st.image(frame, caption="Input Preview", use_container_width=True)

            if st.button("INITIALIZE ANALYSIS", type="primary"):
                yolo_passed = False
                yolo_info = None
                
                if use_yolo:
                    with st.spinner("Stage 1: Scanning for Objects (YOLO)..."):
                        yolo_passed, yolo_info = fp.yolo_filter(
                            temp_path, yolo_model, ball_t, goal_t, player_t, green_t, debug_count, rotation_option
                        )
                    
                    display_section_header("Stage 1: Detection Metrics")
                    display_stats_grid([
                        ("Ball Confidence", f"{yolo_info['ball_pct']:.0%}", "box-blue"),
                        ("Goal Detection", f"{yolo_info['goal_pct']:.0%}", "box-purple"),
                        ("Player Density", f"{yolo_info['player_pct']:.0%}", "box-orange"),
                        ("Field Coverage", f"{yolo_info['green_pct']:.0%}", "box-green"),
                    ])
                    
                    if show_debug and len(yolo_info["frames"]) > 0:
                        st.caption("YOLO Debug Frames")
                        yolo_frames = yolo_info["frames"][:debug_count]
                        cols = st.columns(4)
                        for i, img in enumerate(yolo_frames):
                            with cols[i % 4]:
                                st.image(img, use_container_width=True)

                    if not yolo_passed:
                        st.warning(f"YOLO did not detect strong football objects: {yolo_info['reason']}. Continuing to X-CLIP (non-blocking mode).")
                
                with st.spinner("Stage 2: Neural Content Analysis (X-CLIP)..."):
                    bar = st.progress(0)
                    def update_progress(p): bar.progress(p)
                    _, sample_clips, _, sample_final, raw_avg, final_avg, bias_applied, bias_txt, _, bias_details = fp.extract_and_predict_clips(
                        temp_path, xclip_model, processor, yolo_model, debug_count, rotation_option, 
                        ball_t, goal_t, player_t, green_t, bias_strength, progress_callback=update_progress
                    )
                    bar.empty()
                    
                    verdict = fp.LABELS[final_avg.argmax().item()]
                    display_section_header("Stage 2: Classification Results")
                    display_verdict(verdict)
                    
                    if bias_applied and bias_details:
                        bias_box_val = f"+{bias_strength:.0%}" 
                        bias_box_label = f"Bias: {bias_details['winner']}"
                        bias_box_sub = f"{bias_details['old']:.1%} -> {bias_details['new']:.1%}"
                    else:
                        bias_box_val = "None"
                        bias_box_label = "Bias Modifier"
                        bias_box_sub = "Threshold not met"

                    display_stats_grid([
                        ("Professional", f"{final_avg[2]:.1%}", "box-purple"),
                        ("Non-Professional", f"{final_avg[1]:.1%}", "box-blue"),
                        ("Irrelevant", f"{final_avg[0]:.1%}", "box-red"),
                        (bias_box_label, bias_box_val, "box-orange", bias_box_sub),
                    ])
                    
                    if show_debug and len(sample_clips) > 0:
                        st.caption("X-CLIP Content Analysis")
                        cols = st.columns(4)
                        for i, (clip_frames, probs) in enumerate(zip(sample_clips, sample_final)):
                            mid_frame = clip_frames[len(clip_frames)//2]
                            top_idx = probs.argmax().item()
                            top_label = fp.LABELS[top_idx]
                            color_map = {0: "#ff4757", 1: "#0072ff", 2: "#8E2DE2"}
                            label_color = color_map.get(top_idx, "#fff")
                            with cols[i % 4]:
                                st.image(mid_frame, use_container_width=True)
                                st.markdown(f"<div style='text-align:center; font-size:0.8rem; margin-top:5px;'>Clip {i+1}: <span style='color:{label_color}; font-weight:bold;'>{top_label}</span></div>", unsafe_allow_html=True)
                    
                    yolo_reason = yolo_info["reason"] if (use_yolo and yolo_info) else "Raw"
                    log_result(
                        video_file.name,
                        verdict,
                        final_avg.tolist(),
                        f"{yolo_reason} | {bias_txt}",
                        raw_scores=raw_avg.tolist(),
                        bias_applied=bias_applied,
                        bias_strength=bias_strength,
                        bias_details=bias_details,
                        yolo_reason=yolo_reason,
                    )

    with tab2:
        display_section_header("Batch Processor")
        video_files = st.file_uploader("Upload Multiple Videos", type=["mp4","mov","avi","mkv"], accept_multiple_files=True)
        if video_files:
            if "batch_rotations" not in st.session_state: st.session_state.batch_rotations = {}
            cols = st.columns(3)
            for idx, vf in enumerate(video_files):
                with cols[idx % 3]:
                    st.markdown(f"**{vf.name}**")
                    st.session_state.batch_rotations[vf.name] = st.selectbox("Rot", ["0", "90 Clockwise", "90 Counter", "180"], key=f"b_{vf.name}")
                    preview_temp = os.path.join(TEMP_DIR, f"preview_{idx}.mp4")
                    vf.seek(0)
                    with open(preview_temp, "wb") as f:
                        f.write(vf.read())
                    first_frame = fp.extract_first_frame(preview_temp)
                    if first_frame is not None:
                        first_frame = fp.rotate_frame(first_frame, st.session_state.batch_rotations[vf.name])
                        st.image(first_frame, caption="Rotation Preview", use_container_width=True)
                    else:
                        st.caption("Preview unavailable")
            
            st.divider()
            if st.button("RUN BATCH JOB", type="primary"):
                results = []
                batch_run_id = datetime.now().strftime("%Y%m%d_%H%M%S")
                batch_log_path = os.path.join(LOG_DIR, f"football_batch_log_{batch_run_id}.csv")
                prog_bar = st.progress(0)
                status = st.empty()
                video_progress = st.empty()
                process_temp = os.path.join(TEMP_DIR, "temp_batch.mp4")
                
                for idx, vf in enumerate(video_files):
                    status.markdown(f"**Processing:** `{vf.name}` ({idx+1}/{len(video_files)})")
                    vf.seek(0)
                    with open(process_temp, "wb") as f: f.write(vf.read())
                    rot = st.session_state.batch_rotations[vf.name]
                    try:
                        y_passed, y_reason = True, "N/A"
                        if use_yolo:
                            y_passed, y_info = fp.yolo_filter(process_temp, yolo_model, ball_t, goal_t, player_t, green_t, 4, rot)
                            y_reason = y_info['reason']

                        def update_video_progress(stage, frame_current, frame_total, sampled_current, sampled_total):
                            if stage == "sampling_frames":
                                video_progress.markdown(
                                    f"Current video progress: **{vf.name}** | Frame **{frame_current}/{frame_total}** | Sampled frame **{sampled_current}/{sampled_total}**"
                                )
                            elif stage == "xclip_inference":
                                video_progress.markdown(
                                    f"Current video progress: **{vf.name}** | Frame **{frame_total}/{frame_total}** | X-CLIP clips **{sampled_current}/{sampled_total}**"
                                )

                        _, _, _, _, raw_avg, final_avg, bias_applied, b_txt, _, b_details = fp.extract_and_predict_clips(
                            process_temp,
                            xclip_model,
                            processor,
                            yolo_model,
                            4,
                            rot,
                            ball_t,
                            goal_t,
                            player_t,
                            green_t,
                            bias_strength,
                            detailed_progress_callback=update_video_progress,
                        )
                        verdict = fp.LABELS[final_avg.argmax().item()]
                        note_prefix = y_reason
                        if use_yolo and not y_passed:
                            note_prefix = f"{y_reason} | Non-blocking pass to X-CLIP"
                        res = {"Video": vf.name, "Verdict": verdict, "Score": f"{final_avg[2]:.1%}", "Note": f"{note_prefix} | {b_txt}"}
                        log_result(
                            vf.name,
                            verdict,
                            final_avg.tolist(),
                            f"{note_prefix} | {b_txt}",
                            log_file=batch_log_path,
                            raw_scores=raw_avg.tolist(),
                            bias_applied=bias_applied,
                            bias_strength=bias_strength,
                            bias_details=b_details,
                            yolo_reason=y_reason,
                            batch_id=batch_run_id,
                        )
                        results.append(res)
                    except Exception as e:
                        results.append({"Video": vf.name, "Verdict": "Error", "Score": "0%", "Note": str(e)})
                    gc.collect()
                    torch.cuda.empty_cache()
                    prog_bar.progress((idx + 1) / len(video_files))
                
                status.success("Batch Processing Complete")
                video_progress.markdown("Current video progress: **Completed**")
                shutil.copyfile(batch_log_path, BATCH_LOG_FILE)
                st.session_state.latest_batch_log_path = batch_log_path
                st.session_state.latest_batch_run_id = batch_run_id
                st.dataframe(pd.DataFrame(results), use_container_width=True)

    st.sidebar.divider()
    st.sidebar.markdown("### Data Logs")
    if os.path.exists(LOG_FILE):
        with open(LOG_FILE, "rb") as f:
            st.sidebar.download_button(
                "Download Analysis Log",
                f.read(),
                "football_analysis_log.csv",
                key="download_analysis_log",
            )

    latest_batch_log = st.session_state.get("latest_batch_log_path")
    if latest_batch_log and os.path.exists(latest_batch_log):
        with open(latest_batch_log, "rb") as f:
            st.sidebar.download_button(
                "Download Latest Batch Log",
                f.read(),
                os.path.basename(latest_batch_log),
                key="download_latest_batch_log",
            )
    elif os.path.exists(BATCH_LOG_FILE):
        with open(BATCH_LOG_FILE, "rb") as f:
            st.sidebar.download_button(
                "Download Latest Batch Log",
                f.read(),
                os.path.basename(BATCH_LOG_FILE),
                key="download_fallback_batch_log",
            )

if __name__ == "__main__":
    main()