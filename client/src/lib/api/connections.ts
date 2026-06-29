import type {
  ConnectableRole,
  ConnectionsList,
  ConnectionUiState,
  PlayerPlayerConnection,
  PlayerScoutConnection,
} from '@/types';

import type { ApiRequest } from './core';

type RespondConnectionBody = {
  status: 'accepted' | 'rejected';
};

function emptyConnections(): ConnectionsList {
  return { player_scout: [], player_player: [] };
}

export function findPlayerScoutConnection(
  connections: ConnectionsList | null | undefined,
  playerId: string,
  scoutId: string,
): PlayerScoutConnection | undefined {
  return connections?.player_scout.find((connection) => connection.player_id === playerId && connection.scout_id === scoutId);
}

export function findPlayerPlayerConnection(
  connections: ConnectionsList | null | undefined,
  firstPlayerId: string,
  secondPlayerId: string,
): PlayerPlayerConnection | undefined {
  return connections?.player_player.find(
    (connection) =>
      (connection.requester_id === firstPlayerId && connection.addressee_id === secondPlayerId) ||
      (connection.requester_id === secondPlayerId && connection.addressee_id === firstPlayerId),
  );
}

export function getConnectionUiState(params: {
  connections: ConnectionsList | null | undefined;
  currentUserId?: string | null;
  currentUserRole?: string | null;
  targetUserId?: string | null;
  targetRole?: string | null;
}): ConnectionUiState {
  const currentUserId = params.currentUserId?.trim();
  const targetUserId = params.targetUserId?.trim();
  const currentRole = params.currentUserRole === 'player' || params.currentUserRole === 'scout' ? params.currentUserRole : null;
  const targetRole = params.targetRole === 'player' || params.targetRole === 'scout' ? params.targetRole : null;

  if (!currentUserId || !targetUserId || !currentRole || !targetRole) return 'unavailable';
  if (currentUserId === targetUserId) return 'own';

  if (currentRole === 'scout' && targetRole === 'player') {
    const connection = findPlayerScoutConnection(params.connections, targetUserId, currentUserId);
    if (!connection) return 'none';
    if (connection.status === 'accepted') return 'connected';
    if (connection.status === 'pending') return connection.initiated_by === 'scout' ? 'requested' : 'pending';
    return 'unavailable';
  }

  if (currentRole === 'player' && targetRole === 'scout') {
    const connection = findPlayerScoutConnection(params.connections, currentUserId, targetUserId);
    if (!connection) return 'none';
    if (connection.status === 'accepted') return 'connected';
    if (connection.status === 'pending') return connection.initiated_by === 'player' ? 'requested' : 'pending';
    return 'unavailable';
  }

  if (currentRole === 'player' && targetRole === 'player') {
    const connection = findPlayerPlayerConnection(params.connections, currentUserId, targetUserId);
    if (!connection) return 'none';
    if (connection.status === 'accepted') return 'connected';
    if (connection.status === 'pending') return connection.requester_id === currentUserId ? 'requested' : 'pending';
    return 'unavailable';
  }

  return 'unavailable';
}

export function connectionLabel(state: ConnectionUiState): string {
  switch (state) {
    case 'none':
      return 'Connect';
    case 'requested':
      return 'Requested';
    case 'pending':
      return 'Pending';
    case 'connected':
      return 'Connected';
    default:
      return 'Unavailable';
  }
}

export function createConnectionsApi(request: ApiRequest) {
  return {
    async list(token: string): Promise<ConnectionsList> {
      const payload = await request<Partial<ConnectionsList>>('/connections', {
        method: 'GET',
        token,
      });

      return {
        ...emptyConnections(),
        ...payload,
        player_scout: payload.player_scout ?? [],
        player_player: payload.player_player ?? [],
      };
    },
    connectPlayerToScout(token: string, scoutId: string) {
      return request<PlayerScoutConnection>(`/player/scout/${scoutId}/connect`, {
        method: 'POST',
        token,
      });
    },
    connectScoutToPlayer(token: string, playerId: string) {
      return request<PlayerScoutConnection>(`/scout/player/${playerId}/connect`, {
        method: 'POST',
        token,
      });
    },
    connectPlayerToPlayer(token: string, playerId: string) {
      return request<PlayerPlayerConnection>(`/player/player/${playerId}/connect`, {
        method: 'POST',
        token,
      });
    },
    connect(token: string, currentRole: ConnectableRole, targetRole: ConnectableRole, targetUserId: string) {
      if (currentRole === 'player' && targetRole === 'scout') {
        return request<PlayerScoutConnection>(`/player/scout/${targetUserId}/connect`, {
          method: 'POST',
          token,
        });
      }

      if (currentRole === 'scout' && targetRole === 'player') {
        return request<PlayerScoutConnection>(`/scout/player/${targetUserId}/connect`, {
          method: 'POST',
          token,
        });
      }

      if (currentRole === 'player' && targetRole === 'player') {
        return request<PlayerPlayerConnection>(`/player/player/${targetUserId}/connect`, {
          method: 'POST',
          token,
        });
      }

      throw new Error('Connection is unavailable for these roles');
    },
    respond(token: string, connectionId: string, body: RespondConnectionBody) {
      return request<PlayerScoutConnection>(`/connection/${connectionId}/respond`, {
        method: 'PATCH',
        token,
        body: JSON.stringify(body),
      });
    },
    respondPlayerConnection(token: string, connectionId: string, body: RespondConnectionBody) {
      return request<PlayerPlayerConnection>(`/player-connection/${connectionId}/respond`, {
        method: 'PATCH',
        token,
        body: JSON.stringify(body),
      });
    },
  };
}
