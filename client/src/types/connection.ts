import type { UserRole } from './user';

export type ConnectionStatus = 'pending' | 'accepted' | 'rejected' | 'blocked';
export type ConnectionInitiator = 'player' | 'scout';
export type ConnectionUiState =
  | 'none'
  | 'requested'
  | 'pending'
  | 'connected'
  | 'unavailable'
  | 'own';

export interface PlayerScoutConnection {
  id: string;
  player_id: string;
  scout_id: string;
  status: ConnectionStatus;
  initiated_by: ConnectionInitiator;
  requested_at: string;
  responded_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface PlayerPlayerConnection {
  id: string;
  requester_id: string;
  addressee_id: string;
  status: ConnectionStatus;
  requested_at: string;
  responded_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface ConnectionsList {
  player_scout: PlayerScoutConnection[];
  player_player: PlayerPlayerConnection[];
}

export type ConnectableRole = Extract<UserRole, 'player' | 'scout'>;
