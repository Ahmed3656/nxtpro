export type EventType = 'tournament' | 'trial' | 'workshop';
export type EventStatus = 'pending_approval' | 'approved' | 'rejected';
export type OrganizerType = 'scout' | 'admin';
export type EventRegistrationStatus = 'pending' | 'approved' | 'rejected';

export const TYPE_CONFIGS: Record<EventType, EventTypeConfig> = {
  tournament: {
    color: '#10b981',
    icon: 'trophy',
    label: 'Tournament',
  },
  trial: {
    color: '#f59e0b',
    icon: 'clipboard',
    label: 'Trial',
  },
  workshop: {
    color: '#8b5cf6',
    icon: 'school',
    label: 'Workshop',
  },
};

export interface Event {
  id: string;
  title: string;
  description: string;
  event_type: EventType;
  status: EventStatus;
  venue_id: string | null;
  venue: EventVenue | null;
  start_date: string;
  end_date: string;
  start_time?: string;
  end_time?: string | null;
  organizer_id: string;
  organizer_type: OrganizerType;
  positions_targeted: string[];
  tags: string[];
  max_participants: number;
  participant_count: number;
  registration_deadline: string | null;
  entry_fee: number | null;
  schedule: EventScheduleItem[];
  prizes: string[];
  requirements: string[];
  cover_image_url: string | null;
  approved_by: string | null;
  approved_at: string | null;
  created_at: string;
  updated_at: string;
  registrations?: EventRegistration[];
  organizer?: EventOrganizerSummary | null;
}

export interface EventTypeConfig {
  color: string;
  icon: string;
  label: string;
}

export interface EventVenue {
  id: string;
  name: string;
  address?: string;
  city: string;
  country: string;
  capacity?: number | null;
  contact_phone?: string | null;
  contact_email?: string | null;
  images?: string[];
}

export interface EventScheduleItem {
  day: string;
  events: string;
}

export interface EventOrganizerSummary {
  id: string;
  email?: string;
  phone?: string | null;
  name?: string;
}

export interface EventRegistration {
  id: string;
  status: EventRegistrationStatus;
  registered_at: string;
  cancelled: boolean;
  attended: boolean;
  player?: {
    user_id?: string;
    user?: {
      id: string;
      email?: string;
    };
  } | null;
}

export interface EventListResponse {
  data: Event[];
  total?: number;
}
