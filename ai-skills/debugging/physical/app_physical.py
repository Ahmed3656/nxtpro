import sys
import os
import gc
import cv2
import time
import numpy as np
import streamlit as st
import tempfile
import importlib
import pandas as pd
from datetime import datetime
from pathlib import Path

current_file_path = Path(__file__).resolve()
project_root = current_file_path.parents[2] 
sys.path.append(str(project_root))

import skills.physical.high_knees as hk_module 
import skills.physical.archetype as archetype_module
import skills.physical.service as physical_service_module

BASE_DIR = current_file_path.parent
TEMP_DIR = BASE_DIR / "temp"
LOG_DIR = BASE_DIR / "logs"
os.makedirs(TEMP_DIR, exist_ok=True)
os.makedirs(LOG_DIR, exist_ok=True)

st.set_page_config(page_title="Physical Skill Analysis", layout="wide", initial_sidebar_state="collapsed")

def load_css():
    possible_paths = [
        BASE_DIR.parent / "assets" / "style.css",
        BASE_DIR / "assets" / "style.css",
        project_root / "debugging" / "assets" / "style.css"
    ]
    
    custom_css = """
    <style>
        .stProgress > div > div > div > div { height: 25px; background-color: #4CAF50; }
        .block-container { padding-top: 2rem; }
        video { border-radius: 8px; margin-bottom: 10px; }
        .metric-container { background: #1E1E1E; padding: 15px; border-radius: 10px; }
        .result-card { background-color: #262730; padding: 15px; border-radius: 10px; border: 1px solid #444; height: 100%; }
        .result-header { color: #d4af37; font-size: 1.1rem; margin-bottom: 10px; font-weight: bold; border-bottom: 1px solid #444; padding-bottom: 10px; min-height: 60px; display: flex; flex-direction: column; justify-content: center; }
        .result-stats { font-size: 0.85rem; color: #bbb; font-weight: normal; margin-top: 4px; }
    </style>
    """
    st.markdown(custom_css, unsafe_allow_html=True)

    for css_path in possible_paths:
        if css_path.exists():
            with open(css_path, encoding='utf-8') as f:
                st.markdown(f'<style>{f.read()}</style>', unsafe_allow_html=True)
            break

load_css()

def save_temp_standalone(uploaded):
    if uploaded is None: return None
    uploaded.seek(0)
    suffix = Path(uploaded.name).suffix
    tfile = tempfile.NamedTemporaryFile(delete=False, suffix=suffix, dir=str(TEMP_DIR))
    tfile.write(uploaded.read())
    tfile.close()
    return tfile

def save_temp_image(uploaded):
    if uploaded is None: return None
    uploaded.seek(0)
    path = os.path.join(str(TEMP_DIR), "temp_img.jpg")
    with open(path, "wb") as f:
        f.write(uploaded.read())
    return path

def safe_get(data, key, subkey, default=0):
    try:
        if data and isinstance(data, dict):
            if key in data and data[key] and isinstance(data[key], dict):
                val = data[key].get(subkey)
                return val if val is not None else default
    except Exception:
        pass
    return default

def resize_image_fixed(img, target_width=400):
    if img is None:
        return img
    h, w = img.shape[:2]
    aspect = h / w
    new_w = target_width
    new_h = int(new_w * aspect)
    return cv2.resize(img, (new_w, new_h), interpolation=cv2.INTER_AREA)


def _write_batch_csv(rows, columns, skill_name):
    """Write batch results to a timestamped CSV and return the path."""
    stamp = datetime.now().strftime("%Y%m%d_%H%M%S")
    csv_path = LOG_DIR / f"batch_{skill_name}_{stamp}.csv"
    df = pd.DataFrame(rows, columns=columns)
    df.to_csv(str(csv_path), index=False)
    return csv_path, df


