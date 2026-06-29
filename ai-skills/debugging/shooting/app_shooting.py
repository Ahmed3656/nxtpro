import os
import sys
import tempfile
from pathlib import Path

import streamlit as st

current_file_path = Path(__file__).resolve()
project_root = current_file_path.parents[2]
sys.path.append(str(project_root))

from skills.shooting.analyzer import ShootingConfig
from skills.shooting.service import ShootingService

BASE_DIR = current_file_path.parent
TEMP_DIR = BASE_DIR / "temp"
VIDEOS_DIR = BASE_DIR / "videos"
TEMP_DIR.mkdir(parents=True, exist_ok=True)
VIDEOS_DIR.mkdir(parents=True, exist_ok=True)

st.set_page_config(page_title="Shooting AI Analysis", layout="wide", initial_sidebar_state="collapsed")


def load_css():
    css_path = BASE_DIR / "assets" / "style.css"

    custom_css = """
    <style>
        @keyframes float {
            0%, 100% { transform: translateY(0px); }
            50% { transform: translateY(-8px); }
        }

        .hero-container {
            padding: 20px 0 30px 0;
            border-bottom: 2px solid rgba(239, 68, 68, 0.25);
            margin-bottom: 28px;
            background: linear-gradient(180deg, rgba(0,0,0,0.25) 0%, rgba(0,0,0,0) 100%);
        }

        .hero-title {
            font-size: 3rem;
            font-weight: 900;
            text-align: center;
            color: #ef4444;
            animation: float 3s ease-in-out infinite;
            margin: 30px 0 18px 0;
            letter-spacing: 2px;
            font-family: 'Arial Black', sans-serif;
        }

        .subtitle {
            text-align: center;
            color: #aab3c5;
            font-size: 1.1rem;
            margin-bottom: 25px;
            letter-spacing: 1px;
        }

        .card {
            background: linear-gradient(145deg, #171b24, #11141b);
            border: 1px solid #2f3644;
            border-radius: 14px;
            padding: 1rem;
            height: 110px;
            display: flex;
            flex-direction: column;
            justify-content: center;
            align-items: center;
        }

        .card-name {
            color: #e5e7eb;
            font-size: 0.95rem;
            letter-spacing: 1px;
            text-transform: uppercase;
        }

        .card-value {
            color: #fca5a5;
            font-size: 1.6rem;
            font-weight: 800;
        }
    </style>
    """
    st.markdown(custom_css, unsafe_allow_html=True)

    if css_path.exists():
        with open(css_path, encoding="utf-8") as f:
            st.markdown(f"<style>{f.read()}</style>", unsafe_allow_html=True)


def save_temp_file(uploaded_file):
    if uploaded_file is None:
        return None

    uploaded_file.seek(0)
    suffix = Path(uploaded_file.name).suffix or ".mp4"
    tfile = tempfile.NamedTemporaryFile(delete=False, suffix=suffix, dir=str(TEMP_DIR))
    tfile.write(uploaded_file.read())
    tfile.close()
    return tfile


def create_service(model_path: str, config: ShootingConfig):
    return ShootingService(model_path=model_path, config=config)


