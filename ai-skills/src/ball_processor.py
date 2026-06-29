import numpy as np
import cv2
import math
import torch
from collections import deque

from src.utils import DEVICE


def get_distance(box1, box2):
    """Euclidean distance between two box centers."""
    c1 = np.array([box1[0] + box1[2]/2, box1[1] + box1[3]/2])
    c2 = np.array([box2[0] + box2[2]/2, box2[1] + box2[3]/2])
    return np.linalg.norm(c1 - c2)


# ═════════════════════════════════════════════════════════════════════════════
#  One-Euro Filter  (Adaptive Low-Pass for Ball Smoothing)
# ═════════════════════════════════════════════════════════════════════════════

class OneEuroFilter:
    """
    Attempt to reduce jitter while maintaining low latency.

    When the ball moves slowly (e.g. carpet noise), the filter smooths
    heavily.  When a fast launch occurs, it follows the true trajectory
    almost without delay.

    Reference: Casiez et al. "1€ Filter: A Simple Speed-based Low-pass
    Filter for Noisy Input in Interactive Systems", CHI 2012.

    Parameters
    ----------
    freq        : float – sampling frequency (fps)
    min_cutoff  : float – minimum cutoff frequency (lower = more smoothing)
    beta        : float – speed coefficient (higher = less lag during fast motion)
    d_cutoff    : float – cutoff for the derivative filter
    """

    def __init__(self, freq=30.0, min_cutoff=1.0, beta=0.007, d_cutoff=1.0):
        self.freq       = freq
        self.min_cutoff = min_cutoff
        self.beta       = beta
        self.d_cutoff   = d_cutoff

        self._x_prev  = None
        self._dx_prev = 0.0

    @staticmethod
    def _smoothing_factor(te, cutoff):
        r = 2 * math.pi * cutoff * te
        return r / (r + 1)

    @staticmethod
    def _exponential_smoothing(a, x, x_prev):
        return a * x + (1 - a) * x_prev

    def __call__(self, x):
        if self._x_prev is None:
            self._x_prev = x
            self._dx_prev = 0.0
            return x

        te = 1.0 / self.freq

        # --- filter the derivative ---
        a_d   = self._smoothing_factor(te, self.d_cutoff)
        dx    = (x - self._x_prev) / te
        dx_hat = self._exponential_smoothing(a_d, dx, self._dx_prev)

        # --- adaptive cutoff ---
        cutoff = self.min_cutoff + self.beta * abs(dx_hat)

        # --- filter the signal ---
        a      = self._smoothing_factor(te, cutoff)
        x_hat  = self._exponential_smoothing(a, x, self._x_prev)

        self._x_prev  = x_hat
        self._dx_prev = dx_hat
        return x_hat

    def reset(self):
        self._x_prev  = None
        self._dx_prev = 0.0


# ═════════════════════════════════════════════════════════════════════════════
#  Dynamic Interaction Zone  (Skeleton-Anchored)
# ═════════════════════════════════════════════════════════════════════════════

def compute_interaction_zone(pose_landmarks, h, w, margin_ratio=0.25):
    """
    Compute a bounding box around the player's lower limbs (hips → feet)
    expanded by *margin_ratio*.  All ball candidates outside this zone are
    discarded, preventing the tracker from latching onto background objects.

    Parameters
    ----------
    pose_landmarks : MediaPipe NormalizedLandmarkList
    h, w           : int – frame dimensions
    margin_ratio   : float – expand the zone by this fraction of its size

    Returns
    -------
    (x1, y1, x2, y2) in pixel coordinates, or None if pose unavailable.
    """
    if pose_landmarks is None:
        return None

    # Hips (23, 24), knees (25, 26), ankles (27, 28), feet (29, 30, 31, 32)
    IDS = [23, 24, 25, 26, 27, 28, 29, 30, 31, 32]
    xs, ys = [], []
    for idx in IDS:
        lm = pose_landmarks.landmark[idx]
        if lm.visibility > 0.3:
            xs.append(lm.x * w)
            ys.append(lm.y * h)

    if len(xs) < 3:
        return None

    x1, x2 = min(xs), max(xs)
    y1, y2 = min(ys), max(ys)

    # Expand zone
    mx = (x2 - x1) * margin_ratio
    my = (y2 - y1) * margin_ratio
    x1 = max(0, x1 - mx)
    y1 = max(0, y1 - my)
    x2 = min(w, x2 + mx)
    y2 = min(h, y2 + my)

    return (x1, y1, x2, y2)


