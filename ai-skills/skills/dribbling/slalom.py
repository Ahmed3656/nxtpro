import cv2
import numpy as np
from src.utils import CommonUtils

# ----------------------------------------------------------
# GPU ACCELERATION HELPERS
# ----------------------------------------------------------
_USE_CUDA = hasattr(cv2, 'cuda') and cv2.cuda.getCudaEnabledDeviceCount() > 0

if _USE_CUDA:
    _cuda_farneback = cv2.cuda.FarnebackOpticalFlow_create(
        numLevels=3, pyrScale=0.5, winSize=15,
        numIters=3, polyN=5, polySigma=1.2, flags=0,
    )
    _gauss_filter = cv2.cuda.createGaussianFilter(
        cv2.CV_32FC2, cv2.CV_32FC2, (9, 9), 0,
    )
    print("[Slalom] CUDA optical-flow enabled")
else:
    _cuda_farneback = None
    _gauss_filter = None
    print("[Slalom] CUDA not available — using CPU optical-flow")


def _gpu_gray_resize(frame, width, height):
    """Resize and convert to grayscale on GPU when available."""
    if not _USE_CUDA:
        gray = cv2.cvtColor(frame, cv2.COLOR_BGR2GRAY)
        return cv2.resize(gray, (width, height), interpolation=cv2.INTER_AREA)

    try:
        gpu_frame = cv2.cuda_GpuMat()
        gpu_frame.upload(frame)

        gpu_small = cv2.cuda.resize(
            gpu_frame,
            (width, height),
            interpolation=cv2.INTER_AREA,
        )

        if len(frame.shape) == 3 and frame.shape[2] == 3:
            gpu_gray = cv2.cuda.cvtColor(gpu_small, cv2.COLOR_BGR2GRAY)
        else:
            gpu_gray = gpu_small

        return gpu_gray.download()
    except cv2.error:
        gray = cv2.cvtColor(frame, cv2.COLOR_BGR2GRAY)
        return cv2.resize(gray, (width, height), interpolation=cv2.INTER_AREA)


def _calc_optical_flow(prev_gray, gray):
    """Compute dense Farneback flow on GPU if available, else CPU."""
    if _USE_CUDA:
        try:
            gpu_prev = cv2.cuda_GpuMat()
            gpu_curr = cv2.cuda_GpuMat()
            gpu_prev.upload(prev_gray)
            gpu_curr.upload(gray)

            gpu_flow = _cuda_farneback.calc(gpu_prev, gpu_curr, None)
            gpu_flow = _gauss_filter.apply(gpu_flow)
            return gpu_flow.download()
        except cv2.error:
            pass
    else:
        pass

    flow = cv2.calcOpticalFlowFarneback(
        prev_gray, gray, None, 0.5, 3, 15, 3, 5, 1.2, 0
    )
    return cv2.GaussianBlur(flow, (9, 9), 0)


def _estimate_camera_shift(prev_gray, gray, top_ratio=0.72):
    """Estimate small camera translation from the static upper frame region."""
    h = prev_gray.shape[0]
    cut = max(20, int(h * top_ratio))
    prev_roi = prev_gray[:cut, :].astype(np.float32)
    curr_roi = gray[:cut, :].astype(np.float32)

    if prev_roi.size == 0 or curr_roi.size == 0:
        return 0.0, 0.0, 0.0

    window = cv2.createHanningWindow((prev_roi.shape[1], prev_roi.shape[0]), cv2.CV_32F)
    try:
        (shift_x, shift_y), response = cv2.phaseCorrelate(prev_roi, curr_roi, window)
    except cv2.error:
        return 0.0, 0.0, 0.0

    if not np.isfinite(shift_x) or not np.isfinite(shift_y):
        return 0.0, 0.0, 0.0

    return float(shift_x), float(shift_y), float(response)


