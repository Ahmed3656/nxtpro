import type { ApiRequest } from './core';

export type SkillScoringMediaInput = {
  url: string;
  mimeType?: string;
  fileName?: string;
  sizeBytes?: number;
};

export type SkillScoringSubmitBody = {
  skill: string;
  media: Record<string, SkillScoringMediaInput>;
  heightCm?: number;
};

export type SkillScoringSubmitResponse =
  | {
      supported: true;
      scoringJobId: string;
      jobId: string;
      status: 'queued' | 'processing' | 'completed' | 'failed';
      skillKey: string;
      displayName: string;
    }
  | {
      supported: false;
      code: 'SKILL_NOT_SUPPORTED';
      message: string;
      skill: string;
      supportedSkills: unknown[];
    };

export type SkillScoringJob = {
  id: string;
  playerId?: string;
  player_id?: string;
  requestedBy?: string;
  requested_by?: string;
  queueJobId?: string | null;
  queue_job_id?: string | null;
  skillKey?: string;
  skill_key?: string;
  displayName?: string;
  display_name?: string;
  profileSkillKey?: string;
  profile_skill_key?: string;
  status: 'queued' | 'processing' | 'completed' | 'failed';
  score?: number | string | null;
  confidence?: number | string | null;
  summary?: string | null;
  failureReason?: string | null;
  failure_reason?: string | null;
};

export function createAiApi(request: ApiRequest) {
  return {
    submitSkillScoring(token: string, body: SkillScoringSubmitBody) {
      return request<SkillScoringSubmitResponse>('/ai/skills/score', {
        method: 'POST',
        token,
        body: JSON.stringify(body),
      });
    },
    getSkillScoringJob(token: string, jobId: string) {
      return request<SkillScoringJob>(`/ai/skills/jobs/${jobId}`, {
        method: 'GET',
        token,
      });
    },
    listSkillScoringJobs(token: string, limit?: number) {
      const q = limit == null ? '' : `?limit=${encodeURIComponent(String(limit))}`;
      return request<SkillScoringJob[]>(`/ai/skills/jobs${q}`, {
        method: 'GET',
        token,
      });
    },
    supportedSkills(token: string) {
      return request<{ supportedSkills: unknown[] }>('/ai/skills/support', {
        method: 'GET',
        token,
      });
    },
    recommendations(token: string, k = 10) {
      return request<unknown>(`/ai/recommendations?k=${encodeURIComponent(String(k))}`, {
        method: 'GET',
        token,
      });
    },
  };
}