def _in_zone(box, zone):
    """Check if centre of *box* (x, y, w, h) falls inside *zone*."""
    if zone is None:
        return True
    cx = box[0] + box[2] / 2
    cy = box[1] + box[3] / 2
    return zone[0] <= cx <= zone[2] and zone[1] <= cy <= zone[3]


# ═════════════════════════════════════════════════════════════════════════════
#  Dynamic ROI Ball Detection  (Tier-3 verification)
# ═════════════════════════════════════════════════════════════════════════════

def detect_ball_in_roi(frame, model, center_xy, roi_size=120, conf=0.05):
    """
    Run YOLO on a small crop around *center_xy* with a very low confidence
    threshold to detect barely-visible / motion-blurred balls.

    This is used by the Impulse-Based Juggle Counter as a "Tier 3" ball
    verification: when a kinematic impulse is detected on a joint but the
    main tracker lost the ball, we do a targeted low-confidence scan in the
    neighbourhood of the impacting joint.

    Parameters
    ----------
    frame      : np.ndarray – full BGR frame
    model      : YOLO model instance
    center_xy  : tuple (cx, cy) – centre of search region (frame coords)
    roi_size   : int – side length of the square crop (pixels)
    conf       : float – YOLO confidence threshold for the ROI scan

    Returns
    -------
    (x, y, w, h) in **frame** coordinates, or None if nothing found.
    """
    fh, fw = frame.shape[:2]
    cx, cy = int(center_xy[0]), int(center_xy[1])
    half = roi_size // 2

    x1 = max(0, cx - half)
    y1 = max(0, cy - half)
    x2 = min(fw, cx + half)
    y2 = min(fh, cy + half)

    crop = frame[y1:y2, x1:x2]
    if crop.size == 0:
        return None

    results = model.predict(crop, conf=conf, verbose=False, device=DEVICE)

    if not results[0].boxes:
        return None

    # Reject detections larger than 25 % of the ROI (likely a limb, not ball)
    max_area = roi_size * roi_size * 0.25
    best = None
    min_area = float('inf')

    for box in results[0].boxes:
        xywh = box.xywh.cpu().numpy()[0]
        area = xywh[2] * xywh[3]
        if area > max_area:
            continue
        if area < min_area:
            min_area = area
            # Map crop coordinates back to full-frame coordinates
            bx = int(xywh[0] - xywh[2] / 2) + x1
            by = int(xywh[1] - xywh[3] / 2) + y1
            best = (bx, by, float(xywh[2]), float(xywh[3]))

    return best


# ── Helper utilities ────────────────────────────────────────────────────────

def _box_center(box):
    """Return (cx, cy) for a box tuple (x, y, w, h)."""
    return np.array([box[0] + box[2] / 2, box[1] + box[3] / 2])


def _box_area(box):
    return box[2] * box[3]


