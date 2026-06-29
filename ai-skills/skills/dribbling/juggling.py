"""
Impulse-Based Juggle Counter
=============================

Mental Model: "The Kinematic Impulse Trigger"
----------------------------------------------
Traditional ball-centric tracking fails when YOLO loses the ball due to
motion blur, poor lighting, or background clutter.  Since MediaPipe pose
estimation is ~100 % stable, we **invert the dependency**:

    Old:  Find ball  →  check if near foot  →  count
    New:  Detect foot-strike impulse  →  verify ball exists  →  count

A "juggle" is a collision event that produces a **Kinematic Impulse**:

    1. The foot / knee moves toward the ball (upward kick motion)
    2. Contact → sharp velocity reversal in the joint
    3. Ball is launched upward

Physics
-------
Velocity and acceleration of tracked joints:

    v(t)  =  y_smooth(t)  -  y_smooth(t-1)       [px / frame]
    a(t)  =  v(t)  -  v(t-1)                      [px / frame²]

Impact frame:  velocity SIGN CHANGES  *and*  |a| > threshold.

When the ball is lost, a Ghost Ball model predicts position via
constant-acceleration kinematics:

    y(t) = y0 + v0*t + 0.5*g_px*t^2

False Positive Mitigation
-------------------------
1. Amplitude gate   - joint must travel >= N px before reversal
                      (adaptive: lowers automatically at high cadence)
2. Acceleration threshold - filters slow motion (walking, swaying)
3. Jerk gate        - rate-of-change of acceleration catches micro-touches
4. Bilateral filter - both feet firing simultaneously = jump
5. Ball evidence    - 3-tier verification (direct / ghost / ROI scan)
6. Ball freshness   - stop counting if ball unseen > 3 s
7. Cooldown         - min ~330 ms between counted juggles (adaptive)
8. Ball-phase gate  - ONE count per ball trajectory cycle (ALL paths).
                      After a HIT the ball must visibly fall for
                      ≥150 ms before any path can accept a new count.
                      Prevents the "Knee Effect" where a ball flying
                      past the knee in 2D triggers a false HIT.
9. Smoothed ground line - ankle Y is median-filtered over ~0.5 s;
                      lateral movement no longer creates jitter that
                      triggers false DROPs.
10. Session-protected DROP - during active juggling (momentum > 0.4,
                      reps ≥ 2), the ground-confirmation window is
                      widened ×1.8 and ball stationarity is required.
11. Anti-occlusion   - "Knee Effect" guard rejects HITs where the ball
                      is above the knee and still rising (2D
                      fly-through, not physical contact).
12. Ground bounce    - detects fast-fall + ground-level position;
                      overrides session protection for reliable DROP.
13. Early-session guard - no DROP in first ~0.8 s of a new session
                      unless ball is clearly stationary.
14. Inactivity timeout - auto-reset after 3.5 s with no HIT and ball
                      unseen, handles "stuck counter" scenarios.
15. Synthetic joints - shin (knee↔ankle midpoint) and thigh
                      (hip↔knee midpoint) for technique-agnostic
                      coverage (side-foot, shin, thigh juggles).

Version 4  (Hardened State-Machine)
-----------------------------------
16. V4 Hard Vy lock  - no HIT if ball is clearly mid-flight
                      rising (vy < threshold); prevents the
                      "Knee Hallucination" where a rising ball
                      passes a joint in 2D.
17. V4 Instant ground- if ball Y is within 8 % of floor plane
                      and vy flips without a body part nearby,
                      reset immediately (no streak delay).
18. V4 Cylindrical   - leg segments (hip→knee, knee→ankle) use
      volumes          perpendicular distance, not midpoints.
                      Catches side-foot and full-limb contacts.
19. V4 Dynamic       - if ball lost near floor, reset in <1 s
      timeout          instead of 3.5 s.
"""

import cv2
import numpy as np
import torch
from collections import deque

from src.ball_processor import precompute_ball_tracks, detect_ball_in_roi
from src.utils import CommonUtils, DEVICE


# ═════════════════════════════════════════════════════════════════════════════
#  Smoothing Utility
# ═════════════════════════════════════════════════════════════════════════════

def _moving_average(buf, window=5):
    """Moving average over the last *window* entries of a deque / list."""
    if not buf:
        return 0.0
    vals = list(buf)[-min(window, len(buf)):]
    return sum(vals) / len(vals)


# ═════════════════════════════════════════════════════════════════════════════
#  Per-Joint Kinematics Tracker
# ═════════════════════════════════════════════════════════════════════════════

class _JointTracker:
    """
    Maintains smoothed position, velocity, and acceleration for one
    MediaPipe landmark.

    Coordinate system (screen space):
        Y increases **downward**  ->  vy > 0 means joint moving DOWN
    """

    SMOOTH_WINDOW    = 5      # frames for position moving-average
    AMPLITUDE_WINDOW = 12     # frames to compute peak-to-valley range

    def __init__(self):
        self._raw_y  = deque(maxlen=30)
        self._raw_x  = deque(maxlen=30)
        self.y       = None       # smoothed Y
        self.x       = None       # smoothed X
        self.vy      = 0.0        # velocity   (px / frame)
        self.prev_vy = 0.0
        self.ay      = 0.0        # acceleration (px / frame^2)
        self.prev_ay = 0.0        # previous acceleration
        self.jerk    = 0.0        # jerk = da/dt  (px / frame^3)

    # ------------------------------------------------------------------ feed
    def update(self, raw_x, raw_y):
        """Feed one frame's raw landmark position."""
        self._raw_y.append(raw_y)
        self._raw_x.append(raw_x)

        new_y = _moving_average(self._raw_y, self.SMOOTH_WINDOW)
        new_x = _moving_average(self._raw_x, self.SMOOTH_WINDOW)

        self.prev_vy = self.vy
        if self.y is not None:
            self.vy = new_y - self.y
        self.prev_ay = self.ay
        self.ay = self.vy - self.prev_vy
        self.jerk = self.ay - self.prev_ay

        self.y = new_y
        self.x = new_x

    # --------------------------------------------------------- range of motion
    def recent_y_range(self, window=None):
        """Peak-to-valley Y range over the last *window* raw samples."""
        if window is None:
            window = self.AMPLITUDE_WINDOW
        if len(self._raw_y) < 3:
            return 0.0
        vals = list(self._raw_y)[-min(window, len(self._raw_y)):]
        return max(vals) - min(vals)

    # -------------------------------------------------------- impulse detector
    def detect_impulse(self, min_accel_mag=2.5, min_speed=1.5,
                       min_amplitude=10, min_jerk=0.0):
        """
        Detect a sharp velocity reversal consistent with ball contact.

        The signature works for **both** kick types:
          * Upward kick : foot goes up (vy < 0), reverses to down (vy > 0)
          * Scoop kick  : foot goes down (vy > 0), reverses to up (vy < 0)

        Two detection paths (either triggers):

        Path A – Classic reversal (all must hold):
          * Velocity sign changed this frame
          * Previous frame's |vy| exceeded *min_speed*
          * |acceleration| >  *min_accel_mag*
          * Recent Y range >  *min_amplitude*

        Path B – Jerk spike (micro-touch catch):
          * |jerk| > *min_jerk*  (rate-of-change of acceleration)
          * Previous frame's |vy| exceeded *min_speed* × 0.6
          * This catches fast, small-amplitude touches that reverse
            too quickly for the classic path.

        Returns True when impulse detected.
        """
        if self.y is None or len(self._raw_y) < 5:
            return False

        sign_changed = self.prev_vy * self.vy < 0
        had_speed    = abs(self.prev_vy) > min_speed
        sharp        = abs(self.ay) > min_accel_mag
        amplitude    = self.recent_y_range() > min_amplitude

        # Path A: classic velocity-reversal
        classic_hit = sign_changed and had_speed and sharp and amplitude

        # Path B: jerk-based micro-touch detection
        jerk_hit = False
        if min_jerk > 0 and not classic_hit:
            big_jerk   = abs(self.jerk) > min_jerk
            some_speed = abs(self.prev_vy) > min_speed * 0.6
            jerk_hit   = big_jerk and some_speed and sign_changed

        return classic_hit or jerk_hit

    # ----------------------------------------------------------------- utils
    @property
    def position(self):
        """Current smoothed (x, y) or None."""
        if self.x is not None and self.y is not None:
            return (self.x, self.y)
        return None


# ═════════════════════════════════════════════════════════════════════════════
#  Ghost Ball  (Constant-Acceleration Predictor)
# ═════════════════════════════════════════════════════════════════════════════