def _select_evenly_spaced(peaks, strengths, expected_count, width):
    """Pick the subset of peaks that best matches an evenly spaced cone line."""
    if len(peaks) <= expected_count:
        return sorted(peaks)

    x = np.asarray(peaks, dtype=np.float32)
    s = np.asarray(strengths, dtype=np.float32)
    n = len(x)

    tol = width * 0.07
    best_score = -1e18
    best_idxs = None

    for i in range(n - 1):
        for j in range(i + 1, n):
            span = x[j] - x[i]
            if span < width * 0.20:
                continue

            step = span / float(expected_count - 1)
            if step < width * 0.04:
                continue

            idxs = [i]
            score = float(s[i] + s[j])
            used = {i, j}
            valid = True

            for k in range(1, expected_count - 1):
                target = x[i] + k * step

                best_local = -1
                best_dist = 1e18
                for m in range(i + 1, j):
                    if m in used:
                        continue
                    dist = abs(x[m] - target)
                    if dist < best_dist:
                        best_dist = dist
                        best_local = m

                if best_local < 0 or best_dist > tol:
                    valid = False
                    break

                idxs.append(best_local)
                used.add(best_local)
                score += float(s[best_local] - 1.6 * best_dist)

            if not valid:
                continue

            idxs.append(j)
            idxs = sorted(idxs)

            spacing = np.diff(x[idxs])
            score -= float(np.std(spacing) * 2.0)

            if score > best_score:
                best_score = score
                best_idxs = idxs

    if best_idxs is None:
        order = np.argsort(-s)[:expected_count]
        return sorted(int(x[idx]) for idx in order)

    return sorted(int(x[idx]) for idx in best_idxs)


# ----------------------------------------------------------
# DETECT CONES
# ----------------------------------------------------------
def _detect_cones_scanline(frame, expected_count=6):

    h, w = frame.shape[:2]

    gray = cv2.cvtColor(frame, cv2.COLOR_BGR2GRAY)

    # Analyze a low field strip where cones usually sit, not the full frame.
    y0 = int(h * 0.62)
    y1 = int(h * 0.86)
    strip = gray[y0:y1, :]

    blur = cv2.GaussianBlur(strip, (5, 5), 0)
    sobel_x = cv2.Sobel(blur, cv2.CV_32F, 1, 0, ksize=3)
    edge = np.abs(sobel_x)

    profile = np.mean(edge, axis=0)
    profile = cv2.GaussianBlur(profile.reshape(1, -1), (1, 31), 0).flatten()

    if profile.size == 0:
        return []

    threshold = float(np.percentile(profile, 88))
    is_peak = np.zeros_like(profile, dtype=bool)
    is_peak[1:-1] = (
        (profile[1:-1] > threshold)
        & (profile[1:-1] >= profile[:-2])
        & (profile[1:-1] >= profile[2:])
    )

    peak_idx = np.where(is_peak)[0].tolist()
    if not peak_idx:
        return []

    # Non-max suppression to reduce dense clusters from background fences.
    nms_gap = max(8, int(w * 0.018))
    kept = []
    for p in peak_idx:
        if not kept or p - kept[-1] > nms_gap:
            kept.append(p)
        elif profile[p] > profile[kept[-1]]:
            kept[-1] = p

    # Merge close double-edge responses into one cone-center candidate.
    pair_gap = max(10, int(w * 0.045))
    merged = []
    merged_strength = []
    i = 0
    while i < len(kept):
        if i + 1 < len(kept) and (kept[i + 1] - kept[i]) <= pair_gap:
            p0, p1 = kept[i], kept[i + 1]
            s0, s1 = profile[p0], profile[p1]
            center = int(round((p0 * s0 + p1 * s1) / (s0 + s1 + 1e-6)))
            merged.append(center)
            merged_strength.append(float(s0 + s1))
            i += 2
        else:
            p0 = kept[i]
            merged.append(int(p0))
            merged_strength.append(float(profile[p0]))
            i += 1

    if len(merged) <= expected_count:
        return sorted(merged)

    selected = _select_evenly_spaced(merged, merged_strength, expected_count, w)
    return selected


