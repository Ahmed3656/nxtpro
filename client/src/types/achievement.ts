export interface Achievement {
  id: string;
  player_id: string;
  title: string;
  description: string;
  year: number;
  competition_level: 'local' | 'regional' | 'national' | 'international';
  evidence_url: string | null;
  verified: boolean;
}