def _find_best_candidate(candidates, width, height,
                          near_pos=None, max_area_ratio=0.04,
                          interaction_zone=None,
                          ball_size_range=None):
    """
    Pick the best ball candidate from a list of (x,y,w,h, conf) tuples.

    Strategy
    --------
    1. Reject oversized detections (> max_area_ratio of frame).
    2. If *ball_size_range* is given, prefer candidates whose area falls
       within the expected size window (learned from recent detections).
    3. Inside the *interaction_zone* gets a score bonus.
    4. If *near_pos* is supplied, return the closest valid candidate
       within 30% of the larger frame dimension.
    5. Otherwise fall back to the smallest detection in the lower 80%
       of the frame.
    """
    max_area = width * height * max_area_ratio
    valid = [b for b in candidates if _box_area(b) <= max_area]
    if not valid:
        return None

    # --- Size plausibility filter (if appearance model available) ---
    if ball_size_range is not None:
        lo, hi = ball_size_range
        sized = [b for b in valid if lo <= _box_area(b) <= hi]
        if sized:
            valid = sized

    # --- Prefer candidates inside the interaction zone ---
    if interaction_zone is not None:
        zoned = [b for b in valid if _in_zone(b, interaction_zone)]
        if zoned:
            valid = zoned

    # --- Proximity search (re-acquisition near last known position) ---
    if near_pos is not None:
        near_pos = np.array(near_pos)
        best = min(valid, key=lambda b: np.linalg.norm(_box_center(b) - near_pos))
        if np.linalg.norm(_box_center(best) - near_pos) < max(width, height) * 0.30:
            return best

    # --- General selection (init / cold start) ---
    lower = [b for b in valid if (b[1] + b[3] / 2) > height * 0.2]
    pool = lower if lower else valid
    return min(pool, key=lambda b: _box_area(b))


# ── Main tracker ────────────────────────────────────────────────────────────

def _gravity_predict(cx, cy, vx, vy, g_px, dt_frames):
    """
    Physics-based ballistic prediction (constant horizontal velocity,
    gravity-accelerated vertical).

        x(t) = cx + vx*t
        y(t) = cy + vy*t + 0.5*g*t^2

    More accurate than constant-velocity coast for a ball in the air.
    """
    px = cx + vx * dt_frames
    py = cy + vy * dt_frames + 0.5 * g_px * dt_frames ** 2
    return px, py


def _build_ball_size_range(area_history, margin=2.5):
    """
    Build a plausible size window from a running history of observed
    ball areas.  Rejects candidates wildly different from what we've
    been tracking.
    """
    if len(area_history) < 4:
        return None
    arr = np.array(list(area_history))
    med = np.median(arr)
    lo = med / margin
    hi = med * margin
    return (lo, hi)


def _multi_conf_detect(frame, model, confs=(0.15, 0.05)):
    """
    Run YOLO at multiple confidence levels and merge results,
    tagging each detection with its confidence.

    Returns list of (x, y, w, h, conf).
    """
    all_dets = []
    seen_centers = set()

    for c in confs:
        results = model.predict(frame, conf=c, verbose=False, device=DEVICE)
        if not results[0].boxes:
            continue
        for box in results[0].boxes:
            xywh = box.xywh.cpu().numpy()[0]
            conf_val = float(box.conf.cpu().numpy()[0])
            x = int(xywh[0] - xywh[2] / 2)
            y = int(xywh[1] - xywh[3] / 2)
            # De-duplicate: skip if center is within 10px of existing
            center_key = (round(x / 10) * 10, round(y / 10) * 10)
            if center_key in seen_centers:
                continue
            seen_centers.add(center_key)
            all_dets.append((x, y, float(xywh[2]), float(xywh[3]), conf_val))

    return all_dets