class _GhostBall:
    """
    Physics-based ball position predictor for frames where YOLO has no
    detection.

    Model:
        x(t) = x0 + vx0*t
        y(t) = y0 + vy0*t + 0.5*g_px*t^2

    Gravity is estimated from frame geometry assuming the visible scene
    spans approximately 2.5 m of vertical space.
    """

    def __init__(self, fps, frame_height):
        self.fps          = fps
        self.frame_height = frame_height
        # g in px/frame^2  ~  9.8 * (H_px / 2.5 m) / fps^2
        self.g_px = 9.8 * (frame_height / 2.5) / (fps ** 2)

        self.active    = False
        self.x0 = self.y0 = 0.0
        self.vx0 = self.vy0 = 0.0
        self.t         = 0
        self.max_coast = int(fps * 1.5)   # predict for at most 1.5 s

        self.confidence        = 0.0
        self.last_seen_frame   = -1
        self.frames_since_seen = 999

    # -------------------------------------------------------- state transitions

    def observe(self, x, y, vx, vy, frame_idx):
        """Ball directly observed -- reset predictor, restore confidence."""
        self.x0, self.y0   = x, y
        self.vx0, self.vy0 = vx, vy
        self.t              = 0
        self.active         = False
        self.confidence     = 1.0
        self.last_seen_frame  = frame_idx
        self.frames_since_seen = 0

    def start_coast(self, x, y, vx, vy, frame_idx):
        """Begin coasting from last known state."""
        self.x0, self.y0   = x, y
        self.vx0, self.vy0 = vx, vy
        self.t              = 0
        self.active         = True
        self.confidence     = 0.9

    # -------------------------------------------------------- per-frame tick

    def tick(self):
        """Advance one frame (call once per frame when ball is NOT seen)."""
        if self.active:
            self.t += 1
            self.confidence *= 0.95
            if self.t > self.max_coast:
                self.active     = False
                self.confidence = max(self.confidence, 0.05)
        self.frames_since_seen += 1

    # -------------------------------------------------------- prediction

    def predict(self):
        """Return predicted (x, y) for current coast timestep."""
        if not self.active:
            return self.x0, self.y0
        x = self.x0 + self.vx0 * self.t
        y = self.y0 + self.vy0 * self.t + 0.5 * self.g_px * self.t ** 2
        return x, y

    def near(self, joint_xy, radius=80):
        """True if predicted position is within *radius* of *joint_xy*."""
        px, py = self.predict()
        return np.hypot(px - joint_xy[0], py - joint_xy[1]) < radius


# ═════════════════════════════════════════════════════════════════════════════
#  Impulse-Based Juggle Counter
# ═════════════════════════════════════════════════════════════════════════════