def _detect_cones_color(frame, expected_count=6):
    """Detect cone centers from color blobs near the turf line."""
    h, w = frame.shape[:2]
    y0 = int(h * 0.60)
    roi = frame[y0:, :]
    hsv = cv2.cvtColor(roi, cv2.COLOR_BGR2HSV)

    kernel = np.ones((3, 3), np.uint8)
    ground_min_y = int(h * 0.67)

    # Detect pink cones first (main cone color), then allow green/yellow as filler.
    mask_pink = cv2.inRange(hsv, (132, 70, 55), (179, 255, 255))
    mask_green = cv2.inRange(hsv, (35, 45, 45), (95, 255, 255))
    mask_yellow = cv2.inRange(hsv, (18, 70, 70), (42, 255, 255))
    mask_other = cv2.bitwise_or(mask_green, mask_yellow)

    mask_pink = cv2.morphologyEx(mask_pink, cv2.MORPH_OPEN, kernel, iterations=1)
    mask_pink = cv2.morphologyEx(mask_pink, cv2.MORPH_CLOSE, kernel, iterations=2)
    mask_other = cv2.morphologyEx(mask_other, cv2.MORPH_OPEN, kernel, iterations=1)
    mask_other = cv2.morphologyEx(mask_other, cv2.MORPH_CLOSE, kernel, iterations=2)

    candidates = []
    roi_area = float(roi.shape[0] * roi.shape[1])
    min_area = max(28.0, roi_area * 0.00002)
    max_area = roi_area * 0.010

    def collect(mask, color_group, color_boost):
        contours, _ = cv2.findContours(mask, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE)
        for c in contours:
            area = float(cv2.contourArea(c))
            if area < min_area or area > max_area:
                continue

            x, y, wc, hc = cv2.boundingRect(c)
            if wc <= 1 or hc <= 1:
                continue

            aspect = hc / float(wc)
            if aspect < 0.7 or aspect > 3.8:
                continue

            by = int(y + hc + y0)
            if by < ground_min_y:
                continue

            fill_ratio = area / float(wc * hc + 1e-6)
            if fill_ratio < 0.18:
                continue

            # Prefer saturated blobs and near-ground markers.
            patch = hsv[y:y + hc, x:x + wc]
            sat_mean = float(np.mean(patch[..., 1])) if patch.size else 0.0
            cx = int(x + wc / 2)
            ground_bonus = 1.0 + 0.35 * ((by - ground_min_y) / max(1.0, h - ground_min_y))
            score = area * (1.0 + 0.30 * fill_ratio) * (0.85 + sat_mean / 255.0) * color_boost * ground_bonus
            candidates.append((cx, by, float(score), color_group))

    collect(mask_pink, "pink", 1.25)
    collect(mask_other, "other", 0.95)

    if not candidates:
        return []

    pink_bottoms = [p[1] for p in candidates if p[3] == "pink"]
    if len(pink_bottoms) >= 2:
        baseline_y = float(np.median(np.asarray(pink_bottoms, dtype=np.float32)))
    else:
        baseline_y = float(np.median(np.asarray([p[1] for p in candidates], dtype=np.float32)))

    y_tol = max(14, int(h * 0.05))
    aligned = [p for p in candidates if abs(p[1] - baseline_y) <= y_tol]
    if not aligned:
        aligned = sorted(candidates, key=lambda p: abs(p[1] - baseline_y))[:max(expected_count, 1)]

    # Keep strongest marker if multiple candidates are very close in x.
    aligned.sort(key=lambda p: p[0])
    x_merge_gap = max(10, int(w * 0.018))
    merged = []
    for item in aligned:
        if not merged or item[0] - merged[-1][0] > x_merge_gap:
            merged.append(item)
        elif item[2] > merged[-1][2]:
            merged[-1] = item

    pink = [m for m in merged if m[3] == "pink"]
    other = [m for m in merged if m[3] != "pink"]

    selected = sorted(pink, key=lambda p: -p[2])[:expected_count]
    if len(selected) < expected_count:
        need = expected_count - len(selected)
        other_sorted = sorted(other, key=lambda p: (-p[2], abs(p[1] - baseline_y)))
        selected.extend(other_sorted[:need])

    if len(selected) > expected_count:
        sx = [int(p[0]) for p in selected]
        ss = [float(p[2]) for p in selected]
        picked_x = set(_select_evenly_spaced(sx, ss, expected_count, w))
        selected = [p for p in selected if int(p[0]) in picked_x]

    selected.sort(key=lambda p: p[0])
    return [(int(cx), int(by)) for cx, by, _, _ in selected]


