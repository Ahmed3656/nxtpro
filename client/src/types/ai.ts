/**
 * NxtPro AI API - request/response shapes (Integration Guide v1.5).
 * Base URL: https://api.nxtpro.ai - Authorization: Bearer (AI model API key).
 */

export type AiErrorCode = 401 | 422 | 503;

/** Pace - POST /api/pace/analyze */
export interface PaceAnalyzeResponse {
  average_speed_kmh: number;
  total_distance_covered: number;
}

/** Passing - POST /api/passing/analyze */
export interface PassingAnalyzeResponse {
  completed_passes: number;
  average_score: number;
}

/** Dribbling - POST /api/dribbling/slalom */
export interface DribblingSlalomResponse {
  count: number;
  frequency: number;
}

/** Dribbling - POST /api/dribbling/figure8 */
export interface DribblingFigure8Response {
  count: number;
  frequency: number;
}

export interface PhysicalHighKneesResponse {
  reps: number;
  frequency: number;
}

export interface PhysicalJumpResponse {
  time_in_air: number;
  jump_height: number;
}

/** Agility / hops (canonical) - POST /api/physical/agility */
export interface PhysicalAgilityResponse {
  reps: number;
  frequency: number;
  duration: number;
}

export interface PhysicalBurpeesResponse {
  reps: number;
  frequency: number;
}

export interface PhysicalArchetypeResponse {
  final_class: string;
  average_width: number;
}
