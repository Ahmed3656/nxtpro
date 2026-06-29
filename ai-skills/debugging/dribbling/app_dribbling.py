import sys
import os
import time
import streamlit as st
import tempfile
from pathlib import Path

# =============================================================================
# PATH SETUP (AS IS)
# =============================================================================
current_file_path = Path(__file__).resolve()
project_root = current_file_path.parents[1]
sys.path.append(str(project_root))
ROOT_DIR = Path(__file__).resolve().parents[2]
sys.path.append(str(ROOT_DIR))

from skills.dribbling.slalom import run_slalom
from skills.dribbling.figure8 import run_figure8

# =============================================================================
# DIRECTORIES
# =============================================================================
BASE_DIR = current_file_path.parent
TEMP_DIR = BASE_DIR / "temp"
os.makedirs(TEMP_DIR, exist_ok=True)

# =============================================================================
# STREAMLIT CONFIG
# =============================================================================
st.set_page_config(
    page_title="Dribbling Skill Analysis",
    layout="wide",
    initial_sidebar_state="collapsed"
)

# =============================================================================
# MODEL LOADING
# =============================================================================
from ultralytics import YOLO

@st.cache_resource
def load_yolo_model():
    # Adjust path if necessary for your specific environment
    return YOLO("models/yolo26_ball_v1.pt")

yolo_model = load_yolo_model()

# =============================================================================
# CSS STYLING (UPDATED)
# =============================================================================
def load_css():
    custom_css = """
    <style>
        /* Progress Bar Color */
        .stProgress > div > div > div > div { height: 25px; background-color: #FF5252; }
        .block-container { padding-top: 2rem; }
        video { border-radius: 8px; margin-bottom: 10px; }

        /* Button Styling */
        div[data-testid="stButton"] > button {
            background: linear-gradient(135deg, #FF5252 0%, #D32F2F 100%);
            color: white;
            border: none;
            font-weight: 600;
            border-radius: 8px;
            transition: transform 0.1s;
        }
        div[data-testid="stButton"] > button:hover {
            transform: scale(1.02);
            box-shadow: 0 4px 15px rgba(255, 82, 82, 0.4);
        }

        /* -------------------------------------- */
        /* HERO & ANIMATION STYLES (From Physical App) */
        /* -------------------------------------- */
        @keyframes float {
            0%, 100% { transform: translateY(0px); }
            50% { transform: translateY(-10px); }
        }
        
        .hero-container {
            padding: 20px 0 30px 0;
            border-bottom: 2px solid rgba(255, 82, 82, 0.3);
            margin-bottom: 30px;
            background: linear-gradient(180deg, rgba(0,0,0,0.3) 0%, rgba(0,0,0,0) 100%);
        }

        .hero-title {
            font-size: 3rem;
            font-weight: 900;
            text-align: center;
            color: #FF5252; /* RED THEME */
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
            color: #ff8a80; /* Lighter Red on hover */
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

        /* -------------------------------------- */
        /* INTERACTIVE BOXES (From Physical App) */
        /* -------------------------------------- */
        .nav-container {
            max-width: 1200px;
            margin: 0 auto;
            padding: 1rem;
        }

        .task-box-wrapper {
            display: block;
            margin: 10px;
        }

        .task-box {
            background: linear-gradient(145deg, #1a1c24, #111318);
            border: 1px solid #333;
            border-radius: 16px;
            padding: 2rem;
            text-align: center;
            transition: all 0.3s cubic-bezier(0.25, 0.8, 0.25, 1);
            height: 220px;
            display: flex;
            flex-direction: column;
            justify-content: center;
            align-items: center;
            box-shadow: 0 4px 6px rgba(0,0,0,0.3);
            position: relative;
            overflow: hidden;
        }

        .task-box:hover {
            transform: translateY(-8px) scale(1.02);
            border-color: #FF5252;
            box-shadow: 0 10px 25px rgba(255, 82, 82, 0.2);
        }

        .task-number {
            font-size: 3.5rem;
            font-weight: 900;
            color: #FF5252; /* Red Number */
            opacity: 0.8;
            margin-bottom: 10px;
            transition: transform 0.3s;
        }

        .task-box:hover .task-number {
            transform: scale(1.1);
            color: #fff;
            text-shadow: 0 0 15px #FF5252;
        }

        .task-name {
            font-size: 1.2rem;
            font-weight: 600;
            color: #e0e0e0;
            letter-spacing: 1px;
            text-transform: uppercase;
        }
    </style>
    """
    st.markdown(custom_css, unsafe_allow_html=True)

load_css()

# =============================================================================
# HELPERS
# =============================================================================
def save_temp_standalone(uploaded):
    if uploaded is None:
        return None
    uploaded.seek(0)
    suffix = Path(uploaded.name).suffix
    tfile = tempfile.NamedTemporaryFile(
        delete=False,
        suffix=suffix,
        dir=str(TEMP_DIR)
    )
    tfile.write(uploaded.read())
    tfile.close()
    return tfile

# =============================================================================
# SESSION STATE & NAVIGATION
# =============================================================================
if 'current_page' not in st.session_state:
    st.session_state['current_page'] = "home"

query_params = st.query_params
if "page" in query_params:
    st.session_state['current_page'] = query_params["page"]