def detect_cones(frame, expected_count=6):
    """Return cone markers as list of (x, y) sorted left-to-right."""
    h, _ = frame.shape[:2]

    color_markers = _detect_cones_color(frame, expected_count)
    if len(color_markers) >= max(4, expected_count - 2):
        if len(color_markers) < expected_count:
            # Fill missing cones from scanline x while preserving detected y baseline.
            scan_x = _detect_cones_scanline(frame, expected_count)
            base_y = int(np.median(np.asarray([p[1] for p in color_markers], dtype=np.float32)))
            merged = list(color_markers)
            for sx in scan_x:
                if any(abs(sx - cx) <= max(10, int(frame.shape[1] * 0.02)) for cx, _ in merged):
                    continue
                merged.append((int(sx), int(base_y)))
                if len(merged) >= expected_count:
                    break
            color_markers = merged

        if len(color_markers) > expected_count:
            xs = [int(p[0]) for p in color_markers]
            strengths = [1.0 for _ in color_markers]
            keep_x = set(_select_evenly_spaced(xs, strengths, expected_count, frame.shape[1]))
            color_markers = [p for p in color_markers if int(p[0]) in keep_x]

        color_markers.sort(key=lambda p: p[0])
        return color_markers[:expected_count]

    scan_x = _detect_cones_scanline(frame, expected_count)
    baseline_y = int(h * 0.78)
    return [(int(x), baseline_y) for x in scan_x]