def precompute_ball_tracks(video_path, model, progress_callback=None,
                           pose_per_frame=None, pose_extractor=None):
    """
    V5: Robust skeleton-anchored ball tracker with multi-confidence
    detection, gravity-aware prediction, and appearance-guided
    re-acquisition.

    Key improvements over V4
    ------------------------
    * **Multi-confidence detection**: Each frame is scanned at conf=0.15
      first, then at conf=0.05 to catch blurry / motion-blurred balls.
      Low-conf detections are tagged and de-duplicated.
    * **Gravity-aware coast**: During occlusion, the ball position is
      predicted using constant-acceleration kinematics (gravity),
      which is far more accurate than constant-velocity for airborne
      balls.
    * **Extended coast duration**: Up to ~1.5s (45 frames @30fps)
      of physics-predicted coasting before giving up.
    * **Appearance model**: Rolling median of ball area is maintained.
      Candidates with wildly different sizes are deprioritised during
      re-acquisition.
    * **Rescue detection**: When the ball is lost for >8 frames, a
      low-confidence (0.03) YOLO inference is run on a crop around
      the predicted position to try to recover it.
    * **Wider search + interaction zone priority**: Candidates inside
      the player's skeleton zone receive a 0.4× cost multiplier.
      Search radius widened to 22% of frame height.

    Returns (track_data, fps, width, height, pose_per_frame).
    """
    cap = cv2.VideoCapture(video_path)
    if not cap.isOpened():
        return {}, 0, 0, 0

    width  = int(cap.get(cv2.CAP_PROP_FRAME_WIDTH))
    height = int(cap.get(cv2.CAP_PROP_FRAME_HEIGHT))
    fps    = int(cap.get(cv2.CAP_PROP_FPS)) or 30
    total_frames = int(cap.get(cv2.CAP_PROP_FRAME_COUNT))

    if pose_per_frame is None:
        pose_per_frame = {}

    # Gravity in px/frame² (assuming scene height ≈ 2.5 m)
    g_px = 9.8 * (height / 2.5) / (fps ** 2)

    # ─── Pass 1: Collect raw detections at multiple conf levels ─────
    raw_detections = {}          # frame_idx -> list of (x,y,w,h, conf)
    raw_frames_cache = {}        # frame_idx -> BGR frame  (only cached
                                 #   when rescue might need it later)
    frame_idx = 0
    while cap.isOpened():
        ret, frame = cap.read()
        if not ret:
            break

        # Inline pose extraction
        if pose_extractor is not None and frame_idx not in pose_per_frame:
            pose_obj = pose_extractor(frame)
            if pose_obj is not None:
                pose_per_frame[frame_idx] = pose_obj

        dets = _multi_conf_detect(frame, model, confs=(0.15, 0.05))
        if dets:
            raw_detections[frame_idx] = dets

        # Cache every Nth frame for potential rescue passes
        # (don't cache all to limit memory on long videos)
        if frame_idx % 3 == 0:
            raw_frames_cache[frame_idx] = frame

        frame_idx += 1
        if progress_callback and frame_idx % 10 == 0:
            progress_callback(frame_idx, total_frames, "Scanning...")

    cap.release()

    if DEVICE == "cuda":
        torch.cuda.empty_cache()

    # ─── Pass 2: Build Trajectory (Gravity-Aware State Machine) ─────
    final_track        = {}
    current_box        = None
    prev_box           = None
    last_velocity      = np.array([0.0, 0.0])
    last_known_pos     = None
    pos_history        = []       # y positions for static-object filter
    missed_frames      = 0
    max_missed_allowed = max(45, int(fps * 1.5))  # ~1.5s of coasting
    reacquire_cooldown = 0

    # One-Euro Filters for output smoothing
    filt_x = OneEuroFilter(freq=float(fps), min_cutoff=1.5, beta=0.01)
    filt_y = OneEuroFilter(freq=float(fps), min_cutoff=1.5, beta=0.01)

    # ID-lock: after a high-velocity frame, tighten search for N frames
    id_lock_frames     = 0
    ID_LOCK_DURATION   = 5
    TIGHT_SEARCH_RATIO = 0.14

    # Appearance model: rolling ball area history
    area_history = deque(maxlen=30)

    # Rescue state
    RESCUE_START_FRAMES = max(8, int(fps * 0.25))  # begin rescue after ~0.25s lost

    for f in range(total_frames):

        # -- tick cooldowns --
        if reacquire_cooldown > 0:
            reacquire_cooldown -= 1
        if id_lock_frames > 0:
            id_lock_frames -= 1

        # -- interaction zone from skeleton --
        pose_lm = pose_per_frame.get(f)
        zone = compute_interaction_zone(pose_lm, height, width,
                                        margin_ratio=0.35)

        # -- soft static-object filter --
        if current_box is not None and len(pos_history) > 25:
            y_var = np.std(pos_history[-25:])
            if y_var < 2.5:
                last_known_pos = _box_center(current_box).tolist()
                current_box    = None
                prev_box       = None
                last_velocity  = np.array([0.0, 0.0])
                missed_frames  = 0
                pos_history    = []
                reacquire_cooldown = 2
                filt_x.reset()
                filt_y.reset()

        # -- no detections this frame -> coast or rescue --
        if f not in raw_detections:
            if current_box is not None:
                missed_frames += 1
                if missed_frames <= max_missed_allowed:
                    cx, cy = _box_center(current_box)
                    # Gravity-aware prediction
                    pred_cx, pred_cy = _gravity_predict(
                        cx, cy,
                        last_velocity[0], last_velocity[1],
                        g_px, missed_frames)
                    pred_cx = float(np.clip(pred_cx, 0, width))
                    pred_cy = float(np.clip(pred_cy, 0, height))
                    sm_cx = filt_x(pred_cx)
                    sm_cy = filt_y(pred_cy)
                    pred_box = (
                        sm_cx - current_box[2] / 2,
                        sm_cy - current_box[3] / 2,
                        current_box[2],
                        current_box[3],
                    )
                    final_track[f] = pred_box

                    # -- Rescue detection (low-conf ROI scan) --
                    if (missed_frames >= RESCUE_START_FRAMES
                            and f in raw_frames_cache):
                        rescue = detect_ball_in_roi(
                            raw_frames_cache[f], model,
                            (pred_cx, pred_cy),
                            roi_size=max(160, int(height * 0.15)),
                            conf=0.03)
                        if rescue is not None:
                            # Recovered!  Re-lock onto rescued detection
                            prev_box    = current_box
                            current_box = rescue
                            missed_frames = 0
                            raw_c = _box_center(current_box)
                            sm_x = filt_x(raw_c[0])
                            sm_y = filt_y(raw_c[1])
                            final_track[f] = (
                                sm_x - current_box[2] / 2,
                                sm_y - current_box[3] / 2,
                                current_box[2],
                                current_box[3],
                            )
                            area_history.append(_box_area(current_box))
                else:
                    last_known_pos = _box_center(current_box).tolist()
                    current_box    = None
                    prev_box       = None
                    last_velocity  = np.array([0.0, 0.0])
                    pos_history    = []
                    filt_x.reset()
                    filt_y.reset()
            continue

        candidates = raw_detections[f]

        # ============== RE-ACQUISITION / INITIALIZATION ==============
        if current_box is None:
            if reacquire_cooldown > 0:
                continue

            ball_size = _build_ball_size_range(area_history)
            found = _find_best_candidate(
                candidates, width, height,
                near_pos=last_known_pos,
                interaction_zone=zone,
                ball_size_range=ball_size,
            )
            if found is not None:
                current_box    = found[:4] if len(found) > 4 else found
                prev_box       = None
                last_velocity  = np.array([0.0, 0.0])
                missed_frames  = 0
                pos_history    = [current_box[1]]
                fc = _box_center(current_box)
                filt_x.reset(); filt_y.reset()
                filt_x(fc[0]); filt_y(fc[1])
                final_track[f] = current_box
                area_history.append(_box_area(current_box))
            continue

        # ============== PREDICTION ==============
        pred_center = _box_center(current_box)
        if prev_box is not None:
            last_velocity = pred_center - _box_center(prev_box)
            # Gravity-assisted predicted center (1-frame prediction)
            pred_center = pred_center + last_velocity
            pred_center[1] += 0.5 * g_px  # gravity nudge

        # ============== VELOCITY-AWARE MATCHING ==============
        best_match = None
        min_score  = float('inf')
        cur_area   = _box_area(current_box)

        # Tighten search when ID-locked
        search_ratio = TIGHT_SEARCH_RATIO if id_lock_frames > 0 else 0.22
        search_radius = height * search_ratio

        # Appearance filter: expected ball size range
        ball_size = _build_ball_size_range(area_history, margin=3.0)

        for b in candidates:
            b_box = b[:4] if len(b) > 4 else b
            b_conf = b[4] if len(b) > 4 else 0.5
            b_area = _box_area(b_box)

            size_ratio = b_area / (cur_area + 1e-6)
            if size_ratio > 4.0 or size_ratio < 0.15:
                continue

            # Appearance check: skip if size is wildly off expected
            if ball_size is not None:
                if b_area < ball_size[0] * 0.5 or b_area > ball_size[1] * 2.0:
                    continue

            b_center = _box_center(b_box)

            # Spatial cost (weighted: horizontal penalised)
            dx = abs(b_center[0] - pred_center[0])
            dy = abs(b_center[1] - pred_center[1])
            spatial_cost = dx * 1.3 + dy

            if spatial_cost >= search_radius:
                continue

            # Velocity-consistency cost
            implied_vel = b_center - _box_center(current_box)
            vel_diff = np.linalg.norm(implied_vel - last_velocity)

            # Confidence bonus: high-conf candidates get lower cost
            conf_bonus = 1.0 - 0.3 * min(b_conf / 0.5, 1.0)

            # Blend: 45% spatial + 45% velocity + 10% confidence
            combined = (0.45 * spatial_cost + 0.45 * vel_diff) * conf_bonus

            # Zone bonus: inside interaction zone → 0.4x cost
            if zone is not None and _in_zone(b_box, zone):
                combined *= 0.4

            if combined < min_score:
                min_score  = combined
                best_match = b_box

        if best_match:
            prev_box    = current_box
            current_box = best_match
            missed_frames = 0

            # One-Euro smooth the output
            raw_c = _box_center(current_box)
            sm_x  = filt_x(raw_c[0])
            sm_y  = filt_y(raw_c[1])
            smooth_box = (
                sm_x - current_box[2] / 2,
                sm_y - current_box[3] / 2,
                current_box[2],
                current_box[3],
            )
            final_track[f] = smooth_box

            pos_history.append(current_box[1])
            if len(pos_history) > 50:
                pos_history.pop(0)

            # Update appearance model
            area_history.append(_box_area(current_box))

            # ID-lock when high vertical velocity detected
            cur_vel = _box_center(current_box) - _box_center(prev_box)
            if abs(cur_vel[1]) > height * 0.02:
                id_lock_frames = ID_LOCK_DURATION
        else:
            missed_frames += 1
            if missed_frames <= max_missed_allowed:
                cx, cy = _box_center(current_box)
                pred_cx, pred_cy = _gravity_predict(
                    cx, cy,
                    last_velocity[0], last_velocity[1],
                    g_px, missed_frames)
                pred_cx = float(np.clip(pred_cx, 0, width))
                pred_cy = float(np.clip(pred_cy, 0, height))
                sm_cx = filt_x(pred_cx)
                sm_cy = filt_y(pred_cy)
                pred_box = (
                    sm_cx - current_box[2] / 2,
                    sm_cy - current_box[3] / 2,
                    current_box[2],
                    current_box[3],
                )
                final_track[f] = pred_box

                # Rescue detection when matching fails too
                if (missed_frames >= RESCUE_START_FRAMES
                        and f in raw_frames_cache):
                    rescue = detect_ball_in_roi(
                        raw_frames_cache[f], model,
                        (pred_cx, pred_cy),
                        roi_size=max(160, int(height * 0.15)),
                        conf=0.03)
                    if rescue is not None:
                        prev_box    = current_box
                        current_box = rescue
                        missed_frames = 0
                        raw_c = _box_center(current_box)
                        sm_x = filt_x(raw_c[0])
                        sm_y = filt_y(raw_c[1])
                        final_track[f] = (
                            sm_x - current_box[2] / 2,
                            sm_y - current_box[3] / 2,
                            current_box[2],
                            current_box[3],
                        )
                        area_history.append(_box_area(current_box))
            else:
                last_known_pos = _box_center(current_box).tolist()
                current_box    = None
                prev_box       = None
                last_velocity  = np.array([0.0, 0.0])
                pos_history    = []
                filt_x.reset()
                filt_y.reset()

    # Free cached frames
    raw_frames_cache.clear()

    return final_track, fps, width, height, pose_per_frame