MODULES = [
    {"id": "slalom", "name": "Slalom", "number": "A"},
    {"id": "figure8", "name": "Figure 8", "number": "B"}
]

# =============================================================================
# MAIN APP
# =============================================================================
def main():
    current_id = st.session_state['current_page']

    # ======================= HOME (UPDATED) =======================
    if current_id == "home":
        # Animated Hero Title
        st.markdown("""
        <div class='hero-container'>
            <h1 class='hero-title'>DRIBBLING SKILL ANALYSIS</h1>
            <p class='subtitle'>Analyze Ball Control with AI</p>
        </div>
        """, unsafe_allow_html=True)

        # Interactive Navigation Boxes
        st.markdown("<div class='nav-container'>", unsafe_allow_html=True)
        cols = st.columns(3)
        for i, mod in enumerate(MODULES):
            col = cols[i % 3]
            with col:
                st.markdown(f"""
                <a href="?page={mod['id']}" target="_self" class="task-box-wrapper" style="text-decoration:none;">
                    <div class="task-box">
                        <div class="task-number">{mod['number']}</div>
                        <div class="task-name">{mod['name']}</div>
                    </div>
                </a>
                """, unsafe_allow_html=True)
        st.markdown("</div>", unsafe_allow_html=True)

    # ======================= MODULE PAGES =======================
    else:
        # Header with Navigation
        c_back, c_title = st.columns([1, 8])
        with c_back:
            if st.button("Home"):
                st.session_state['current_page'] = "home"
                st.query_params["page"] = "home"
                st.rerun()
        
        # Module Title
        curr_mod = next((m for m in MODULES if m['id'] == current_id), None)
        if curr_mod:
             st.markdown(f"<h2 style='color:#FF5252; margin-bottom: 20px;'>{curr_mod['name']}</h2>", unsafe_allow_html=True)

        # ---------------- SLALOM ----------------
        if current_id == "slalom":
            vid = st.file_uploader(
                "Upload Slalom Video",
                ["mp4", "mov"],
                key="slalom"
            )

            if vid:
                vc1, vc2 = st.columns([1, 2])
                vc1.video(vid)

                prog_bar = st.empty()
                status_txt = st.empty()

                def prog_callback(c, t, msg="Processing"):
                    if t > 0:
                        pct = min(1.0, float(c) / float(t))
                        prog_bar.progress(pct)
                        status_txt.text(f"{msg}: {int(pct * 100)}%")

                if st.button("Start Analysis"):
                    tfile = save_temp_standalone(vid)
                    out_path = os.path.join(
                        str(TEMP_DIR),
                        f"out_slalom_{int(time.time())}.mp4"
                    )

                    try:
                        final_vid, metrics = run_slalom(
                            tfile.name,
                            out_path,
                            model=yolo_model,
                            progress_callback=prog_callback
                        )

                        prog_bar.empty()
                        status_txt.empty()

                        passes, dirs, flow = metrics

                        st.success("Analysis Complete")
                        c1, c2, c3 = st.columns(3)
                        c1.metric("Zigzag Passes", passes)
                        c2.metric("Direction Changes", dirs)
                        c3.metric("Cones Per Second", f"{flow:.2f}")
                        st.video(final_vid)

                        with open(final_vid, "rb") as f:
                            st.download_button(
                                label="Download Analyzed Video",
                                data=f,
                                file_name="slalom_analysis.mp4",
                                mime="video/mp4"
                            )

                    except Exception as e:
                        st.error(f"Error during analysis: {e}")

        # ---------------- FIGURE 8 ----------------
        elif current_id == "figure8":
            vid = st.file_uploader(
                "Upload Figure 8 Video",
                ["mp4", "mov"],
                key="fig8"
            )

            if vid:
                vc1, vc2 = st.columns([1, 2])
                vc1.video(vid)

                prog_bar = st.empty()
                status_txt = st.empty()

                def prog_callback(c, t, msg="Processing"):
                    if t > 0:
                        pct = min(1.0, float(c) / float(t))
                        prog_bar.progress(pct)
                        status_txt.text(f"{msg}: {int(pct * 100)}%")

                if st.button("Start Analysis"):

                    tfile = save_temp_standalone(vid)

                    out_path = os.path.join(
                        str(TEMP_DIR),
                        f"out_fig8_{int(time.time())}.mp4"
                    )

                    try:
                        final_vid, metrics = run_figure8(
                            tfile.name,
                            out_path,
                            progress_callback=prog_callback
                        )

                        prog_bar.empty()
                        status_txt.empty()

                        f8, crosses, cps = metrics

                        st.success("Analysis Complete")

                        c1, c2, c3 = st.columns(3)
                        c1.metric("Figure 8 Count", f8)
                        c2.metric("Crossings", crosses)
                        c3.metric("Cycles Per Second", f"{cps:.2f}")

                        st.video(final_vid)

                        with open(final_vid, "rb") as f:
                            st.download_button(
                                label="Download Analyzed Video",
                                data=f,
                                file_name="figure8_analysis.mp4",
                                mime="video/mp4"
                            )

                    except Exception as e:
                        st.error(f"Error during analysis: {e}")

# =============================================================================
# ENTRY POINT
# =============================================================================
if __name__ == "__main__":
    main()