# ----------------------------------------------------------
# MAIN SLALOM FUNCTION
# ----------------------------------------------------------
def run_slalom(video_path, output_path, model=None, progress_callback=None):

    utils = CommonUtils(app_mode="dribbling")

    cap = cv2.VideoCapture(video_path)

    total_frames = int(cap.get(cv2.CAP_PROP_FRAME_COUNT))
    fps = cap.get(cv2.CAP_PROP_FPS)

    ret, first_frame = cap.read()

    if not ret:
        raise RuntimeError("Could not read video")

    h, w = first_frame.shape[:2]

    # Process the motion on a smaller frame to keep the GPU path fast.
    flow_scale = 0.55 if _USE_CUDA else 0.45
    proc_w = max(160, int(w * flow_scale))
    proc_h = max(90, int(h * flow_scale))

    cone_markers = detect_cones(first_frame)
    cone_positions = [x for x, _ in cone_markers]
    base_cone_markers = list(cone_markers)

    print("Detected cones:", cone_markers)

    prev_gray = _gpu_gray_resize(first_frame, proc_w, proc_h)

    out = utils.create_video_writer(output_path, fps, w, h)

    cone_passes = 0
    prev_player_x = None

    cone_cooldowns = [0 for _ in cone_positions]
    cone_last_side = [0 for _ in cone_positions]

    frame_idx = 0
    prev_cx = None
    alpha = 0.2
    camera_offset_x = 0.0
    camera_offset_y = 0.0

    crossing_margin = max(6, int(w * 0.010))

    while True:

        ret, frame = cap.read()

        if not ret:
            break

        gray = _gpu_gray_resize(frame, proc_w, proc_h)

        shift_x, shift_y, shift_response = _estimate_camera_shift(prev_gray, gray)
        if shift_response > 0.05:
            # phaseCorrelate returns the motion needed to align prev -> current.
            # Add that translation to the original cone coordinates so the overlay follows the camera.
            camera_offset_x += shift_x * (w / float(proc_w))
            camera_offset_y += shift_y * (h / float(proc_h))

        current_cone_markers = []
        for base_x, base_y in base_cone_markers:
            shifted_x = int(np.clip(round(base_x + camera_offset_x), 0, w - 1))
            shifted_y = int(np.clip(round(base_y + camera_offset_y), int(h * 0.58), int(h - 1)))
            current_cone_markers.append((shifted_x, shifted_y))

        cone_positions = [x for x, _ in current_cone_markers]

        flow = _calc_optical_flow(prev_gray, gray)

        # Focus the motion statistics on the lower field region where the player moves.
        flow_roi = flow[int(proc_h * 0.30):, :]

        dx_cam = np.mean(flow_roi[..., 0])
        dy_cam = np.mean(flow_roi[..., 1])

        motion = np.sqrt(
            (flow_roi[..., 0] - dx_cam) ** 2 +
            (flow_roi[..., 1] - dy_cam) ** 2
        )

        motion_threshold = max(1.0, float(np.mean(motion) + 0.75 * np.std(motion)))
        motion_mask = (motion > motion_threshold).astype(np.uint8) * 255
        motion_mask = cv2.medianBlur(motion_mask, 5)

        contours, _ = cv2.findContours(
            motion_mask,
            cv2.RETR_EXTERNAL,
            cv2.CHAIN_APPROX_SIMPLE
        )

        min_contour_area = max(60, int(proc_w * proc_h * 0.00030))

        if not contours or cv2.contourArea(max(contours, key=cv2.contourArea)) < min_contour_area:
            relaxed_threshold = max(0.75, motion_threshold * 0.75)
            motion_mask = (motion > relaxed_threshold).astype(np.uint8) * 255
            motion_mask = cv2.medianBlur(motion_mask, 5)
            contours, _ = cv2.findContours(
                motion_mask,
                cv2.RETR_EXTERNAL,
                cv2.CHAIN_APPROX_SIMPLE
            )

        if contours:

            c = max(contours, key=cv2.contourArea)

            if cv2.contourArea(c) > min_contour_area:

                x, y, wc, hc = cv2.boundingRect(c)

                x = int(x * (w / float(proc_w)))
                y = int((y + int(proc_h * 0.30)) * (h / float(proc_h)))
                wc = int(wc * (w / float(proc_w)))
                hc = int(hc * (h / float(proc_h)))

                cx = x + wc / 2

                if prev_cx is not None:
                    cx = alpha * cx + (1 - alpha) * prev_cx

                cv2.rectangle(frame, (x, y), (x + wc, y + hc), (0, 255, 255), 2)

                if prev_player_x is not None:

                    for cone_idx, cone_x in enumerate(cone_positions):

                        if cone_cooldowns[cone_idx] > 0:
                            cone_cooldowns[cone_idx] -= 1
                            continue

                        curr_rel = cx - cone_x
                        curr_side = 1 if curr_rel > crossing_margin else (-1 if curr_rel < -crossing_margin else 0)

                        # Count when the player clearly settles on the opposite side of the cone line.
                        if cone_last_side[cone_idx] != 0 and curr_side != 0 and curr_side != cone_last_side[cone_idx]:
                            cone_passes += 1
                            cone_cooldowns[cone_idx] = int(fps * 0.55)

                        if curr_side != 0:
                            cone_last_side[cone_idx] = curr_side

                prev_player_x = cx
                prev_cx = cx

        prev_gray = gray

        # ---- Draw Cone Markers with Enhancement ----
        for i, (cone_x, cone_y) in enumerate(current_cone_markers):
            # Main cone circle (larger, glowing effect)
            draw_y = int(np.clip(cone_y, int(h * 0.58), int(h * 0.92)))
            cv2.circle(frame, (cone_x, draw_y), 16, (200, 50, 255), -1)
            cv2.circle(frame, (cone_x, draw_y), 18, (150, 30, 200), 2)
            
            # Cone number label
            cone_num = str(i + 1)
            text_size = cv2.getTextSize(cone_num, cv2.FONT_HERSHEY_SIMPLEX, 0.6, 2)[0]
            text_x = cone_x - text_size[0] // 2
            text_y = min(h - 10, draw_y + 28)
            cv2.putText(frame, cone_num, (text_x, text_y), cv2.FONT_HERSHEY_SIMPLEX, 0.6, (255, 255, 255), 2, cv2.LINE_AA)

        # ---- Calculate Stats ----
        if frame_idx > fps * 2:
            elapsed_time = frame_idx / fps
            cps = cone_passes / elapsed_time
        else:
            cps = 0

        # ---- Performance Rating (Stars) ----
        def get_performance_rating(cps):
            if cps < 0.5:
                return 1
            elif cps < 1.0:
                return 2
            elif cps < 1.5:
                return 3
            elif cps < 2.0:
                return 4
            else:
                return 5

        rating = get_performance_rating(cps)
        rating_color = (50, 255, 100) if rating >= 4 else ((255, 200, 50) if rating >= 3 else (255, 100, 100))

        frame = utils.draw_modern_hud(
            frame,
            f"P:{cone_passes}  D:{cone_passes * 2}  CPS:{cps:.2f}",
            "SLALOM ANALYSIS",
            "CONE CROSSING",
            "RUNNING",
            rating_color
        )
        
        # ---- Add Stars Rating Overlay ----
        star_x = 25
        star_y = int(h - 40)
        for i in range(5):
            star_color = rating_color if i < rating else (80, 80, 80)
            cv2.circle(frame, (star_x + i * 30, star_y), 8, star_color, -1)
            cv2.putText(frame, "*", (star_x + i * 30 - 4, star_y + 6), cv2.FONT_HERSHEY_SIMPLEX, 0.8, star_color, 2)

        out.write(frame)

        if progress_callback:
            progress_callback(frame_idx, total_frames, "Slalom Analysis")

        frame_idx += 1

    cap.release()
    out.release()

    return output_path, (cone_passes, cone_passes * 2, cps)