def main():
    load_css()

    st.markdown(
        """
        <div class='hero-container'>
            <h1 class='hero-title'>SHOOTING INTELLIGENCE</h1>
            <p class='subtitle'>Goal Impact Tracking, Target Mapping, and Shot Quality Scoring</p>
        </div>
        """,
        unsafe_allow_html=True,
    )

    c_left, c_right = st.columns([1, 1])

    with c_left:
        st.markdown("### Upload")
        uploaded_video = st.file_uploader("Select MP4/MOV", type=["mp4", "mov", "avi"])

    with c_right:
        st.markdown("### Detector Settings")
        model_path = st.text_input("Model Path", value="models/football_yolo_tuned.pt")

        setting_cols = st.columns(2)
        with setting_cols[0]:
            ball_class_id = st.number_input("Ball Class ID", min_value=0, max_value=50, value=0, step=1)
            conf_threshold = st.slider("Confidence", min_value=0.05, max_value=0.6, value=0.12, step=0.01)
            shot_speed_threshold = st.slider("Shot Speed Threshold (px/s)", min_value=80, max_value=800, value=240, step=10)
            min_ball_conf = st.slider("Min Ball Conf", min_value=0.05, max_value=0.6, value=0.16, step=0.01)
            max_step_ratio = st.slider("Max Step Ratio", min_value=0.05, max_value=0.35, value=0.18, step=0.01)

        with setting_cols[1]:
            goal_class_id = st.number_input("Goal Class ID", min_value=0, max_value=50, value=2, step=1)
            iou_threshold = st.slider("IoU", min_value=0.2, max_value=0.8, value=0.45, step=0.01)
            max_missed = st.slider("Max Missed Frames", min_value=2, max_value=40, value=12, step=1)
            flow_max_step_ratio = st.slider("Flow Max Step Ratio", min_value=0.05, max_value=0.30, value=0.14, step=0.01)
            max_reasonable_speed = st.slider("Max Reasonable Speed (px/s)", min_value=600, max_value=5000, value=2600, step=50)
            trajectory_min_points = st.slider("Min Trajectory Points", min_value=3, max_value=15, value=5, step=1)

    if uploaded_video and st.button("RUN SHOOTING ANALYSIS", type="primary"):
        temp_file = save_temp_file(uploaded_video)
        output_path = VIDEOS_DIR / "shooting_result.mp4"

        config = ShootingConfig(
            ball_class_id=int(ball_class_id),
            goal_class_id=int(goal_class_id),
            conf_threshold=float(conf_threshold),
            iou_threshold=float(iou_threshold),
            max_missed_frames=int(max_missed),
            shot_speed_threshold_px_s=float(shot_speed_threshold),
            min_ball_conf=float(min_ball_conf),
            max_step_ratio=float(max_step_ratio),
            flow_max_step_ratio=float(flow_max_step_ratio),
            max_reasonable_speed_px_s=float(max_reasonable_speed),
            trajectory_min_points=int(trajectory_min_points),
        )

        service = create_service(model_path, config)

        progress = st.progress(0.0)
        status = st.empty()

        try:
            def _on_progress(frac, msg):
                progress.progress(min(max(frac, 0.0), 1.0))
                status.text(msg)

            result = service.process_content(temp_file.name, str(output_path), progress_callback=_on_progress)

            progress.progress(1.0)
            status.text("Analysis complete")

            m1, m2, m3, m4 = st.columns(4)
            m1.metric("Shot Detected", "Yes" if result.get("shot_detected") else "No")
            m2.metric("Outcome", result.get("outcome", "unknown"))
            m3.metric("Target Zone", result.get("target_zone", "unknown"))
            m4.metric("Quality Score", str(result.get("quality_score", 0)))

            m5, m6, m7 = st.columns(3)
            m5.metric("Peak Ball Speed", f"{result.get('peak_ball_speed_px_s', 0.0):.1f} px/s")
            m6.metric("Tracking Confidence", f"{float(result.get('tracking_confidence', 0.0)) * 100:.1f}%")
            m7.metric("Goal Seen Ratio", f"{float(result.get('goal_detected_ratio', 0.0)) * 100:.1f}%")

            m8, m9, m10 = st.columns(3)
            m8.metric("Avg Ball Speed", f"{result.get('avg_ball_speed_px_s', 0.0):.1f} px/s")
            m9.metric("Trajectory Quality", str(result.get("trajectory_quality", "unknown")))
            m10.metric("Impact Point", str(result.get("impact_point", "n/a")))

            diagnostics = result.get("diagnostics", {})
            if diagnostics:
                d1, d2, d3, d4 = st.columns(4)
                d1.metric("Jump Rejections", int(diagnostics.get("jump_rejections", 0)))
                d2.metric("Flow Frames", int(diagnostics.get("flow_frames", 0)))
                d3.metric("Predicted Frames", int(diagnostics.get("predicted_frames", 0)))
                d4.metric("Valid Speed Samples", int(diagnostics.get("valid_speed_samples", 0)))

                if int(diagnostics.get("jump_rejections", 0)) > 8:
                    st.warning(
                        "High jump-rejection count detected. Tune class IDs, improve camera stability, or increase FPS to reduce ID switching."
                    )

            st.markdown("### Output Video")
            st.video(str(output_path))

            with st.expander("Raw Result"):
                st.json({
                    "shot_start_frame": result.get("shot_start_frame"),
                    "shot_end_frame": result.get("shot_end_frame"),
                    "goal_box": result.get("goal_box"),
                    "impact_point": result.get("impact_point"),
                    "trajectory_quality": result.get("trajectory_quality"),
                    "diagnostics": result.get("diagnostics", {}),
                    "tracked_points": len(result.get("trajectory", [])),
                    "fps": result.get("fps"),
                    "total_frames": result.get("total_frames"),
                })

        except Exception as exc:
            st.error(f"Shooting analysis failed: {exc}")
        finally:
            try:
                os.remove(temp_file.name)
            except Exception:
                pass


if __name__ == "__main__":
    main()