def _batch_physical_ui(skill_key, skill_label, process_fn, metric_columns,
                        extract_metrics_fn, extra_inputs_fn=None):
    """
    Generic batch panel for a physical skill.
    - process_fn(service, input_path, output_path, **extra) -> result dict
    - metric_columns: list of column names for the CSV
    - extract_metrics_fn(result) -> list of values matching metric_columns
    - extra_inputs_fn: optional callable that renders Streamlit inputs and
      returns a dict of extra kwargs for process_fn
    """
    extra_kwargs = {}
    if extra_inputs_fn:
        extra_kwargs = extra_inputs_fn() or {}

    batch_files = st.file_uploader(
        f"Upload {skill_label} Videos",
        type=['mp4', 'mov'],
        accept_multiple_files=True,
        key=f"batch_{skill_key}",
    )

    if not batch_files:
        st.info(f"Upload one or more {skill_label} videos above. "
                "You can add files in multiple rounds before processing.")
        return

    st.write(f"**{len(batch_files)}** video(s) queued")

    if st.button(f"RUN {skill_label.upper()} BATCH", type="primary",
                 key=f"run_batch_{skill_key}"):
        prog_bar = st.progress(0)
        status_txt = st.empty()
        rows = []
        all_columns = ["Filename", "Status"] + metric_columns + ["Error"]
        process_temp = os.path.join(str(TEMP_DIR), f"batch_{skill_key}.mp4")

        for idx, vf in enumerate(batch_files):
            status_txt.markdown(
                f"**Processing:** `{vf.name}` ({idx+1}/{len(batch_files)})")
            vf.seek(0)
            with open(process_temp, "wb") as f:
                f.write(vf.read())

            out_path = os.path.join(
                str(TEMP_DIR), f"batch_{skill_key}_{idx}.mp4")

            try:
                result = process_fn(
                    st.session_state.service, process_temp, out_path,
                    **extra_kwargs)
                metrics = extract_metrics_fn(result)
                rows.append([vf.name, "OK"] + metrics + [""])
            except Exception as e:
                rows.append(
                    [vf.name, "ERROR"]
                    + ["" for _ in metric_columns]
                    + [str(e)])
            finally:
                # RAM-friendly: delete temp files, force garbage collection
                for p in [process_temp, out_path]:
                    try:
                        os.remove(p)
                    except OSError:
                        pass
                gc.collect()

            prog_bar.progress((idx + 1) / len(batch_files))

        status_txt.success(
            f"Batch complete — {len(batch_files)} video(s) processed.")

        csv_path, df = _write_batch_csv(rows, all_columns, skill_key)

        st.dataframe(df, use_container_width=True)

        with open(csv_path, "rb") as f:
            st.download_button(
                f"Download {skill_label} Batch Log (CSV)",
                f.read(),
                file_name=csv_path.name,
                mime="text/csv",
                key=f"dl_batch_{skill_key}",
            )


if 'service' not in st.session_state:
    st.session_state.service = physical_service_module.PhysicalService()

if st.sidebar.button("Reload Physical Modules"):
    importlib.reload(hk_module)
    importlib.reload(archetype_module)
    importlib.reload(physical_service_module)
    st.session_state.service = physical_service_module.PhysicalService()
    st.sidebar.success("Modules reloaded")

query_params = st.query_params
if "page" in query_params:
    st.session_state['current_page'] = query_params["page"]
elif 'current_page' not in st.session_state:
    st.session_state['current_page'] = "home"

MODULES = [
    {"id": "archetype", "name": "Archetype", "number": "A", "color": "blue"},
    {"id": "jump", "name": "Vertical Jump", "number": "B", "color": "orange"},
    {"id": "high_knees", "name": "High Knees", "number": "C", "color": "purple"},
    {"id": "agility", "name": "Agility Test", "number": "D", "color": "green"},
    {"id": "power", "name": "Power / Burpees", "number": "E", "color": "pink"},
    {"id": "pipeline", "name": "Full Pipeline", "number": "🏆", "color": "red"}
]