class JuggleCounter:
    """
    Interaction-Centric juggle counter with velocity-validated counting.

    Per-frame pipeline
    ------------------
      1. Update joint kinematics (feet, knees) from MediaPipe pose
      2. Update ball state -> direct observation *or* ghost-ball coast
      3. Detect ball velocity reversal (falling → rising)
      4. Ground check -> DROP if ball confirmed on ground
      5. Validate with strict lower-limb collision check
      6. Increment counter ONLY when:
         - Ball velocity changed from falling to rising (vy sign flip)
         - Ball is within tight proximity of foot/knee keypoints
         - Cooldown period has elapsed
    """

    # MediaPipe landmark indices - LEGAL contact joints for juggling
    _JOINTS = {
        "left_foot":  31,   # LEFT_FOOT_INDEX
        "right_foot": 32,   # RIGHT_FOOT_INDEX
        "left_knee":  25,
        "right_knee": 26,
    }
    
    # Additional foot landmarks for collision detection
    _FOOT_LANDMARKS = {
        "left_heel": 29,
        "right_heel": 30,
        "left_foot_index": 31,
        "right_foot_index": 32,
        "left_ankle": 27,
        "right_ankle": 28,
    }

    # LEGAL contact joints for juggling hit detection.
    # Only Foot, Knee, Chest, and Head are allowed.
    # Explicitly excludes Hand (17-22), Elbow (13,14), Wrist (15,16).
    _LEGAL_HIT_JOINTS = {
        "left_foot_index": 31,
        "right_foot_index": 32,
        "left_heel": 29,
        "right_heel": 30,
        "left_ankle": 27,
        "right_ankle": 28,
        "left_knee": 25,
        "right_knee": 26,
        "chest_left": 11,     # left shoulder (chest boundary)
        "chest_right": 12,    # right shoulder (chest boundary)
        "nose": 0,            # head
    }

    def __init__(self, fps, frame_height, frame_width, model=None):
        self.fps   = fps
        self.fh    = frame_height
        self.fw    = frame_width
        self.model = model                 # YOLO model for Tier-3 ROI scan

        # -- Counters --
        self.reps     = 0
        self.max_reps = 0

        # -- Joint trackers --
        self.joints = {n: _JointTracker() for n in self._JOINTS}

        # -- Ghost ball --
        self.ghost = _GhostBall(fps, frame_height)
        self.ball_vx = 0.0
        self.ball_vy = 0.0
        self._prev_bcx = None
        self._prev_bcy = None

        # -- Cached velocities for ghost coast (Bug #2: stale velocity) --
        self._cached_ball_vx = deque(maxlen=2)  # last 2 observed vx values
        self._cached_ball_vy = deque(maxlen=2)  # last 2 observed vy values

        # -- Thresholds (scale with frame size for resolution independence) --
        s = frame_height / 720.0
        self.MIN_ACCEL         = 2.0 * s
        self.MIN_UPWARD_SPEED  = 1.2 * s
        self.MIN_AMPLITUDE     = 8.0 * s
        self.MIN_JERK          = 4.0 * s   # jerk threshold for micro-touches
        self.BALL_PROX_RADIUS  = 75.0 * s  # radius for ball evidence search
        self.BALL_PROX_RADIUS_STRICT = 55.0 * s  # tighter for legal joints
        self.ROI_SIZE          = int(140 * s)

        # -- Adaptive amplitude state --
        self._hit_timestamps   = deque(maxlen=20)  # frame indices of recent hits
        self._cadence_hz       = 0.0               # estimated juggle frequency
        self._AMP_FLOOR        = 3.0 * s           # minimum amplitude even at max cadence
        self._AMP_CEILING      = self.MIN_AMPLITUDE # baseline amplitude (= 8*s)

        # -- Cooldown & freshness --
        self.COOLDOWN_FRAMES        = int(fps * 0.33)     # ~330 ms cooldown
        self.BALL_STALE_FRAMES      = int(fps * 3.0)      # 3 s
        self._frames_since_hit      = 999
        self._frames_since_evidence = 0

        # -- Ground detection (ankle-based, multi-frame confirmed) --
        self._ball_vy_history = deque(maxlen=12)  # recent ball vy values
        self._ground_streak = 0                    # consecutive ground frames
        self._GROUND_CONFIRM_FRAMES = max(8, int(fps * 0.45))  # ~450ms confirmation

        # -- State Debouncing (prevent double-counting) --
        # After a HIT, counter is locked until the ball travels >= 20cm
        # vertically away from the last contact point.
        self._hit_debounce_locked = False
        self._last_hit_ball_y     = None
        # 15cm in pixels (assuming scene height ≈ 2.5m)
        self._DEBOUNCE_TRAVEL_PX  = 0.15 * (frame_height / 2.5)
        # 20cm proximity radius for legal joint hit detection
        # (scale-aware: at 720p a person ~2.5m tall fills the frame,
        #  but at lower res or wider shots the pixel distance is smaller)
        self._HIT_PROXIMITY_PX    = max(0.20 * (frame_height / 2.5),
                                        frame_height * 0.08)

        # -- Ball velocity reversal detection (NEW: core juggle validation) --
        self._ball_vy_smooth = 0.0       # smoothed ball vertical velocity
        self._prev_ball_vy_smooth = 0.0  # previous frame's smoothed vy
        self._ball_rising = False        # True when ball is moving upward
        self._vy_reversal_frame = -999   # frame index of last vy reversal
        self._VY_REVERSAL_WINDOW = max(3, int(fps * 0.20))  # V4: ~200ms (6 fr @30fps)
        self._MIN_VY_FOR_REVERSAL = 0.4 * s  # very low: catch subtle reversals
        # V4: Hard-lock — reject HIT if ball is clearly mid-flight rising.
        # If smoothed ball vy is more negative than this, ball is shooting
        # upward far too fast to be a fresh contact moment.
        self._HARD_RISING_VY = -1.2 * s

        # -- Post-hit lockout (HUD visual feedback window) --
        self._hit_lockout     = 0
        self._HIT_LOCK_FRAMES = int(fps * 0.15)   # ~150 ms for shockwave (reduced lag)

        # -- Impact position (for shockwave rendering) --
        self.last_impact_pos  = None     # (x, y) of most recent impulse
        self._shockwave_age   = 999      # frames since last HIT!

        # -- De-duplication (prevent double-counting same physical event) --
        self._last_imp_joint = None
        self._last_imp_frame = -999

        # -- Hero-track confidence (visual feedback) --
        self.hero_confidence  = 0.0      # 0..1 set each frame

        # -- All-time max (Problem 1: monotonically non-decreasing) --
        self._all_time_max    = 0

        # -- Session momentum (Problem 3: evidence relaxation during
        #    active juggling so YOLO dropout doesn't kill counting) --
        self._session_momentum = 0.0     # 0..1, builds during active sessions

        # -- Same-side joint mapping (Problem 2: a foot impulse echoes
        #    in the knee on the same leg; suppress the echo) --
        self._SAME_SIDE = {
            "left_foot":  "left_knee",
            "left_knee":  "left_foot",
            "right_foot": "right_knee",
            "right_knee": "right_foot",
        }

        # -- Display-state hysteresis (P4: prevent TRACKING↔COASTING flicker) --
        self._tracking_hold = 0          # frames remaining to display TRACKING
        self._TRACKING_HOLD_FRAMES = max(6, int(fps * 0.25))  # hold TRACKING ~250ms after last ball

        # -- (V5: session recovery REMOVED — DROP always resets to 0) --

        # -- Time-based debounce timeout (safety valve) --
        self._DEBOUNCE_TIMEOUT_FRAMES = int(fps * 0.55)  # max 550ms lock
        self._debounce_start_frame = 0   # frame when debounce was engaged

        # -- Ball stationarity detection (reliable real-ground identification) --
        self._ball_pos_history = deque(maxlen=max(15, int(fps * 1.0)))
        self._STATIONARITY_THRESHOLD_PX = 12.0 * s  # max displacement to be "stationary"
        self._ball_stationary_frames = 0
        # -- (V5: _drop_was_genuine removed — always genuine) --

        # -- Strong reversal detection (occlusion bypass) --
        self._STRONG_REVERSAL_MAG = 1.5 * s  # vy swing to count as strong reversal

        # -- Instantaneous reversal detection (supplement smoothed) --
        self._prev_ball_vy_raw = 0.0  # raw vy from previous frame

        # -- Ball trajectory phase tracking (one-count-per-cycle) ---------
        # Phase machine prevents multiple counts on the same ball arc:
        #   ELIGIBLE  → the ball has been observed falling long enough;
        #               a falling→rising reversal may trigger a count
        #   COUNTED   → a hit was just registered on this arc;
        #               must wait for ball to clearly fall again
        self._ball_phase = "ELIGIBLE"
        self._consec_fall_frames = 0        # consecutive frames ball is falling
        self._MIN_FALL_FRAMES = max(4, int(fps * 0.15))  # ~150 ms of fall

        # -- Smoothed ankle baseline for ground detection ----------------
        self._ankle_y_history = deque(maxlen=max(15, int(fps * 0.5)))

        # -- Session start tracking (prevents instant DROP on new session) --
        self._session_start_frame = -1

        # -- Session inactivity timeout (handles stuck counter) --------
        self._SESSION_TIMEOUT_FRAMES = int(fps * 3.5)  # 3.5 s no-HIT → reset
        # V4: Dynamic timeout — near-floor ball-loss resets in <1 s
        self._FAST_SESSION_TIMEOUT_FRAMES = max(6, int(fps * 0.8))
        self._BALL_LOST_BELOW_KNEE_FRAMES = 0
        self._last_known_ball_cy = None

        # -- Ground bounce detection (fast-fall near ground) -----------
        self._GROUND_BOUNCE_VY_MIN = 2.5 * s  # min downward speed for bounce
        self._ground_bounce_detected = False
        self._ground_bounce_frame = -999

        # V4: Instantaneous floor-plane impact detection
        self._FLOOR_OFFSET_RATIO = 0.08   # 8 % frame-height tolerance
        self._INSTANT_GROUND_BODY_RADIUS = 80.0 * s  # no-body radius

        # -- Early-session DROP guard (prevents premature reset) -------
        self._EARLY_SESSION_GUARD_FRAMES = int(fps * 0.8)  # 0.8 s

    # ---------------------------------------------------------------- internal

    def _update_cadence(self, frame_idx):
        """Estimate juggle cadence and adapt amplitude threshold.

        When the player is juggling fast (high Hz), we lower the
        amplitude gate so tight, small-motion touches are not missed.
        """
        if len(self._hit_timestamps) >= 2:
            recent = list(self._hit_timestamps)
            # intervals between last N hits in seconds
            intervals = [(recent[i] - recent[i - 1]) / self.fps
                         for i in range(1, len(recent))]
            if intervals:
                avg_interval = np.mean(intervals[-6:])  # last 6 gaps
                if avg_interval > 0:
                    self._cadence_hz = 1.0 / avg_interval

        # Adaptive amplitude: lerp between ceiling and floor based on Hz
        # At 0 Hz → full amplitude; at >=5 Hz → floor
        t = np.clip(self._cadence_hz / 5.0, 0.0, 1.0)
        self.MIN_AMPLITUDE = self._AMP_CEILING * (1.0 - t) + self._AMP_FLOOR * t

    def _update_joints(self, pose_lm, h, w):
        """Extract & smooth joint positions from MediaPipe landmarks."""
        if pose_lm is None:
            return
        for name, idx in self._JOINTS.items():
            lm = pose_lm.landmark[idx]
            self.joints[name].update(lm.x * w, lm.y * h)

    def _update_ball(self, ball_box, frame_idx):
        """Feed ball observation (or lack thereof) to ghost-ball model.
        
        Also detects ball velocity reversal (falling → rising) which is
        the key indicator of a successful juggle contact.
        """
        if ball_box is None:
            self.ghost.tick()
            # Phase timeout: if ball is lost for a while, allow counting
            # again so ghost-based paths aren't permanently blocked.
            if (self._ball_phase == "COUNTED"
                    and self.ghost.frames_since_seen
                    > self._MIN_FALL_FRAMES * 3):
                self._ball_phase = "ELIGIBLE"
            # Transition to coast if we just lost the ball
            if not self.ghost.active and self._prev_bcx is not None:
                # Use the most recent cached velocity (Bug #2 fix)
                coast_vx = self._cached_ball_vx[-1] if self._cached_ball_vx else self.ball_vx
                coast_vy = self._cached_ball_vy[-1] if self._cached_ball_vy else self.ball_vy
                self.ghost.start_coast(
                    self._prev_bcx, self._prev_bcy,
                    coast_vx, coast_vy, frame_idx,
                )
            return

        bx, by, bw, bh = ball_box
        cx, cy = bx + bw / 2, by + bh / 2

        if self._prev_bcx is not None:
            self.ball_vx = cx - self._prev_bcx
            self.ball_vy = cy - self._prev_bcy
            # Cache the last two observed velocities for ghost coast start
            self._cached_ball_vx.append(self.ball_vx)
            self._cached_ball_vy.append(self.ball_vy)

        self._ball_vy_history.append(self.ball_vy)

        # -- Track ball position for stationarity detection --
        self._ball_pos_history.append((cx, cy))

        # -- Ball stationarity: check if ball barely moved --
        if len(self._ball_pos_history) >= 6:
            positions = list(self._ball_pos_history)
            xs = [p[0] for p in positions[-6:]]
            ys = [p[1] for p in positions[-6:]]
            displacement = max(max(xs) - min(xs), max(ys) - min(ys))
            if displacement < self._STATIONARITY_THRESHOLD_PX:
                self._ball_stationary_frames += 1
            else:
                self._ball_stationary_frames = 0
        else:
            self._ball_stationary_frames = 0

        # -- Ball velocity reversal detection --
        # Smooth the ball velocity to reduce noise
        self._prev_ball_vy_smooth = self._ball_vy_smooth
        if len(self._ball_vy_history) >= 3:
            recent_vy = list(self._ball_vy_history)[-5:]
            self._ball_vy_smooth = np.mean(recent_vy)
        else:
            self._ball_vy_smooth = self.ball_vy

        # -- Ball trajectory phase tracking ---------------------------------
        # Count consecutive frames where ball is clearly falling (vy > 0)
        is_clearly_falling = (
            self._ball_vy_smooth > self._MIN_VY_FOR_REVERSAL
        )
        if is_clearly_falling:
            self._consec_fall_frames += 1
        else:
            self._consec_fall_frames = 0

        # Transition COUNTED → ELIGIBLE once ball has fallen long enough
        if (self._ball_phase == "COUNTED"
                and self._consec_fall_frames >= self._MIN_FALL_FRAMES):
            self._ball_phase = "ELIGIBLE"

        # Detect velocity reversal: falling (vy > 0) → rising (vy < 0)
        # In screen coordinates, Y increases downward, so:
        #   vy > 0 means ball moving DOWN (falling)
        #   vy < 0 means ball moving UP (rising after kick)
        #
        # PHASE GATE: only register a reversal when the phase is
        # ELIGIBLE — this prevents the same ball arc from producing
        # multiple counted reversals (fixes Out1 over-counting).
        if self._ball_phase != "COUNTED":
            # V4: Strict falling requirement — ball must have been
            # clearly falling, not just marginally positive vy.
            was_falling = (self._prev_ball_vy_smooth
                           > self._MIN_VY_FOR_REVERSAL * 1.0)
            now_rising = (self._ball_vy_smooth
                          < -self._MIN_VY_FOR_REVERSAL * 0.5)

            # Also detect via raw (instantaneous) velocity for fast events
            # that get smoothed away (motion blur recovery)
            raw_was_falling = (self._prev_ball_vy_raw
                               > self._MIN_VY_FOR_REVERSAL * 1.5)
            raw_now_rising = self.ball_vy < -self._MIN_VY_FOR_REVERSAL

            if ((was_falling and now_rising)
                    or (raw_was_falling and raw_now_rising)):
                # Ball velocity just reversed from falling to rising!
                self._vy_reversal_frame = frame_idx
                self._ball_rising = True
            elif self._ball_vy_smooth > self._MIN_VY_FOR_REVERSAL * 0.5:
                self._ball_rising = False
        else:
            # In COUNTED phase, still track rising/falling for HUD but
            # do NOT register a new reversal.
            if self._ball_vy_smooth > self._MIN_VY_FOR_REVERSAL * 0.5:
                self._ball_rising = False

        self._prev_ball_vy_raw = self.ball_vy
        self._prev_bcx, self._prev_bcy = cx, cy
        self._last_known_ball_cy = cy  # V4: track for dynamic timeout
        self.ghost.observe(cx, cy, self.ball_vx, self.ball_vy, frame_idx)
        self._frames_since_evidence = 0

    # -------------------------------------------------- ground detection

    def _check_ground(self, ball_box, pose_lm, h):
        """Ground Plane Reset (V8 — robust).

        Improvements over V7
        ---------------------
        * **Smoothed ground line**: ankle Y is median-filtered over
          the last ~0.5 s of frames.  This eliminates the jitter from
          lateral player movement that caused false DROPs in Out3.
        * **Session protection**: during an active juggling session
          (momentum > 0.3 and reps >= 2), the margin is enlarged and
          ball stationarity is required, preventing false resets that
          killed Out2 sessions.
        * **Rising guard**: reject any frame where the ball's recent
          mean vy is negative (ball moving upward).

        Returns True when ball is confirmed on the ground.
        """
        if ball_box is None or pose_lm is None:
            return False

        ball_cy = ball_box[1] + ball_box[3] / 2
        ball_h  = ball_box[3]

        left_ankle_y  = pose_lm.landmark[27].y * h
        right_ankle_y = pose_lm.landmark[28].y * h

        # ---- Smoothed ground line (median over recent frames) ----------
        raw_ground_y = max(left_ankle_y, right_ankle_y)
        self._ankle_y_history.append(raw_ground_y)

        if len(self._ankle_y_history) >= 5:
            ground_y = float(np.median(list(self._ankle_y_history)))
        else:
            ground_y = raw_ground_y

        # ---- Adaptive margin -------------------------------------------
        # Base margin: 0.6 × ball height + 3 % frame height
        margin = ball_h * 0.6 + self.fh * 0.03

        # Session protection: widen margin when juggling is in progress
        # so that a ball near ankle level is NOT flagged as ground.
        if self._session_momentum > 0.3 and self.reps >= 2:
            margin += self.fh * 0.025 * min(self._session_momentum * 2, 1.0)

        if ball_cy <= ground_y + margin:
            return False

        # ---- Ball is geometrically below the ground line ---------------

        # Rising guard: if ball is still travelling upward, not a drop.
        if len(self._ball_vy_history) >= 2:
            recent_vy = list(self._ball_vy_history)[-4:]
            mean_vy = np.mean(recent_vy)
            if mean_vy < -1.0:
                return False

        # Session stationarity guard: during active juggling, demand
        # that the ball is nearly stationary before calling DROP.
        # This fixes Out2 & Out3 false resets from momentary bbox noise.
        if self._session_momentum > 0.4 and self.reps >= 2:
            if self._ball_stationary_frames < 4:
                return False

        # Strong confirmation: ball sitting still on the ground.
        if self._ball_stationary_frames >= 6:
            return True

        return True

    # -------------------------------------------------- ground bounce detection

    def _detect_ground_bounce(self, ball_box, pose_lm, h, frame_idx):
        """
        Detect the velocity signature of a ball bouncing off the ground.

        A ground bounce is characterised by:
        - High downward velocity in recent frames (gravity pull, not a kick)
        - Ball position at or below ankle level

        Unlike a kick (which reverses at foot level and sends the ball
        high), a ground bounce happens near the ground plane.  Detecting
        this provides strong evidence for a DROP that can override the
        normal session protection.

        Returns True when a ground bounce is detected this frame.
        """
        if ball_box is None or pose_lm is None:
            return False

        ball_cy = ball_box[1] + ball_box[3] / 2

        # Ankle / ground level
        left_ankle_y  = pose_lm.landmark[27].y * h
        right_ankle_y = pose_lm.landmark[28].y * h
        ground_y = max(left_ankle_y, right_ankle_y)

        # Ball must be near or below ankle level
        if ball_cy < ground_y - self.fh * 0.02:
            return False

        # Recent velocity: was ball falling fast?
        if len(self._ball_vy_history) < 3:
            return False

        recent_vy = list(self._ball_vy_history)[-6:]
        max_downward_vy = max(recent_vy)  # positive = downward in screen

        if max_downward_vy < self._GROUND_BOUNCE_VY_MIN:
            return False

        # Ball was falling fast and is now at ground level → BOUNCE
        self._ground_bounce_frame = frame_idx
        return True

    # -------------------------------------------------- V4: geometry utilities

    @staticmethod
    def _point_to_segment_dist(px, py, ax, ay, bx, by):
        """
        Perpendicular distance from point (px, py) to line segment
        (ax, ay)→(bx, by).  Returns (distance, closest_x, closest_y).
        Used for cylindrical collision volumes around leg segments.
        """
        dx, dy = bx - ax, by - ay
        seg_len_sq = dx * dx + dy * dy
        if seg_len_sq < 1e-8:
            return np.hypot(px - ax, py - ay), ax, ay
        t = max(0.0, min(1.0, ((px - ax) * dx + (py - ay) * dy) / seg_len_sq))
        proj_x = ax + t * dx
        proj_y = ay + t * dy
        return np.hypot(px - proj_x, py - proj_y), proj_x, proj_y

    # -------------------------------------------------- V4: instant ground impact

    def _instant_ground_impact(self, ball_box, pose_lm, h, w, frame_idx):
        """
        V4 Instantaneous Ground Impact Detection.

        If the ball's lowest Y is within FLOOR_OFFSET_RATIO of the
        detected floor plane AND vy suddenly flips from down → up
        WITHOUT a body part nearby, that is a ground hit → instant reset.

        Returns True when a ground impact is detected.
        """
        if ball_box is None or pose_lm is None:
            return False

        bx, by, bw, bh = ball_box
        ball_bottom_y = by + bh
        ball_cx, ball_cy = bx + bw / 2, by + bh / 2

        # Floor plane from smoothed ankles
        left_ankle_y  = pose_lm.landmark[27].y * h
        right_ankle_y = pose_lm.landmark[28].y * h
        if len(self._ankle_y_history) >= 5:
            floor_y = float(np.median(list(self._ankle_y_history)))
        else:
            floor_y = max(left_ankle_y, right_ankle_y)

        floor_offset = self.fh * self._FLOOR_OFFSET_RATIO
        if ball_bottom_y < floor_y - floor_offset:
            return False  # ball well above the floor

        # Ball is near the floor — check for vy flip (down → up)
        if len(self._ball_vy_history) < 3:
            return False
        recent = list(self._ball_vy_history)
        was_down = any(v > self._GROUND_BOUNCE_VY_MIN * 0.5
                       for v in recent[-4:-1])
        now_up = recent[-1] < -self._MIN_VY_FOR_REVERSAL
        if not (was_down and now_up):
            return False

        # Check NO body part is nearby (otherwise it's a kick)
        for jname, jidx in self._LEGAL_HIT_JOINTS.items():
            lm = pose_lm.landmark[jidx]
            if lm.visibility < 0.15:
                continue
            jx, jy = lm.x * w, lm.y * h
            if np.hypot(ball_cx - jx, ball_cy - jy) < self._INSTANT_GROUND_BODY_RADIUS:
                return False  # body part nearby → probably a kick

        return True  # ground impact confirmed

    # -------------------------------------------------- V4: mid-flight rising check

    def _is_ball_mid_flight_rising(self):
        """
        V4 Hard Lock: True if the ball is clearly mid-flight rising.
        When True, NO HIT can be registered — the ball is shooting
        upward and any proximity to a joint is a 2D fly-through,
        not a physical contact.
        """
        return self._ball_vy_smooth < self._HARD_RISING_VY

    # -------------------------------------------------- legal joint proximity

    def _check_ball_near_legal_joint(self, ball_box, pose_lm, h, w):
        """
        Check if ball centre is within proximity of any LEGAL joint.

        Legal joints (per juggling rules):
          Foot, Knee, Chest, Head.
        Explicitly excludes Hand, Wrist, Elbow, and Arm landmarks.

        Falls back to ghost-ball predicted position when ball_box is None
        but ghost is active (prevents counting death during YOLO dropout).

        Returns
        -------
        (is_near, joint_name, joint_pos, distance)
        """
        if pose_lm is None:
            return False, None, None, float('inf')

        # Use direct observation or ghost-ball prediction as fallback
        if ball_box is not None:
            bx, by, bw, bh = ball_box
            ball_cx, ball_cy = bx + bw / 2, by + bh / 2
        elif self.ghost.active and self.ghost.confidence > 0.15:
            ball_cx, ball_cy = self.ghost.predict()
        else:
            return False, None, None, float('inf')

        closest_joint = None
        closest_dist  = float('inf')
        closest_pos   = None

        for joint_name, landmark_idx in self._LEGAL_HIT_JOINTS.items():
            lm = pose_lm.landmark[landmark_idx]
            if lm.visibility < 0.15:
                continue
            jx, jy = lm.x * w, lm.y * h
            dist = np.hypot(ball_cx - jx, ball_cy - jy)
            if dist < closest_dist:
                closest_dist  = dist
                closest_joint = joint_name
                closest_pos   = (jx, jy)

        # V4: Cylindrical collision volumes — check perpendicular
        # distance from ball to full leg segments, not just midpoints.
        # This catches side-foot, shin, and thigh contacts reliably.
        _HIP_IDX = {"left": 23, "right": 24}
        for side in ("left", "right"):
            knee_lm = pose_lm.landmark[self._LEGAL_HIT_JOINTS[f"{side}_knee"]]
            ankle_lm = pose_lm.landmark[self._LEGAL_HIT_JOINTS[f"{side}_ankle"]]
            # Shin segment: knee → ankle
            if knee_lm.visibility > 0.15 and ankle_lm.visibility > 0.15:
                kx, ky = knee_lm.x * w, knee_lm.y * h
                ax, ay = ankle_lm.x * w, ankle_lm.y * h
                d, proj_x, proj_y = self._point_to_segment_dist(
                    ball_cx, ball_cy, kx, ky, ax, ay)
                if d < closest_dist:
                    closest_dist, closest_joint, closest_pos = (
                        d, f"{side}_shin", (proj_x, proj_y))
            # Thigh segment: hip → knee
            hip_lm = pose_lm.landmark[_HIP_IDX[side]]
            if hip_lm.visibility > 0.15 and knee_lm.visibility > 0.15:
                hx, hy = hip_lm.x * w, hip_lm.y * h
                kx2, ky2 = knee_lm.x * w, knee_lm.y * h
                d, proj_x, proj_y = self._point_to_segment_dist(
                    ball_cx, ball_cy, hx, hy, kx2, ky2)
                if d < closest_dist:
                    closest_dist, closest_joint, closest_pos = (
                        d, f"{side}_thigh", (proj_x, proj_y))

        is_near = closest_dist < self._HIT_PROXIMITY_PX
        return is_near, closest_joint, closest_pos, closest_dist

    # -------------------------------------------------- juggling zone check

    def _ball_in_juggling_zone(self, ball_box, pose_lm, h, w):
        """
        Check if ball is in the "juggling zone" — between hip level and
        slightly below ankle level.  Works even when specific foot joints
        are occluded.  Uses hip (23/24) and ankle (27/28) landmarks.

        Returns True if ball centre is in the zone.
        """
        if pose_lm is None:
            return False

        # Get ball center (direct or ghost)
        if ball_box is not None:
            ball_cy = ball_box[1] + ball_box[3] / 2
        elif self.ghost.active and self.ghost.confidence > 0.15:
            _, ball_cy = self.ghost.predict()
        else:
            return False

        # Hip level = higher (smaller y) of the two hips
        left_hip_y  = pose_lm.landmark[23].y * h
        right_hip_y = pose_lm.landmark[24].y * h
        hip_y = min(left_hip_y, right_hip_y)

        # Ground level = lower ankle + generous margin
        left_ankle_y  = pose_lm.landmark[27].y * h
        right_ankle_y = pose_lm.landmark[28].y * h
        ground_y = max(left_ankle_y, right_ankle_y) + self.fh * 0.04

        return hip_y <= ball_cy <= ground_y

    # -------------------------------------------------- strong reversal check

    def _is_strong_reversal(self, frame_idx):
        """
        Check if the ball velocity reversal was particularly strong
        (large magnitude swing).  Strong reversals can be trusted
        even without specific joint proximity — the ball *clearly*
        changed direction due to a kick.
        """
        if not self._check_velocity_reversal(frame_idx):
            return False
        swing = abs(self._prev_ball_vy_smooth - self._ball_vy_smooth)
        return swing > self._STRONG_REVERSAL_MAG

    # -------------------------------------------------- impulse detection

    def _detect_impulses(self):
        """
        Scan all tracked joints for velocity-reversal impulses.

        Returns a list of (joint_name, (x, y)) for detected impulses.
        Applies a **bilateral filter**: if BOTH left and right limbs fire
        on the same frame it is almost certainly a jump / landing, so we
        reject the whole batch.
        """
        hits = []
        for name, trk in self.joints.items():
            if trk.detect_impulse(
                self.MIN_ACCEL, self.MIN_UPWARD_SPEED, self.MIN_AMPLITUDE,
                min_jerk=self.MIN_JERK,
            ):
                pos = trk.position
                if pos:
                    hits.append((name, pos))

        # Bilateral filter (Bug #4 fix: don't reject when only one
        # joint type fires on each side — legitimate lateral juggles
        # can cause same-side ankle+knee to fire together)
        if len(hits) >= 2:
            left_joints  = {n.replace("left_", "") for n, _ in hits if "left" in n}
            right_joints = {n.replace("right_", "") for n, _ in hits if "right" in n}
            if left_joints and right_joints:
                # Both sides firing — only reject if at least 2 different
                # joint TYPES fire across sides (true jump signature).
                # A single type on each side (e.g. left_foot + right_knee)
                # could be a legitimate alternating-foot juggle.
                all_types = left_joints | right_joints
                if len(all_types) >= 2 and len(left_joints) >= 1 and len(right_joints) >= 1:
                    # Both sides AND multiple joint types → likely a jump
                    if len(left_joints) >= 2 or len(right_joints) >= 2:
                        return []

        return hits

    # -------------------------------------------------- lower-limb collision check

    def _check_lower_limb_collision(self, ball_box, pose_lm, h, w):
        """
        Strict collision check: ball must be within tight proximity of
        LEGAL contact joints (feet, knees, ankles, heels).
        
        Returns (collided: bool, joint_name: str, joint_pos: tuple)
        """
        if ball_box is None or pose_lm is None:
            return False, None, None
        
        bx, by, bw, bh = ball_box
        ball_cx, ball_cy = bx + bw / 2, by + bh / 2
        ball_radius = max(bw, bh) / 2
        
        # Check all foot/knee landmarks
        all_legal_joints = {
            **self._FOOT_LANDMARKS,
            "left_knee": 25,
            "right_knee": 26,
        }
        
        closest_joint = None
        closest_dist = float('inf')
        closest_pos = None
        
        for joint_name, landmark_idx in all_legal_joints.items():
            lm = pose_lm.landmark[landmark_idx]
            jx, jy = lm.x * w, lm.y * h
            dist = np.hypot(ball_cx - jx, ball_cy - jy)
            
            if dist < closest_dist:
                closest_dist = dist
                closest_joint = joint_name
                closest_pos = (jx, jy)

        # V4: Cylindrical collision volumes for leg segments
        _HIP_IDX = {"left": 23, "right": 24}
        for side in ("left", "right"):
            k_lm = pose_lm.landmark[all_legal_joints[f"{side}_knee"]]
            a_lm = pose_lm.landmark[all_legal_joints[f"{side}_ankle"]]
            # Shin segment: knee → ankle
            kx, ky = k_lm.x * w, k_lm.y * h
            ax, ay = a_lm.x * w, a_lm.y * h
            d, proj_x, proj_y = self._point_to_segment_dist(
                ball_cx, ball_cy, kx, ky, ax, ay)
            if d < closest_dist:
                closest_dist, closest_joint, closest_pos = (
                    d, f"{side}_shin", (proj_x, proj_y))
            # Thigh segment: hip → knee
            h_lm = pose_lm.landmark[_HIP_IDX[side]]
            hx, hy = h_lm.x * w, h_lm.y * h
            d, proj_x, proj_y = self._point_to_segment_dist(
                ball_cx, ball_cy, hx, hy, kx, ky)
            if d < closest_dist:
                closest_dist, closest_joint, closest_pos = (
                    d, f"{side}_thigh", (proj_x, proj_y))

        # Use tight collision radius: ball must actually touch the joint area
        collision_threshold = self.BALL_PROX_RADIUS_STRICT + ball_radius
        
        if closest_dist < collision_threshold:
            return True, closest_joint, closest_pos
        
        return False, closest_joint, closest_pos

    # -------------------------------------------------- velocity reversal validation

    def _check_velocity_reversal(self, frame_idx):
        """
        Check if a ball velocity reversal (falling → rising) occurred
        within the acceptable time window.
        
        Returns True if the ball recently changed from falling to rising.
        """
        frames_since_reversal = frame_idx - self._vy_reversal_frame
        return frames_since_reversal <= self._VY_REVERSAL_WINDOW

    # -------------------------------------------------- anti-occlusion contact level

    def _ball_at_contact_level(self, ball_box, closest_joint, pose_lm, h, w):
        """
        Anti-occlusion filter — the "Knee Effect" guard.

        In 2D projection, a ball launched upward from the foot passes
        through the knee's (and thigh's) screen-space bounding area.
        Without depth information, the proximity check sees an
        intersection and may trigger a false HIT.

        This method rejects a candidate HIT when:
          * The closest legal joint is a **knee** or **thigh**
          * The ball is clearly **above** the joint (already flown past)
          * The ball is still **rising** (vy < 0, not yet at apex)

        Legitimate knee / thigh juggles have the ball *falling into*
        the joint from above, not shooting *upward through* it.

        Returns True when the contact is geometrically plausible.
        """
        if ball_box is None or pose_lm is None or closest_joint is None:
            return True  # insufficient data → allow

        ball_cy = ball_box[1] + ball_box[3] / 2

        # Only filter knee and thigh (primary 2D-occlusion sources)
        upper_leg = {"left_knee", "right_knee", "left_thigh", "right_thigh"}
        if closest_joint not in upper_leg:
            return True

        # Determine the joint's Y position
        if "knee" in closest_joint:
            knee_idx = self._LEGAL_HIT_JOINTS.get(closest_joint)
            if knee_idx is None:
                return True
            joint_y = pose_lm.landmark[knee_idx].y * h
        elif "thigh" in closest_joint:
            side = closest_joint.split("_")[0]
            hip_idx = 23 if side == "left" else 24
            knee_idx = 25 if side == "left" else 26
            joint_y = (pose_lm.landmark[hip_idx].y * h
                       + pose_lm.landmark[knee_idx].y * h) / 2
        else:
            return True

        # V4: Stricter rejection — ball above joint AND any upward motion
        margin = self.fh * 0.02
        ball_above = ball_cy < joint_y - margin
        ball_rising = self._ball_vy_smooth < 0  # ANY upward motion

        if ball_above and ball_rising:
            return False  # fly-through, not a real contact

        # V4: Also reject if ball is clearly mid-flight rising
        # regardless of position relative to joint
        if self._is_ball_mid_flight_rising():
            return False

        return True

    # -------------------------------------------------- 3-tier ball evidence

    def _ball_evidence(self, imp_pos, ball_box, frame, frame_idx, pose_lm=None, h=None, w=None):
        """
        Check whether there is ball evidence near the impulse position.
        Now includes STRICT lower-limb collision validation.

        Three tiers (cheapest first):
          Tier 1 - Direct observation   : YOLO ball_box within radius
          Tier 2 - Ghost ball prediction : physics model within radius
          Tier 3 - Dynamic ROI scan     : low-conf YOLO on crop around joint

        Additionally validates that ball is near a LEGAL contact joint
        (foot/knee/ankle/heel) if pose is available.

        Returns (found: bool, source: str, near_legal_joint: bool).
        """
        ix, iy = imp_pos
        r = self.BALL_PROX_RADIUS

        # Tier 1 -- Direct YOLO observation
        tier1_hit = False
        if ball_box is not None:
            bx, by, bw, bh = ball_box
            d = np.hypot(bx + bw / 2 - ix, by + bh / 2 - iy)
            if d < r:
                self._frames_since_evidence = 0
                tier1_hit = True

        # Tier 2 -- Ghost ball physics prediction
        # During active juggling sessions, expand search radius and lower
        # confidence floor so ghost evidence survives YOLO dropouts
        tier2_hit = False
        ghost_conf_floor  = 0.1
        ghost_radius_mult = 1.3
        if self._session_momentum > 0.4:
            ghost_conf_floor  = 0.03
            ghost_radius_mult = 1.6  # reduced from 2.0 for more strict matching
        if not tier1_hit and self.ghost.confidence > ghost_conf_floor:
            if self.ghost.near(imp_pos, radius=r * ghost_radius_mult):
                tier2_hit = True
                # Bug #3 fix: cap _frames_since_evidence on ghost hits
                # so the stale gate doesn't prematurely kill counting
                self._frames_since_evidence = min(
                    self._frames_since_evidence,
                    int(self.BALL_STALE_FRAMES * 0.5))

        # Tier 3 -- ROI scan (only when Tier 1 & 2 found nothing)
        tier3_hit = False
        if not tier1_hit and not tier2_hit and self.model is not None and frame is not None:
            roi_hit = detect_ball_in_roi(
                frame, self.model, imp_pos,
                roi_size=self.ROI_SIZE, conf=0.15,
            )
            if roi_hit is not None:
                rx, ry, rw, rh = roi_hit
                self.ghost.observe(
                    rx + rw / 2, ry + rh / 2,
                    self.ball_vx, self.ball_vy, frame_idx,
                )
                self._frames_since_evidence = 0
                tier3_hit = True

        # -- STRICT lower-limb collision check --
        near_legal_joint = False
        if pose_lm is not None and h is not None and w is not None:
            collided, _, _ = self._check_lower_limb_collision(ball_box, pose_lm, h, w)
            near_legal_joint = collided
        else:
            # If no pose, fall back to impulse position being near lower body
            near_legal_joint = True  # trust impulse detection as fallback

        if tier1_hit:
            return True, "DIRECT", near_legal_joint
        if tier3_hit:
            return True, "ROI", near_legal_joint
        if tier2_hit:
            return True, "GHOST", near_legal_joint

        return False, "NONE", near_legal_joint

    # -------------------------------------------------- session reset

    def _fail_session(self, frame_idx=0):
        """Ball confirmed on ground -- hard reset current streak.

        V5: Always resets to 0, no session recovery.  The best streak
        is preserved in ``_all_time_max`` which is returned as the
        final output.
        """
        self.max_reps = max(self.reps, self.max_reps)
        self._all_time_max = max(self._all_time_max, self.reps, self.max_reps)

        self.reps = 0
        self._session_momentum = 0.0  # V5: kill momentum completely
        self._ball_stationary_frames = 0  # reset stationarity counter
        self._hit_debounce_locked = False  # clear debounce on reset
        self._last_hit_ball_y = None
        self._ball_phase = "ELIGIBLE"     # allow immediate re-counting
        self._consec_fall_frames = 0
        self._session_start_frame = -1
        self._ground_bounce_detected = False
        self._ground_bounce_frame = -999
        self._BALL_LOST_BELOW_KNEE_FRAMES = 0   # V4: reset
        self._last_known_ball_cy = None          # V4: reset
        # Allow immediate re-start: don't penalise _frames_since_hit
        self._frames_since_hit = self.COOLDOWN_FRAMES

    # ================================================================= public

    def update(self, ball_box, pose_landmarks, frame_idx, h, w,
               frame=None):
        """
        Process one video frame.

        Parameters
        ----------
        ball_box        : tuple (x, y, w, h) | None
            From precomputed YOLO ball tracker.
        pose_landmarks  : MediaPipe NormalizedLandmarkList | None
            The .pose_landmarks object from MediaPipe.
        frame_idx       : int
        h, w            : int -- frame dimensions
        frame           : np.ndarray | None
            Raw BGR frame.  Required for Tier-3 dynamic ROI scan.

        Returns
        -------
        (reps, max_reps, state_string)
            state is one of: TRACKING, COASTING, SEARCHING, HIT!, DROP
        """
        # -- All-time max: update FIRST so every return path is safe --
        self._all_time_max = max(self._all_time_max, self.reps, self.max_reps)
        self.max_reps = max(self.reps, self.max_reps)
        self._frames_since_hit += 1
        self._frames_since_evidence += 1
        self._shockwave_age += 1

        # -- Session momentum: small per-frame decay --
        self._session_momentum = max(0.0, self._session_momentum - 0.005)

        # -- 1. Joint kinematics --
        self._update_joints(pose_landmarks, h, w)

        # -- 1b. Adaptive cadence → dynamic amplitude --
        self._update_cadence(frame_idx)

        # -- 2. Ball / ghost-ball state --
        self._update_ball(ball_box, frame_idx)

        # -- 2b. Hero-track confidence (for visual glow) --
        if ball_box is not None:
            self.hero_confidence = min(1.0, self.hero_confidence + 0.08)
            self._tracking_hold = self._TRACKING_HOLD_FRAMES
        else:
            self.hero_confidence = max(0.0, self.hero_confidence - 0.04)
            self._tracking_hold = max(0, self._tracking_hold - 1)

        # -- 2c. Ground bounce detection --
        self._ground_bounce_detected = self._detect_ground_bounce(
            ball_box, pose_landmarks, h, frame_idx)

        # -- V4 2c2. Instantaneous floor-plane reset --
        if (self.reps > 0
                and self._instant_ground_impact(
                    ball_box, pose_landmarks, h, w, frame_idx)):
            self._fail_session(frame_idx)
            return self.reps, self._all_time_max, "DROP"

        # -- V4 2c3. Ball-lost-below-knee fail-safe --
        if ball_box is None and pose_landmarks is not None:
            knee_y = None
            for idx in (25, 26):
                lm = pose_landmarks.landmark[idx]
                if lm.visibility > 0.15:
                    ky = lm.y * h
                    knee_y = ky if knee_y is None else max(knee_y, ky)
            if (knee_y is not None
                    and self._last_known_ball_cy is not None
                    and self._last_known_ball_cy > knee_y):
                self._BALL_LOST_BELOW_KNEE_FRAMES += 1
            else:
                self._BALL_LOST_BELOW_KNEE_FRAMES = 0
        else:
            self._BALL_LOST_BELOW_KNEE_FRAMES = 0

        if (self.reps > 0
                and self._BALL_LOST_BELOW_KNEE_FRAMES
                >= self._FAST_SESSION_TIMEOUT_FRAMES):
            self._fail_session(frame_idx)
            self._BALL_LOST_BELOW_KNEE_FRAMES = 0
            return self.reps, self._all_time_max, "DROP"

        # -- 2d. Session inactivity timeout (V4: dynamic) --
        #    If no HIT for an extended period AND ball is lost → reset.
        #    V4: if ball was last seen near the floor, use fast timeout.
        _timeout = self._SESSION_TIMEOUT_FRAMES
        _evidence_timeout = int(self.fps * 2.0)
        if (self._last_known_ball_cy is not None
                and pose_landmarks is not None):
            _knee_y = None
            for idx in (25, 26):
                lm = pose_landmarks.landmark[idx]
                if lm.visibility > 0.15:
                    ky = lm.y * h
                    _knee_y = ky if _knee_y is None else max(_knee_y, ky)
            if (_knee_y is not None
                    and self._last_known_ball_cy > _knee_y):
                _timeout = self._FAST_SESSION_TIMEOUT_FRAMES
                _evidence_timeout = self._FAST_SESSION_TIMEOUT_FRAMES
        if (self.reps > 0
                and self._frames_since_hit >= _timeout
                and self._frames_since_evidence >= _evidence_timeout):
            self._fail_session(frame_idx)
            return self.reps, self._all_time_max, "DROP"

        # -- 3. Ground Plane Reset → DROP (multi-frame confirmation) --
        #    Require N consecutive ground frames to prevent false DROPs
        #    from momentary YOLO noise or bounding box stutter.
        #    During active sessions the threshold is raised further so
        #    that lateral movement / low-light noise cannot fragment
        #    the session (fixes Out2 false resets, Out3 fragmentation).
        if self._check_ground(ball_box, pose_landmarks, h):
            self._ground_streak += 1
        else:
            self._ground_streak = 0

        required_ground_frames = self._GROUND_CONFIRM_FRAMES
        if self._session_momentum > 0.4 and self.reps >= 2:
            # Active session: require ~80 % more consecutive ground
            # frames before accepting a DROP.
            required_ground_frames = int(required_ground_frames * 1.8)

        # Ground-bounce override: when a bounce was recently detected,
        # lower the confirmation bar so the DROP registers quickly
        # even during an active session (fixes Out1 ground blindness).
        if (self._ground_bounce_detected
                and (frame_idx - self._ground_bounce_frame)
                < int(self.fps * 0.5)):
            required_ground_frames = min(
                required_ground_frames,
                max(3, self._GROUND_CONFIRM_FRAMES // 2))

        # Early-session guard: in the first ~0.8 s of a new session,
        # require very strong evidence before accepting a DROP.
        # Prevents premature resets when the ball starts low (Out3).
        if (self._session_start_frame >= 0
                and self.reps > 0
                and (frame_idx - self._session_start_frame)
                < self._EARLY_SESSION_GUARD_FRAMES
                and self._ball_stationary_frames < 8):
            required_ground_frames = max(
                required_ground_frames,
                int(self.fps * 1.5))

        if self._ground_streak >= required_ground_frames:
            self._fail_session(frame_idx)
            self._ground_streak = 0
            return self.reps, self._all_time_max, "DROP"

        # -- 4. Post-hit lockout (HUD feedback window) --
        #    The rep was already incremented on the HIT frame.
        #    We just keep returning "HIT!" for the visual shockwave.
        if self._hit_lockout > 0:
            self._hit_lockout -= 1
            return self.reps, self._all_time_max, "HIT!"

        # -- 5. No pose → cannot check joint proximity --
        if pose_landmarks is None:
            state = "TRACKING" if ball_box else "COASTING"
            return self.reps, self._all_time_max, state

        # -- 6. State Debounce: unlock when ball travels or timeout expires --
        if self._hit_debounce_locked:
            unlocked = False
            # Path A: ball visible and traveled enough
            if ball_box is not None:
                ball_cy = ball_box[1] + ball_box[3] / 2
                if self._last_hit_ball_y is not None:
                    travel = abs(ball_cy - self._last_hit_ball_y)
                    if travel >= self._DEBOUNCE_TRAVEL_PX:
                        unlocked = True
            # Path B: ghost ball traveled enough (prevents perma-lock during YOLO dropout)
            elif self.ghost.active and self._last_hit_ball_y is not None:
                _, ghost_y = self.ghost.predict()
                travel = abs(ghost_y - self._last_hit_ball_y)
                if travel >= self._DEBOUNCE_TRAVEL_PX:
                    unlocked = True
            # Path C: time-based timeout (safety valve — never stay locked forever)
            if (frame_idx - self._debounce_start_frame) >= self._DEBOUNCE_TIMEOUT_FRAMES:
                unlocked = True
            if unlocked:
                self._hit_debounce_locked = False

        # ══════════════════════════════════════════════════════════════
        #  EVENT-BASED COUNTING (V3 Re-design)
        #
        #  The count increases ONLY when ALL of the following hold:
        #    A. Ball vy reverses from falling → rising  (the trigger)
        #    B. Ball is within 15 cm of a LEGAL joint   (the gate)
        #    C. Debounce lock is clear                   (anti-double)
        #    D. Cooldown has elapsed                     (rate-limit)
        #
        #  Joint filter: only Foot, Knee, Chest, Head.
        #  Hand / Arm joints are ignored.
        # ══════════════════════════════════════════════════════════════

        # -- 7. Ball velocity reversal check --
        vy_reversal_detected = self._check_velocity_reversal(frame_idx)

        # -- 8. Legal-joint proximity check (15 cm, filtered joints) --
        near_legal, closest_joint, closest_pos, closest_dist = \
            self._check_ball_near_legal_joint(ball_box, pose_landmarks, h, w)

        # -- 8b. Kinematic impulse detection (fallback evidence) --
        impulses = self._detect_impulses()

        # -- 9. Attempt to confirm a HIT --
        hit_confirmed = False

        # -- 8c. Juggling zone check (for occlusion bypass) --
        in_juggling_zone = self._ball_in_juggling_zone(
            ball_box, pose_landmarks, h, w)

        # -- 8d. Strong reversal check --
        strong_reversal = self._is_strong_reversal(frame_idx)

        # PRIMARY PATH: ball vy reversal + legal-joint proximity
        #   + anti-occlusion (knee / thigh fly-through) filter
        #   + V4 hard lock: reject if ball is mid-flight rising
        if (vy_reversal_detected
                and near_legal
                and not self._hit_debounce_locked
                and self._frames_since_hit >= self.COOLDOWN_FRAMES
                and not self._is_ball_mid_flight_rising()
                and self._ball_at_contact_level(
                    ball_box, closest_joint, pose_landmarks, h, w)):
            hit_confirmed = True

        # TRAJECTORY PATH (occlusion bypass): strong ball reversal + ball
        # in the juggling zone.  Phase-gated to prevent counting during
        # a rising arc.  When the foot is hidden from camera, the ball
        # trajectory alone proves contact happened.
        if (not hit_confirmed
                and strong_reversal
                and in_juggling_zone
                and not self._hit_debounce_locked
                and self._frames_since_hit >= self.COOLDOWN_FRAMES
                and self._ball_phase != "COUNTED"
                and not self._is_ball_mid_flight_rising()
                and (self._session_momentum > 0.10 or self.reps >= 1)):
            hit_confirmed = True
            # Use closest joint if available, else use ball position
            if closest_pos is None and ball_box is not None:
                closest_pos = (ball_box[0] + ball_box[2] / 2,
                               ball_box[1] + ball_box[3] / 2)
                closest_joint = "trajectory"

        # SECONDARY PATH (fallback): kinematic impulse on a legal joint
        # + ball evidence nearby.  Phase-gated: must not be in COUNTED
        # phase to prevent the ball flying past the knee from counting
        # as a second hit on the same arc.
        if (not hit_confirmed
                and impulses
                and not self._hit_debounce_locked
                and self._frames_since_hit >= self.COOLDOWN_FRAMES
                and self._ball_phase != "COUNTED"
                and not self._is_ball_mid_flight_rising()):
            for jname, jpos in impulses:
                # Check ball evidence near the impulse joint
                found, _src, _legal = self._ball_evidence(
                    jpos, ball_box, frame, frame_idx,
                    pose_landmarks, h, w
                )
                if found and (near_legal or in_juggling_zone):
                    hit_confirmed = True
                    # Use the legal-joint position if closer, else impulse pos
                    if closest_pos is not None and closest_dist < self._HIT_PROXIMITY_PX:
                        pass  # closest_joint/pos already set from step 8
                    else:
                        closest_joint = jname
                        closest_pos = jpos
                    break

        # TERTIARY PATH: During any active session, allow impulse +
        # ghost ball evidence when YOLO is dropping out.  Phase-gated.
        if (not hit_confirmed
                and impulses
                and (self._session_momentum > 0.15 or self.reps >= 1)
                and not self._hit_debounce_locked
                and self._frames_since_hit >= self.COOLDOWN_FRAMES
                and self._ball_phase != "COUNTED"
                and not self._is_ball_mid_flight_rising()
                and ball_box is None
                and self.ghost.active
                and self.ghost.confidence > 0.12):
            for jname, jpos in impulses:
                if self.ghost.near(jpos, radius=self.BALL_PROX_RADIUS * 1.5):
                    hit_confirmed = True
                    closest_joint = jname
                    closest_pos = jpos
                    break

        # QUATERNARY PATH: ball vy reversal detected + ball in zone +
        # kinematic impulse detected (all three signals agree, but none
        # individually meets the stricter gates above).  Phase-gated.
        if (not hit_confirmed
                and vy_reversal_detected
                and in_juggling_zone
                and impulses
                and not self._hit_debounce_locked
                and self._frames_since_hit >= self.COOLDOWN_FRAMES
                and self._ball_phase != "COUNTED"
                and not self._is_ball_mid_flight_rising()):
            hit_confirmed = True
            jname, jpos = impulses[0]
            if closest_pos is None:
                closest_joint = jname
                closest_pos = jpos

        # -- 10. Register the HIT --
        if hit_confirmed:
            # V5: no session recovery — always count from fresh after DROP
            self.reps += 1
            self.max_reps = max(self.reps, self.max_reps)
            self._all_time_max = max(self._all_time_max, self.reps)
            self._frames_since_hit = 0
            self._hit_lockout      = self._HIT_LOCK_FRAMES
            self._last_imp_joint   = closest_joint
            self._last_imp_frame   = frame_idx
            self.last_impact_pos   = closest_pos
            self._shockwave_age    = 0
            self._hit_timestamps.append(frame_idx)
            # Consume the reversal so it cannot validate a future event
            self._vy_reversal_frame = -999
            # Mark ball-phase COUNTED: must fall again before next count
            self._ball_phase = "COUNTED"
            self._consec_fall_frames = 0
            # Track session start
            if self.reps == 1:
                self._session_start_frame = frame_idx
            # Engage debounce lock until ball travels away or timeout
            self._hit_debounce_locked = True
            self._debounce_start_frame = frame_idx
            self._last_hit_ball_y = (ball_box[1] + ball_box[3] / 2) \
                if ball_box is not None else (
                    self.ghost.predict()[1] if self.ghost.active else None
                )
            # Build session momentum
            self._session_momentum = min(
                1.0, self._session_momentum + 0.20)
            return self.reps, self._all_time_max, "HIT!"

        # -- 11. Default state (with display hysteresis) --
        if ball_box is not None or self._tracking_hold > 0:
            return self.reps, self._all_time_max, "TRACKING"
        if self.ghost.active:
            return self.reps, self._all_time_max, "COASTING"
        return self.reps, self._all_time_max, "SEARCHING"


# ═════════════════════════════════════════════════════════════════════════════
#  Entry Point
# ═════════════════════════════════════════════════════════════════════════════

def run_juggling(video_path, output_path, progress_callback=None):
    """
    Full pipeline:
      Pass 0+1 – Combined: Collect pose AND ball tracks in a single video
                 decode pass (saves 30-40% processing time).
      Pass 2   – Impulse-based counting + render

    Returns (output_path, max_juggles).
    """
    utils = CommonUtils(app_mode="dribbling")
    model = utils.get_yolo()

    # ── Combined Pass 0+1: Pose + YOLO ball detection in one loop ──
    # The pose_extractor callback is invoked for each frame inside
    # precompute_ball_tracks, eliminating a separate video decode pass.
    def _extract_pose(frame):
        """Callback: extract MediaPipe pose from a BGR frame."""
        _, pose_obj = utils.get_pose_landmarks(frame)
        return pose_obj

    pose_per_frame = {}
    track_data, fps, w, h, pose_per_frame = precompute_ball_tracks(
        video_path, model, progress_callback,
        pose_per_frame=pose_per_frame,
        pose_extractor=_extract_pose,
    )

    # Free VRAM before the render pass
    if DEVICE == "cuda":
        torch.cuda.empty_cache()

    # ── Pass 2: Impulse-based counting + render ──
    cap = cv2.VideoCapture(video_path)
    total_frames = int(cap.get(cv2.CAP_PROP_FRAME_COUNT))
    out = utils.create_video_writer(output_path, fps, w, h)

    counter = JuggleCounter(fps, h, w, model=model)
    frame_idx = 0

    # ── Visual state buffers ──
    SIZE_SMOOTH_WINDOW = 10
    TRAIL_LENGTH       = 8
    size_history_w     = deque(maxlen=SIZE_SMOOTH_WINDOW)
    size_history_h     = deque(maxlen=SIZE_SMOOTH_WINDOW)
    trail_positions    = deque(maxlen=TRAIL_LENGTH)   # list of (cx, cy)

    # Shockwave parameters
    SHOCKWAVE_DURATION = int(fps * 0.40)  # ~400 ms ring expansion
    SHOCKWAVE_MAX_R    = int(max(w, h) * 0.06)

    from src.ball_processor import compute_interaction_zone

    while cap.isOpened():
        ret, frame = cap.read()
        if not ret:
            break

        ball_box = track_data.get(frame_idx)
        # Re-use cached pose when available; fall back to live detection
        pose_obj = pose_per_frame.get(frame_idx)
        if pose_obj is None:
            _, pose_obj = utils.get_pose_landmarks(frame)

        if pose_obj:
            utils.draw_skeleton(frame, pose_obj)

        reps, max_reps, state = counter.update(
            ball_box, pose_obj, frame_idx, h, w, frame=frame,
        )

        # ── 1. Interaction Zone Overlay (semi-transparent) ──────────
        zone = compute_interaction_zone(pose_obj, h, w, margin_ratio=0.30)
        if zone is not None:
            zx1, zy1, zx2, zy2 = map(int, zone)
            overlay_zone = frame.copy()
            cv2.rectangle(overlay_zone, (zx1, zy1), (zx2, zy2),
                          (255, 200, 50), -1)
            cv2.addWeighted(overlay_zone, 0.08, frame, 0.92, 0, frame)
            # Thin border
            cv2.rectangle(frame, (zx1, zy1), (zx2, zy2),
                          (255, 200, 50), 1, cv2.LINE_AA)

        # ── 2. Ball Drawing (center-anchored + size stabiliser + hero glow) ─
        if ball_box:
            bx_raw, by_raw, bw_raw, bh_raw = ball_box

            # --- Size Stabiliser (5-frame moving average) ---
            size_history_w.append(bw_raw)
            size_history_h.append(bh_raw)
            bw_s = int(sum(size_history_w) / len(size_history_w))
            bh_s = int(sum(size_history_h) / len(size_history_h))

            # Center-point anchoring: use One-Euro filtered center
            cx = int(bx_raw + bw_raw / 2)
            cy = int(by_raw + bh_raw / 2)

            # Stabilised box corners (from smoothed center + avg size)
            x1 = cx - bw_s // 2
            y1 = cy - bh_s // 2
            x2 = cx + bw_s // 2
            y2 = cy + bh_s // 2

            # --- Motion Trail (fading dots) ---
            trail_positions.append((cx, cy))
            for i, (tx, ty) in enumerate(trail_positions):
                progress = (i + 1) / len(trail_positions)
                radius = max(2, int(5 * progress))
                alpha_val = int(180 * progress)
                color = (0, alpha_val, 255)  # orange-to-yellow fade
                cv2.circle(frame, (tx, ty), radius, color, -1, cv2.LINE_AA)

            # --- Hero-Lock Glow (visible when tracker has high confidence) ---
            hero_conf = counter.hero_confidence
            if hero_conf > 0.5:
                glow_alpha = min(0.35, (hero_conf - 0.5) * 0.7)
                glow_r = int(max(bw_s, bh_s) * 0.7)
                overlay_glow = frame.copy()
                cv2.circle(overlay_glow, (cx, cy), glow_r,
                           (0, 220, 255), -1, cv2.LINE_AA)
                cv2.addWeighted(overlay_glow, glow_alpha,
                                frame, 1.0 - glow_alpha, 0, frame)

            # --- Corner Brackets (target-lock style) ---
            bracket_len = max(8, int(min(bw_s, bh_s) * 0.30))
            thickness = 2

            if state == "HIT!":
                bracket_color = (0, 255, 100)    # bright green on HIT
            elif hero_conf > 0.7:
                bracket_color = (0, 220, 255)    # warm gold = hero-locked
            else:
                bracket_color = (0, 255, 255)    # cyan-yellow default

            # Top-left
            cv2.line(frame, (x1, y1), (x1 + bracket_len, y1),
                     bracket_color, thickness, cv2.LINE_AA)
            cv2.line(frame, (x1, y1), (x1, y1 + bracket_len),
                     bracket_color, thickness, cv2.LINE_AA)
            # Top-right
            cv2.line(frame, (x2, y1), (x2 - bracket_len, y1),
                     bracket_color, thickness, cv2.LINE_AA)
            cv2.line(frame, (x2, y1), (x2, y1 + bracket_len),
                     bracket_color, thickness, cv2.LINE_AA)
            # Bottom-left
            cv2.line(frame, (x1, y2), (x1 + bracket_len, y2),
                     bracket_color, thickness, cv2.LINE_AA)
            cv2.line(frame, (x1, y2), (x1, y2 - bracket_len),
                     bracket_color, thickness, cv2.LINE_AA)
            # Bottom-right
            cv2.line(frame, (x2, y2), (x2 - bracket_len, y2),
                     bracket_color, thickness, cv2.LINE_AA)
            cv2.line(frame, (x2, y2), (x2, y2 - bracket_len),
                     bracket_color, thickness, cv2.LINE_AA)

            # Thin crosshair dot at center
            cv2.circle(frame, (cx, cy), 3, bracket_color, -1, cv2.LINE_AA)

        elif counter.ghost.active:
            # ── 3. Ghost Ball (dashed circle with fading opacity) ──
            gx, gy = counter.ghost.predict()
            gx, gy = int(gx), int(gy)
            if 0 <= gx < w and 0 <= gy < h:
                conf = max(0.05, min(counter.ghost.confidence, 1.0))
                ghost_alpha = conf * 0.6
                ghost_radius = 12
                ghost_color = (180, 140, 255)  # soft purple

                # Draw dashed circle via arcs
                num_dashes = 12
                angle_step = 360 / num_dashes
                for d in range(0, num_dashes, 2):
                    start_angle = int(d * angle_step)
                    end_angle   = int(start_angle + angle_step)
                    overlay_ghost = frame.copy()
                    cv2.ellipse(overlay_ghost, (gx, gy),
                                (ghost_radius, ghost_radius),
                                0, start_angle, end_angle,
                                ghost_color, 2, cv2.LINE_AA)
                    cv2.addWeighted(overlay_ghost, ghost_alpha,
                                    frame, 1 - ghost_alpha, 0, frame)

                # Confidence label
                conf_pct = int(conf * 100)
                cv2.putText(frame, f"{conf_pct}%",
                            (gx + ghost_radius + 4, gy + 4),
                            cv2.FONT_HERSHEY_SIMPLEX, 0.35,
                            ghost_color, 1, cv2.LINE_AA)
        else:
            # Ball lost – keep trail fading naturally
            trail_positions.clear()

        # ── 4. Shockwave Ring at Impact Position ──────────────────
        sw_age = counter._shockwave_age
        if (sw_age < SHOCKWAVE_DURATION
                and counter.last_impact_pos is not None):
            ix, iy = int(counter.last_impact_pos[0]), \
                     int(counter.last_impact_pos[1])
            t_ratio = sw_age / SHOCKWAVE_DURATION   # 0 → 1
            ring_r  = int(10 + (SHOCKWAVE_MAX_R - 10) * t_ratio)
            ring_alpha = 1.0 - t_ratio                # fade out
            ring_thick = max(1, int(3 * (1 - t_ratio)))
            ring_color = (0, 255, 100)                # green shockwave

            overlay_sw = frame.copy()
            cv2.circle(overlay_sw, (ix, iy), ring_r,
                       ring_color, ring_thick, cv2.LINE_AA)
            cv2.addWeighted(overlay_sw, ring_alpha * 0.7,
                            frame, 1.0 - ring_alpha * 0.7, 0, frame)

        # ── 5. HUD ─────────────────────────────────────────────────
        hud_color = (0, 165, 255)                            # orange default
        if state == "HIT!":   hud_color = (0, 255, 0)       # green
        elif state == "DROP":  hud_color = (0, 0, 255)       # red

        is_hit = (state == "HIT!")
        frame = utils.draw_modern_hud(
            frame, reps,
            f"MAX: {max_reps}",
            state,
            "JUGGLES",
            hud_color,
            glow=is_hit,
            start_label="BEST",
            end_label="STATE",
        )

        out.write(frame)
        if progress_callback and frame_idx % 10 == 0:
            progress_callback(frame_idx, total_frames, "Rendering Juggles...")

        frame_idx += 1

    cap.release()
    out.release()
    return output_path, counter._all_time_max