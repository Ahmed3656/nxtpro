import type {
  Event,
  EventListResponse,
  EventRegistration,
  EventScheduleItem,
  EventStatus,
  EventType,
  EventVenue,
} from '@/types';

import type { ApiRequest } from './core';

type EventQueryParams = {
  status?: EventStatus;
  eventType?: EventType;
  search?: string;
  city?: string;
  country?: string;
  limit?: number;
  offset?: number;
  token?: string;
};

type VenueQueryParams = {
  search?: string;
  city?: string;
  country?: string;
  limit?: number;
  offset?: number;
  token?: string;
};

type ApiObject = Record<string, unknown>;

const isObject = (value: unknown): value is ApiObject => value != null && typeof value === 'object';

const asString = (value: unknown, fallback = '') => (typeof value === 'string' ? value : fallback);

const asNullableString = (value: unknown): string | null => (typeof value === 'string' ? value : null);

const asNumber = (value: unknown, fallback = 0) => {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
};

const asStringArray = (value: unknown): string[] => (Array.isArray(value) ? value.filter((item): item is string => typeof item === 'string') : []);

const asSchedule = (value: unknown): EventScheduleItem[] => {
  if (!Array.isArray(value)) return [];

  return value
    .map((item, index) => {
      if (typeof item === 'string') {
        return { day: `Item ${index + 1}`, events: item };
      }

      if (!isObject(item)) return null;

      const day = asString(item.day, asString(item.title, `Item ${index + 1}`));
      const events = asString(item.events, asString(item.description, asString(item.name)));

      if (!events) return null;

      return { day, events };
    })
    .filter((item): item is EventScheduleItem => item != null);
};

const buildQuery = (params?: EventQueryParams | VenueQueryParams) => {
  const sp = new URLSearchParams();
  if (params?.search) sp.set('search', params.search);
  if (params?.city) sp.set('city', params.city);
  if (params?.country) sp.set('country', params.country);
  if (params?.limit != null) sp.set('limit', String(params.limit));
  if (params?.offset != null) sp.set('offset', String(params.offset));
  if ('status' in (params ?? {}) && params?.status) sp.set('status', params.status);
  if ('eventType' in (params ?? {}) && params?.eventType) sp.set('eventType', params.eventType);

  const query = sp.toString();
  return query ? `?${query}` : '';
};

const extractList = (payload: unknown): { data: unknown[]; total?: number } => {
  if (Array.isArray(payload)) {
    return { data: payload };
  }

  if (isObject(payload) && Array.isArray(payload.data)) {
    return {
      data: payload.data,
      total: asNumber(payload.total, payload.data.length),
    };
  }

  return { data: [] };
};

export const mapVenue = (raw: unknown): EventVenue | null => {
  if (!isObject(raw)) return null;

  return {
    id: asString(raw.id),
    name: asString(raw.name, 'Venue TBA'),
    address: asString(raw.address),
    city: asString(raw.city),
    country: asString(raw.country),
    capacity: raw.capacity == null ? null : asNumber(raw.capacity),
    contact_phone: asNullableString(raw.contactPhone ?? raw.contact_phone),
    contact_email: asNullableString(raw.contactEmail ?? raw.contact_email),
    images: asStringArray(raw.images),
  };
};

const mapRegistration = (raw: unknown): EventRegistration | null => {
  if (!isObject(raw)) return null;

  const player = isObject(raw.player) ? raw.player : null;
  const user = player && isObject(player.user) ? player.user : null;

  return {
    id: asString(raw.id),
    status: asString(raw.status, 'pending') as EventRegistration['status'],
    registered_at: asString(raw.registeredAt ?? raw.registered_at),
    cancelled: Boolean(raw.cancelled),
    attended: Boolean(raw.attended),
    player: player
      ? {
          user_id: asNullableString(player.userId ?? player.user_id) ?? undefined,
          user: user
            ? {
                id: asString(user.id),
                email: asString(user.email),
              }
            : undefined,
        }
      : null,
  };
};