def main():
    current_id = st.session_state['current_page']

    if current_id == 'home':
        st.markdown("""
        <style>
            @keyframes float {
                0%, 100% { transform: translateY(0px); }
                50% { transform: translateY(-10px); }
            }
            
            .hero-title {
                font-size: 3rem;
                font-weight: 900;
                text-align: center;
                color: #2196F3;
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
                color: #64B5F6;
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
                border-bottom: 2px solid rgba(76, 175, 80, 0.3);
                margin-bottom: 30px;
                background: linear-gradient(180deg, rgba(0,0,0,0.3) 0%, rgba(0,0,0,0) 100%);
            }
        </style>
        <div class='hero-container'>
            <h1 class='hero-title'>PHYSICAL SKILL ANALYSIS</h1>
            <p class='subtitle'> Analyze Athletic Performance with AI </p>
        </div>
        """, unsafe_allow_html=True)
        
        st.markdown("<div class='nav-container'>", unsafe_allow_html=True)
        cols = st.columns(3)
        for i, mod in enumerate(MODULES):
            col = cols[i % 3]
            with col:
                st.markdown(f"""
                <a href="?page={mod['id']}" target="_self" class="task-box-wrapper" style="text-decoration:none;">
                    <div class="task-box accent-{mod['color']}">
                        <div class="task-number">{mod['number']}</div>
                        <div class="task-name">{mod['name']}</div>
                    </div>
                </a>
                """, unsafe_allow_html=True)
        st.markdown("</div>", unsafe_allow_html=True)

    else:
        c_back, c_title = st.columns([1, 8])
        with c_back:
            if st.button("← Home"):
                st.session_state['current_page'] = 'home'
                st.query_params["page"] = "home"
                st.rerun()
        
        curr_mod = next((m for m in MODULES if m['id'] == current_id), None)
        if curr_mod:
            st.markdown(f"<h2 class='section-header'>{curr_mod['name']}</h2>", unsafe_allow_html=True)

        if current_id == "archetype":
            c1, c2 = st.columns([1, 2])
            with c1:
                use_manual_height = st.checkbox("Use Manual Height", value=False)
                h_cm = None
                if use_manual_height:
                    h_cm = int(st.number_input("Height (cm)", 140, 250, 175))
                img_file = st.file_uploader("Upload Body Photo", type=['jpg', 'png'])
                st.caption(
                    "Capture guide: full body visible, stand straight, both feet on ground, "
                    "football near one foot/ankles, and keep arms behind the back if possible."
                )
            
            if img_file:
                path = save_temp_image(img_file)
                c_in, c_rest = st.columns([1, 2])
                c_in.image(path, caption="Input Image", use_column_width=True)
                
                if st.button("Analyze Archetype"):
                    res = st.session_state.service.process_archetype(path, h_cm)

                    height_debug = res.get('height_debug', {}) if res else {}

                    if res and res.get('width', 0) > 0:
                        st.success(f"Result: {res['title']}")
                        m1, m2, m3, m4 = st.columns(4)
                        m1.metric("Est. Width", f"{res['width']} cm")
                        m2.metric("Height Class", res['h_class'])
                        m3.metric("Width Class", res['w_class'])
                        m4.metric("Resolved Height", f"{res.get('player_height_cm', 0)} cm")

                        h1, h2 = st.columns(2)
                        h1.metric("Height Source", str(res.get('height_source', 'unknown')))
                        h2.metric("Height Confidence", f"{float(res.get('height_confidence', 0.0)):.3f}")

                        st.info(res['desc'])

                        if height_debug:
                            st.markdown("### Height Estimation Debug")
                            debug_images = height_debug.get('images', {}) if isinstance(height_debug, dict) else {}
                            db1, db2 = st.columns(2)
                            with db1:
                                if 'height_detection' in debug_images:
                                    st.image(debug_images['height_detection'], caption="Height Detection (Person + Ball)", use_column_width=True, channels="BGR")
                            with db2:
                                if 'height_overlay' in debug_images:
                                    st.image(debug_images['height_overlay'], caption="Height Overlay (Pixels + Scale)", use_column_width=True, channels="BGR")

                            if 'failure_reason' in height_debug and height_debug.get('failure_reason'):
                                st.warning(f"Height Debug Warning: {height_debug.get('failure_reason')}")

                            if not debug_images:
                                st.warning("No height debug images were produced for this run.")

                            with st.expander("Height Debug Metrics", expanded=False):
                                st.json(height_debug.get('metrics', {}))
                        else:
                            st.warning("No height debug payload was returned from archetype service.")
                        
                        st.markdown("### Debug View")
                        d1, d2, d3 = st.columns(3)
                        with d1:
                            if 'yolo' in res['debug_img']: 
                                st.image(res['debug_img']['yolo'], caption="Detection", use_column_width=True, channels="BGR")
                        with d2:
                            if 'mask_cut' in res['debug_img']: 
                                st.image(res['debug_img']['mask_cut'], caption="Seg Cut", use_column_width=True, channels="BGR")
                        with d3:
                            if 'skeleton' in res['debug_img']: 
                                st.image(res['debug_img']['skeleton'], caption="Skeleton", use_column_width=True, channels="BGR")
                    else:
                        err_msg = "Analysis Failed. Could not detect person or skeleton. Ensure image is clear."
                        if res and res.get('height_error'):
                            err_msg = f"Height Estimation Failed: {res['height_error']}"
                        st.error(err_msg)

                        if height_debug:
                            st.markdown("### Height Estimation Debug")
                            debug_images = height_debug.get('images', {}) if isinstance(height_debug, dict) else {}
                            db1, db2 = st.columns(2)
                            with db1:
                                if 'height_detection' in debug_images:
                                    st.image(debug_images['height_detection'], caption="Height Detection (Person + Ball)", use_column_width=True, channels="BGR")
                            with db2:
                                if 'height_overlay' in debug_images:
                                    st.image(debug_images['height_overlay'], caption="Height Overlay (Pixels + Scale)", use_column_width=True, channels="BGR")

                            with st.expander("Height Debug Metrics", expanded=True):
                                st.json(height_debug.get('metrics', {}))
                        else:
                            st.warning("No height debug payload was returned from archetype service.")

        elif current_id == "high_knees":
            hk_single, hk_batch = st.tabs(["SINGLE", "BATCH"])

            with hk_single:
                vid = st.file_uploader("Upload Video", ['mp4', 'mov'], key="hk")
                if vid:
                    vc1, vc2 = st.columns([1, 2])
                    vc1.video(vid) 
                    
                    prog_bar = st.empty()
                    status_txt = st.empty()
                    
                    def hk_callback(c, t):
                        if t > 0:
                            pct = min(1.0, float(c)/float(t))
                            prog_bar.progress(pct)
                            status_txt.text(f"Processing: {int(pct*100)}%")

                    if st.button("Analyze Speed"):
                        tfile = save_temp_standalone(vid)
                        out_path = os.path.join(str(TEMP_DIR), "out_hk.mp4")
                        
                        res = st.session_state.service.process_high_knees(tfile.name, out_path, progress_callback=hk_callback)
                        
                        prog_bar.empty()
                        status_txt.empty()

                        m1, m2, m3 = st.columns(3)
                        m1.metric("Frequency", f"{res['hz']} Hz")
                        m2.metric("Total Reps", f"{res['reps']}")
                        m3.metric("Duration", f"{res['duration']:.2f} s")
                        
                        ov1, ov2 = st.columns([1, 2])
                        ov1.video(res['video'])
                        try: os.remove(tfile.name)
                        except: pass

            with hk_batch:
                def _hk_process(svc, inp, outp):
                    return svc.process_high_knees(inp, outp)

                def _hk_metrics(res):
                    return [res['hz'], res['reps'], f"{res['duration']:.2f}"]

                _batch_physical_ui(
                    "high_knees", "High Knees",
                    _hk_process,
                    ["Frequency (Hz)", "Reps", "Duration (s)"],
                    _hk_metrics,
                )

        elif current_id == "jump":
            jmp_single, jmp_batch = st.tabs(["SINGLE", "BATCH"])

            with jmp_single:
                c_input, c_vid = st.columns([1, 2])
                with c_input:
                    h_val = st.number_input("Jumper Height (cm)", 100, 250, 175, key="jump_h_input")
                with c_vid:
                    vid = st.file_uploader("Upload Jump Video", ['mp4', 'mov'], key="jmp")
                
                if vid:
                    vc1, vc2 = st.columns([1, 2])
                    vc1.video(vid)
                    
                    prog_bar = st.empty()
                    status_txt = st.empty()
                    
                    def jump_callback(c, t):
                        if t > 0:
                            pct = min(1.0, float(c)/float(t))
                            prog_bar.progress(pct)
                            status_txt.text(f"Analyzing Jump: {int(pct*100)}%")

                    if st.button("Analyze Jump"):
                        tfile = save_temp_standalone(vid)
                        out_path = os.path.join(str(TEMP_DIR), "out_jump.mp4")
                        
                        res = st.session_state.service.process_jump(tfile.name, out_path, user_height_cm=h_val, progress_callback=jump_callback)
                        
                        prog_bar.empty()
                        status_txt.empty()

                        m1, m2, m3 = st.columns(3)
                        m1.metric("Jump Height", f"{res['height_cm']} cm")
                        m2.metric("Flight Time", f"{res['flight_time']:.3f} s")
                        m3.metric("Max Reach", f"{res['total_reach']} cm")
                        
                        ov1, ov2 = st.columns([1, 2])
                        ov1.video(res['video'])
                        try: os.remove(tfile.name)
                        except: pass

            with jmp_batch:
                def _jmp_extra():
                    h = st.number_input("Jumper Height (cm)",
                                        100, 250, 175, key="batch_jump_h")
                    return {"user_height_cm": h}

                def _jmp_process(svc, inp, outp, user_height_cm=175):
                    return svc.process_jump(inp, outp,
                                           user_height_cm=user_height_cm)

                def _jmp_metrics(res):
                    return [res['height_cm'], f"{res['flight_time']:.3f}",
                            res.get('total_reach', 0)]

                _batch_physical_ui(
                    "jump", "Vertical Jump",
                    _jmp_process,
                    ["Height (cm)", "Flight Time (s)", "Total Reach (cm)"],
                    _jmp_metrics,
                    extra_inputs_fn=_jmp_extra,
                )

        elif current_id == "agility":
            agl_single, agl_batch = st.tabs(["SINGLE", "BATCH"])

            with agl_single:
                vid = st.file_uploader("Upload Agility Video", ['mp4', 'mov'], key="agl")
                if vid:
                    vc1, vc2 = st.columns([1, 2])
                    vc1.video(vid)
                    
                    prog_bar = st.empty()
                    status_txt = st.empty()
                    
                    def agl_callback(c, t):
                        if t > 0:
                            pct = min(1.0, float(c)/float(t))
                            prog_bar.progress(pct)
                            status_txt.text(f"Tracking Side Steps: {int(pct*100)}%")

                    if st.button("Analyze Agility"):
                        tfile = save_temp_standalone(vid)
                        out_path = os.path.join(str(TEMP_DIR), "out_agl.mp4")
                        
                        res = st.session_state.service.process_agility(tfile.name, out_path, progress_callback=agl_callback)
                        
                        prog_bar.empty()
                        status_txt.empty()

                        m1, m2, m3 = st.columns(3)
                        m1.metric("Frequency", f"{res['hz']} Hz")
                        m2.metric("Total Reps", f"{res['reps']}")
                        m3.metric("Duration", f"{res['duration']:.2f} s")
                        
                        ov1, ov2 = st.columns([1, 2])
                        ov1.video(res['video'])
                        try: os.remove(tfile.name)
                        except: pass

            with agl_batch:
                def _agl_process(svc, inp, outp):
                    return svc.process_agility(inp, outp)

                def _agl_metrics(res):
                    return [res['hz'], res['reps'], f"{res['duration']:.2f}"]

                _batch_physical_ui(
                    "agility", "Hops / Agility",
                    _agl_process,
                    ["Frequency (Hz)", "Reps", "Duration (s)"],
                    _agl_metrics,
                )

        elif current_id == "power":
            brp_single, brp_batch = st.tabs(["SINGLE", "BATCH"])

            with brp_single:
                vid = st.file_uploader("Upload Burpee Video", ['mp4', 'mov'], key="brp")
                if vid:
                    vc1, vc2 = st.columns([1, 2])
                    vc1.video(vid)
                    
                    prog_bar = st.empty()
                    status_txt = st.empty()
                    
                    def brp_callback(c, t):
                        if t > 0:
                            pct = min(1.0, float(c)/float(t))
                            prog_bar.progress(pct)
                            status_txt.text(f"Counting Burpees: {int(pct*100)}%")

                    if st.button("Analyze Power"):
                        tfile = save_temp_standalone(vid)
                        out_path = os.path.join(str(TEMP_DIR), "out_brp.mp4")
                        
                        res = st.session_state.service.process_burpees(tfile.name, out_path, progress_callback=brp_callback)
                        
                        prog_bar.empty()
                        status_txt.empty()

                        m1, m2, m3 = st.columns(3)
                        m1.metric("Frequency", f"{res['hz']} Hz")
                        m2.metric("Total Reps", f"{res['reps']}")
                        m3.metric("Duration", f"{res['duration']:.2f} s")
                        
                        ov1, ov2 = st.columns([1, 2])
                        ov1.video(res['video'])
                        try: os.remove(tfile.name)
                        except: pass

            with brp_batch:
                def _brp_process(svc, inp, outp):
                    return svc.process_burpees(inp, outp)

                def _brp_metrics(res):
                    return [res['hz'], res['reps'], f"{res['duration']:.2f}"]

                _batch_physical_ui(
                    "burpees", "Burpees",
                    _brp_process,
                    ["Frequency (Hz)", "Reps", "Duration (s)"],
                    _brp_metrics,
                )

        elif current_id == "pipeline":
            st.markdown("### Step 1: Scout Registration & Uploads")
            c_h, c1, c2 = st.columns([1, 1, 1])
            with c_h: comb_height = st.number_input("Height (cm)", 140, 250, 175, key="c_height")
            with c1: f_arch = st.file_uploader("Full Body", ['jpg','png'], key="u_arch")
            with c2: f_hk = st.file_uploader("High Knees", ['mp4','mov'], key="u_hk")
            c3, c4, c5 = st.columns(3)
            with c3: f_jmp = st.file_uploader("Vert Jump", ['mp4','mov'], key="u_jmp")
            with c4: f_agl = st.file_uploader("Side Steps", ['mp4','mov'], key="u_agl")
            with c5: f_brp = st.file_uploader("Burpees", ['mp4','mov'], key="u_brp")

            if any([f_arch, f_hk, f_jmp, f_agl, f_brp]):
                st.markdown("#### Input Verification")
                p_cols = st.columns(5)
                files = [f_arch, f_hk, f_jmp, f_agl, f_brp]
                labels = ["Arch", "High Knees", "Jump", "Agility", "Burpees"]
                for idx, (f, label) in enumerate(zip(files, labels)):
                    if f:
                        if label == "Arch":
                            p_cols[idx].image(f, caption=label, use_column_width=True)
                        else:
                            temp_v = save_temp_standalone(f)
                            thumb = st.session_state.service.utils.get_video_thumbnail(temp_v.name)
                            if thumb is not None:
                                p_cols[idx].image(thumb, caption=label, use_column_width=True)
                            else:
                                p_cols[idx].write(f"✓ {label}")

            st.divider()
            all_ready = all([f_arch, f_hk, f_jmp, f_agl, f_brp])
            
            pipeline_prog = st.empty()
            pipeline_status = st.empty()

            def pipeline_callback(current, total, phase="Processing"):
                phase_map = {
                    "Processing Archetype": "1) Archetype",
                    "High Knees": "2) Speed",
                    "Vertical Jump": "3) Jump",
                    "Agility": "4) Agility",
                    "Burpees": "5) Power",
                    "Finalizing": "6) Report"
                }
                display_phase = phase_map.get(phase, phase)
                
                if total > 0:
                    pct = min(1.0, float(current) / float(total))
                    pipeline_prog.progress(pct)
                    pipeline_status.text(f"{display_phase}: {int(pct*100)}% ({current}/{total})")
                else:
                    pipeline_status.text(f"{display_phase}...")

            if st.button("RUN PHYSICAL PIPELINE", type="primary", disabled=not all_ready):
                inputs = {
                    'arch': save_temp_image(f_arch),
                    'hk': save_temp_standalone(f_hk).name,
                    'jump': save_temp_standalone(f_jmp).name,
                    'agil': save_temp_standalone(f_agl).name,
                    'burp': save_temp_standalone(f_brp).name
                }
                
                results = st.session_state.service.process_batch(inputs, comb_height, str(TEMP_DIR), progress_callback=pipeline_callback)
                st.session_state['combine_results'] = results
                pipeline_prog.empty()
                pipeline_status.empty()
                st.rerun()
            
            if 'combine_results' in st.session_state:
                data = st.session_state['combine_results']
                
                try:
                    val_jump_cm = float(safe_get(data, 'jump', 'height_cm', 0) or 0)
                    val_reach = float(safe_get(data, 'jump', 'total_reach', 0) or 0)
                    val_hk = float(safe_get(data, 'hk', 'hz', 0) or 0)
                    val_agil = float(safe_get(data, 'agil', 'hz', 0) or 0)
                    val_burp = float(safe_get(data, 'burp', 'hz', 0) or 0)

                    arch_score = float(data.get('arch_score', 75))
                    
                    if val_reach > 0:
                        s_jump = min(99.0, (val_reach / 270.0) * 99.0)
                    else:
                        s_jump = min(99.0, (val_jump_cm / 85.0) * 99.0)

                    s_hk = min(99.0, (val_hk / 5.0) * 99.0)
                    s_agil = min(99.0, (val_agil / 3.0) * 99.0)
                    s_burp = min(99.0, (val_burp / 0.5) * 99.0)
                    
                    final_score_val = int((s_jump * 0.25) + (s_hk * 0.25) + (s_agil * 0.20) + (s_burp * 0.20) + (arch_score * 0.10))
                    final_score_val = min(99, final_score_val)

                    vis_jump = min(100, int((val_jump_cm / 170.0) * 100)) 
                    vis_hk = min(100, int((val_hk / 10.0) * 100))      
                    vis_agil = min(100, int((val_agil / 6.0) * 100))   
                    vis_burp = min(100, int((val_burp / 1.0) * 100))   

                    d_score = str(final_score_val)
                    d_arch_title = str(safe_get(data, 'arch', 'title', 'Unknown'))
                    d_arch_desc = str(safe_get(data, 'arch', 'desc', 'No description'))
                    if len(d_arch_desc) > 60:
                        d_arch_desc = d_arch_desc[:60] + "..."
                    
                    vis_jump_bar = min(85, int((val_jump_cm / 100.0) * 85))
                    vis_hk_bar = min(85, int((val_hk / 6.0) * 85))
                    vis_agil_bar = min(85, int((val_agil / 4.0) * 85))
                    vis_burp_bar = min(85, int((val_burp / 0.7) * 85))

                    col_spacer, col_main, col_spacer2 = st.columns([1, 6, 1])
                    with col_main:
                        html_report = f"""
<div style="background-color:#111; padding:20px; border-radius:15px; border:2px solid #d4af37; text-align:center; box-shadow: 0 0 15px rgba(212, 175, 55, 0.3); margin-bottom: 20px;">
<h4 style="color:#d4af37; margin:0; letter-spacing: 2px;">PHY SCORE</h4>
<h1 style="color:white; font-size:90px; margin:10px 0; line-height:1; font-family: sans-serif;">{d_score}</h1>
<hr style="border-color:#333; margin: 15px 0;">
<p style="color:#ddd; margin:0; font-size: 24px; font-weight: bold;">{d_arch_title}</p>
<p style="color:#888; font-size: 14px; margin-top:5px;">{d_arch_desc}</p>
<div style="margin-top: 20px; text-align: left; padding: 15px; background-color: #222; border-radius: 8px;">
<div style="margin-bottom: 15px; color: #aaa; font-size: 12px; font-weight: bold;">SCOUTING REPORT</div>
<div style="display: flex; justify-content: space-between; margin-bottom: 5px;">
<span style="color: #ddd;">Jump ({val_jump_cm}cm)</span>
<span style="color: #ddd;">{vis_jump}%</span>
</div>
<div style="background-color: #444; height: 8px; border-radius: 4px; margin-bottom: 12px;">
<div style="background-color: #ff9800; height: 100%; border-radius: 4px; width: {vis_jump_bar}%;"></div>
</div>
<div style="display: flex; justify-content: space-between; margin-bottom: 5px;">
<span style="color: #ddd;">Speed ({val_hk}Hz)</span>
<span style="color: #ddd;">{vis_hk}%</span>
</div>
<div style="background-color: #444; height: 8px; border-radius: 4px; margin-bottom: 12px;">
<div style="background-color: #9c27b0; height: 100%; border-radius: 4px; width: {vis_hk_bar}%;"></div>
</div>
<div style="display: flex; justify-content: space-between; margin-bottom: 5px;">
<span style="color: #ddd;">Agility ({val_agil}Hz)</span>
<span style="color: #ddd;">{vis_agil}%</span>
</div>
<div style="background-color: #444; height: 8px; border-radius: 4px; margin-bottom: 12px;">
<div style="background-color: #4caf50; height: 100%; border-radius: 4px; width: {vis_agil_bar}%;"></div>
</div>
<div style="display: flex; justify-content: space-between; margin-bottom: 5px;">
<span style="color: #ddd;">Power ({val_burp}Hz)</span>
<span style="color: #ddd;">{vis_burp}%</span>
</div>
<div style="background-color: #444; height: 8px; border-radius: 4px;">
<div style="background-color: #e91e63; height: 100%; border-radius: 4px; width: {vis_burp_bar}%;"></div>
</div>
</div>
</div>
"""
                        st.markdown(html_report, unsafe_allow_html=True)
                    
                    
                    st.markdown("### Performance Visualizations")
                    
                    r1_c1, r1_c2 = st.columns(2)
                    with r1_c1:
                        arch_data = data.get('arch', {})
                        skel_stats = f"Height Class: {arch_data.get('h_class','-')}"
                        st.markdown(f"""
                        <div class="result-card">
                            <div class="result-header">
                                Archetype: Skeleton Analysis
                                <div class="result-stats">{skel_stats}</div>
                            </div>
                        """, unsafe_allow_html=True)
                        if arch_data and 'debug_img' in arch_data and isinstance(arch_data['debug_img'], dict):
                            if 'skeleton' in arch_data['debug_img']:
                                resized = resize_image_fixed(arch_data['debug_img']['skeleton'], 400)
                                st.image(resized, channels="BGR", use_column_width=True)
                            else:
                                st.markdown("<p>No skeleton data</p>", unsafe_allow_html=True)
                        else:
                            st.markdown("<p>No Data</p>", unsafe_allow_html=True)
                        st.markdown('</div>', unsafe_allow_html=True)

                    with r1_c2:
                        seg_stats = f"Width Class: {arch_data.get('w_class','-')} | Est. Width: {arch_data.get('width','-')} cm"
                        st.markdown(f"""
                        <div class="result-card">
                            <div class="result-header">
                                Archetype: Physique Segmentation
                                <div class="result-stats">{seg_stats}</div>
                            </div>
                        """, unsafe_allow_html=True)
                        if arch_data and 'debug_img' in arch_data and isinstance(arch_data['debug_img'], dict):
                            if 'mask_cut' in arch_data['debug_img']:
                                resized = resize_image_fixed(arch_data['debug_img']['mask_cut'], 400)
                                st.image(resized, channels="BGR", use_column_width=True)
                            elif 'debug' in arch_data['debug_img']:
                                resized = resize_image_fixed(arch_data['debug_img']['debug'], 400)
                                st.image(resized, channels="BGR", use_column_width=True)
                            else:
                                st.markdown("<p>No segmentation data</p>", unsafe_allow_html=True)
                        else:
                            st.markdown("<p>No Data</p>", unsafe_allow_html=True)
                        st.markdown('</div>', unsafe_allow_html=True)

                    st.write("")
                    
                    r2_c1, r2_c2 = st.columns(2)
                    with r2_c1:
                        hk_stats = "No Data"
                        if data.get('hk') and 'debug' in data['hk']:
                            hk_reps = data['hk'].get('reps', 0)
                            hk_hz = data['hk'].get('hz', 0)
                            hk_dur = data['hk'].get('duration', 0)
                            hk_stats = f"Reps: {hk_reps} | Frequency: {hk_hz} Hz | Duration: {hk_dur:.2f}s"
                        
                        st.markdown(f"""
                        <div class="result-card">
                            <div class="result-header">
                                Speed (High Knees)
                                <div class="result-stats">{hk_stats}</div>
                            </div>
                        """, unsafe_allow_html=True)
                        if data.get('hk') and 'debug' in data['hk']:
                            resized = resize_image_fixed(data['hk']['debug'], 400)
                            st.image(resized, channels="BGR", use_column_width=True)
                        else:
                            st.markdown("<p>No Data</p>", unsafe_allow_html=True)
                        st.markdown('</div>', unsafe_allow_html=True)
                        
                    with r2_c2:
                        ag_stats = "No Data"
                        if data.get('agil') and 'debug' in data['agil']:
                            ag_reps = data['agil'].get('reps', 0)
                            ag_hz = data['agil'].get('hz', 0)
                            ag_dur = data['agil'].get('duration', 0)
                            ag_stats = f"Reps: {ag_reps} | Frequency: {ag_hz} Hz | Duration: {ag_dur:.2f}s"
                        
                        st.markdown(f"""
                        <div class="result-card">
                            <div class="result-header">
                                Agility
                                <div class="result-stats">{ag_stats}</div>
                            </div>
                        """, unsafe_allow_html=True)
                        if data.get('agil') and 'debug' in data['agil']:
                            resized = resize_image_fixed(data['agil']['debug'], 400)
                            st.image(resized, channels="BGR", use_column_width=True)
                        else:
                            st.markdown("<p>No Data</p>", unsafe_allow_html=True)
                        st.markdown('</div>', unsafe_allow_html=True)
                    
                    st.write("")

                    r3_c1, r3_c2 = st.columns(2)
                    with r3_c1:
                        j_stats = "No Data"
                        if data.get('jump') and 'debug' in data['jump']:
                            j_h = data['jump'].get('height_cm', 0)
                            j_r = data['jump'].get('total_reach', 0)
                            j_t = data['jump'].get('flight_time', 0)
                            j_stats = f"Height: {j_h} cm | Reach: {j_r} cm | Time: {j_t:.3f}s"
                        
                        st.markdown(f"""
                        <div class="result-card">
                            <div class="result-header">
                                Vertical Jump
                                <div class="result-stats">{j_stats}</div>
                            </div>
                        """, unsafe_allow_html=True)
                        if data.get('jump') and 'debug' in data['jump']:
                            resized = resize_image_fixed(data['jump']['debug'], 400)
                            st.image(resized, channels="BGR", use_column_width=True)
                        else:
                            st.markdown("<p>No Data</p>", unsafe_allow_html=True)
                        st.markdown('</div>', unsafe_allow_html=True)
                    
                    with r3_c2:
                        b_stats = "No Data"
                        if data.get('burp') and 'debug' in data['burp']:
                            b_reps = data['burp'].get('reps', 0)
                            b_hz = data['burp'].get('hz', 0)
                            b_dur = data['burp'].get('duration', 0)
                            b_stats = f"Reps: {b_reps} | Frequency: {b_hz} Hz | Duration: {b_dur:.2f}s"
                            
                        st.markdown(f"""
                        <div class="result-card">
                            <div class="result-header">
                                Power (Burpees)
                                <div class="result-stats">{b_stats}</div>
                            </div>
                        """, unsafe_allow_html=True)
                        if data.get('burp') and 'debug' in data['burp']:
                            resized = resize_image_fixed(data['burp']['debug'], 400)
                            st.image(resized, channels="BGR", use_column_width=True)
                        else:
                            st.markdown("<p>No Data</p>", unsafe_allow_html=True)
                        st.markdown('</div>', unsafe_allow_html=True)
                
                except Exception as e:
                    st.error(f"Error displaying results. Ensure all inputs are valid. Details: {str(e)}")

if __name__ == "__main__":
    main()