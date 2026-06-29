import { createAuthApi } from './api/auth';
import { createAdminApi } from './api/admin';
import { createAiApi } from './api/ai';
import { createChatsApi } from './api/chats';
import { createConnectionsApi } from './api/connections';
import { API_BASE, request, requestFormData } from './api/core';
import { createEventsApi } from './api/events';
import { createMediaApi } from './api/media';
import { createNotificationsApi } from './api/notifications';
import { createPlayersApi } from './api/players';
import { createProfileMediaApi } from './api/profileMedia';
import { createPostsApi } from './api/posts';
import { createScoutsApi } from './api/scouts';
import { createVideosApi } from './api/videos';

export const api = {
  baseUrl: API_BASE,
  request,
  admin: createAdminApi(request),
  ai: createAiApi(request),
  auth: createAuthApi(request),
  videos: createVideosApi(request),
  players: createPlayersApi(request),
  chats: createChatsApi(request),
  connections: createConnectionsApi(request),
  posts: createPostsApi(request),
  media: createMediaApi(requestFormData),
  profileMedia: createProfileMediaApi(request),
  notifications: createNotificationsApi(request),
  events: createEventsApi(request),
  scouts: createScoutsApi(request),
};