export const mapEvent = (raw: unknown): Event => {
  const source = isObject(raw) ? raw : {};
  const venue = mapVenue(source.venue);
  const organizer = isObject(source.organizer) ? source.organizer : null;
  const approvedBy = isObject(source.approvedBy ?? source.approved_by) ? (source.approvedBy ?? source.approved_by) : null;

  return {
    id: asString(source.id),
    title: asString(source.title, 'Untitled Event'),
    description: asString(source.description),
    event_type: asString(source.eventType ?? source.event_type, 'tournament') as EventType,
    status: asString(source.status, 'pending_approval') as EventStatus,
    venue_id: asNullableString(source.venueId ?? source.venue_id) ?? venue?.id ?? null,
    venue,
    start_date: asString(source.startDate ?? source.start_date),
    end_date: asString(source.endDate ?? source.end_date),
    start_time: asString(source.startTime ?? source.start_time),
    end_time: asNullableString(source.endTime ?? source.end_time),
    organizer_id:
      asNullableString(source.organizerId ?? source.organizer_id) ??
      (organizer ? asString(organizer.id) : ''),
    organizer_type: asString(source.organizerType ?? source.organizer_type, 'scout') as Event['organizer_type'],
    positions_targeted: asStringArray(source.positionsTargeted ?? source.positions_targeted),
    tags: asStringArray(source.tags),
    max_participants: asNumber(source.maxParticipants ?? source.max_participants),
    participant_count: asNumber(source.participantCount ?? source.participant_count),
    registration_deadline: asNullableString(source.registrationDeadline ?? source.registration_deadline),
    entry_fee: source.entryFee == null && source.entry_fee == null ? null : asNumber(source.entryFee ?? source.entry_fee),
    schedule: asSchedule(source.schedule),
    prizes: asStringArray(source.prizes),
    requirements: asStringArray(source.requirements),
    cover_image_url: asNullableString(source.coverImageUrl ?? source.cover_image_url),
    approved_by: approvedBy ? asString(approvedBy.id) : asNullableString(source.approvedBy ?? source.approved_by),
    approved_at: asNullableString(source.approvedAt ?? source.approved_at),
    created_at: asString(source.createdAt ?? source.created_at),
    updated_at: asString(source.updatedAt ?? source.updated_at),
    registrations: Array.isArray(source.registrations)
      ? source.registrations.map(mapRegistration).filter((item): item is EventRegistration => item != null)
      : undefined,
    organizer: organizer
      ? {
          id: asString(organizer.id),
          email: asString(organizer.email),
          phone: asNullableString(organizer.phone),
          name: asString(organizer.name, asString(organizer.email, 'Organizer')),
        }
      : null,
  };
};

export function createEventsApi(request: ApiRequest) {
  return {
    async ongoing(params?: Omit<EventQueryParams, 'status' | 'offset'>): Promise<Event[]> {
      const payload = await request<unknown>(`/events/ongoing${buildQuery(params)}`, {
        method: 'GET',
        token: params?.token,
      });

      return extractList(payload).data.map(mapEvent);
    },

    async list(params?: EventQueryParams): Promise<EventListResponse> {
      const payload = await request<unknown>(`/events${buildQuery(params)}`, {
        method: 'GET',
        token: params?.token,
      });
      const { data, total } = extractList(payload);

      return {
        data: data.map(mapEvent),
        total,
      };
    },

    async getById(eventId: string, token?: string): Promise<Event> {
      const payload = await request<unknown>(`/events/${eventId}`, {
        method: 'GET',
        token,
      });

      return mapEvent(payload);
    },

    register(eventId: string, token?: string): Promise<EventRegistration> {
      return request<unknown>(`/events/${eventId}/register`, {
        method: 'POST',
        token,
      }).then((payload) => mapRegistration(payload) ?? Promise.reject(new Error('Invalid registration response')));
    },

    async listRegistrations(eventId: string, token?: string): Promise<EventRegistration[]> {
      const payload = await request<unknown>(`/events/${eventId}/registrations`, {
        method: 'GET',
        token,
      });

      return extractList(payload)
        .data.map(mapRegistration)
        .filter((item): item is EventRegistration => item != null);
    },

    async cancelRegistration(registrationId: string, token?: string): Promise<EventRegistration> {
      const payload = await request<unknown>(`/events/registrations/${registrationId}`, {
        method: 'DELETE',
        token,
      });
      const registration = isObject(payload) && 'registration' in payload ? payload.registration : payload;
      const mapped = mapRegistration(registration);

      if (!mapped) {
        throw new Error('Invalid cancellation response');
      }

      return mapped;
    },

    async listVenues(params?: VenueQueryParams): Promise<{ data: EventVenue[]; total?: number }> {
      const payload = await request<unknown>(`/venues${buildQuery(params)}`, {
        method: 'GET',
        token: params?.token,
      });
      const { data, total } = extractList(payload);

      return {
        data: data.map(mapVenue).filter((item): item is EventVenue => item != null),
        total,
      };
    },

    async getVenueById(venueId: string, token?: string): Promise<EventVenue> {
      const venue = mapVenue(
        await request<unknown>(`/venues/${venueId}`, {
          method: 'GET',
          token,
        }),
      );

      if (!venue) {
        throw new Error('Invalid venue response');
      }

      return venue;
    },
  };
}
