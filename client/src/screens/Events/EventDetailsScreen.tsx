import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { TYPE_CONFIGS } from '@/types';

import { useLocalSearchParams } from 'expo-router';

import { ErrorState } from '@/components';
import { useAuth } from '@/contexts/AuthContext';
import { useThemeColor } from '@/hooks/useThemeColor';
import { api } from '@/lib';

import {
  EventDetailsAbout,
  EventDetailsActions,
  EventDetailsCard,
  EventDetailsHeader,
  EventDetailsSkeleton,
  EventOrganizer,
  EventPrizes,
  EventQuickInfo,
  EventRequirements,
  EventSchedule,
} from './components';

import type { Event, EventRegistration } from '@/types';

interface EventDetailsScreenProps {
  eventId?: string;
}

const firstParam = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value);

const formatDate = (value?: string | null, options?: Intl.DateTimeFormatOptions) => {
  if (!value) return 'TBA';

  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return 'TBA';

  return date.toLocaleDateString('en-US', options ?? { month: 'long', day: 'numeric', year: 'numeric' });
};

const formatDateRange = (start?: string | null, end?: string | null) => {
  const startText = formatDate(start, { month: 'short', day: 'numeric' });
  const endText = formatDate(end, { month: 'short', day: 'numeric' });
  const year = start ? new Date(start).getFullYear() : '';

  if (!start || start === end) {
    return year ? `${startText}, ${year}` : startText;
  }

  return `${startText}-${endText}, ${year}`;
};

const formatTime = (start?: string | null, end?: string | null) => {
  const trimSeconds = (value?: string | null) => (value ? value.split(':').slice(0, 2).join(':') : '');
  const startTime = trimSeconds(start);
  const endTime = trimSeconds(end);

  if (startTime && endTime) return `${startTime} - ${endTime}`;
  return startTime || 'TBA';
};

const formatMoney = (value: number | null) => {
  if (value == null || value <= 0) return 'Free';
  return `${value.toLocaleString('en-US')} EGP`;
};

const deadlinePassed = (value: string | null) => {
  if (!value) return false;

  const deadline = new Date(value);
  if (Number.isNaN(deadline.getTime())) return false;

  return new Date() > deadline;
};

const findActiveRegistration = (registrations: EventRegistration[] | undefined, userId?: string | null) => {
  if (!userId) return null;

  return (
    registrations?.find((registration) => {
      if (registration.cancelled) return false;

      const playerUserId = registration.player?.user_id ?? registration.player?.user?.id;
      return playerUserId === userId;
    }) ?? null
  );
};

export function EventDetailsScreen({ eventId: propEventId }: EventDetailsScreenProps) {
  const params = useLocalSearchParams<{ id?: string | string[] }>();
  const routeEventId = firstParam(params.id);
  const eventId = propEventId ?? routeEventId;
  const { token, user, isLoading: isAuthLoading } = useAuth();

  const [event, setEvent] = useState<Event | null>(null);
  const [activeRegistration, setActiveRegistration] = useState<EventRegistration | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [actionLoading, setActionLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const backgroundColor = useThemeColor({}, 'background');
  const mutedForeground = useThemeColor({}, 'mutedForeground');

  const loadDetails = useCallback(
    async (showFullLoading = true) => {
      if (isAuthLoading) return;

      if (!eventId) {
        setError('Event not found.');
        setIsLoading(false);
        setRefreshing(false);
        return;
      }

      setError(null);
      setActionError(null);
      if (showFullLoading) setIsLoading(true);

      try {
        const nextEvent = await api.events.getById(eventId, token ?? undefined);
        let registrations = nextEvent.registrations;

        if (token && user?.id) {
          try {
            registrations = await api.events.listRegistrations(eventId, token);
          } catch {
            registrations = nextEvent.registrations;
          }
        }

        const hydratedEvent = { ...nextEvent, registrations };
        setEvent(hydratedEvent);
        setActiveRegistration(findActiveRegistration(registrations, user?.id));
      } catch (err) {
        setEvent(null);
        setActiveRegistration(null);
        setError(err instanceof Error ? err.message : 'Failed to load event.');
      } finally {
        setIsLoading(false);
        setRefreshing(false);
      }
    },
    [eventId, isAuthLoading, token, user?.id],
  );

  useEffect(() => {
    void loadDetails();
  }, [loadDetails]);

  const registrationState = useMemo(() => {
    if (!event) {
      return { disabled: true, label: 'Register Now' };
    }

    if (activeRegistration) {
      return {
        disabled: false,
        label: activeRegistration.id ? 'Cancel Registration' : 'Registered',
      };
    }

    if (!token) {
      return { disabled: true, label: 'Login Required' };
    }

    if (user?.role !== 'player') {
      return { disabled: true, label: 'Players Only' };
    }

    if (event.status !== 'approved') {
      return { disabled: true, label: 'Not Open' };
    }

    if (event.max_participants > 0 && event.participant_count >= event.max_participants) {
      return { disabled: true, label: 'Event Full' };
    }

    if (deadlinePassed(event.registration_deadline)) {
      return { disabled: true, label: 'Deadline Passed' };
    }

    return { disabled: false, label: 'Register Now' };
  }, [activeRegistration, event, token, user?.role]);

  const handleRegistrationPress = async () => {
    if (!event || !token || registrationState.disabled) return;

    setActionLoading(true);
    setActionError(null);

    try {
      if (activeRegistration?.id) {
        await api.events.cancelRegistration(activeRegistration.id, token);
      } else {
        await api.events.register(event.id, token);
      }

      await loadDetails(false);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Registration action failed.');
    } finally {
      setActionLoading(false);
    }
  };

  const onRefresh = () => {
    setRefreshing(true);
    void loadDetails(false);
  };

  if (isLoading) {
    return <EventDetailsSkeleton />;
  }

  if (error || !event) {
    return (
      <View style={[styles.stateContainer, { backgroundColor }]}>
        <ErrorState
          title="Event Unavailable"
          message={error ?? 'This event could not be loaded.'}
          actionLabel="Try Again"
          onAction={() => loadDetails()}
        />
      </View>
    );
  }

  const venueName = event.venue?.name || 'Venue TBA';
  const venueAddress = [event.venue?.address, event.venue?.city, event.venue?.country].filter(Boolean).join(', ');
  const eventTypeConfig = TYPE_CONFIGS[event.event_type];
  const organizerName = event.organizer?.name || event.organizer?.email || 'Organizer';
  const organizerContact = event.organizer?.phone || event.venue?.contact_phone || 'Not provided';
  const organizerEmail = event.organizer?.email || event.venue?.contact_email || 'Not provided';

  return (
    <ScrollView
      style={[styles.container, { backgroundColor }]}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
    >
      <EventDetailsHeader
        title={event.title}
        date={formatDateRange(event.start_date, event.end_date)}
        location={venueName}
        typeConfig={eventTypeConfig}
        backgroundColor={backgroundColor}
      />

      <EventQuickInfo
        participants={event.participant_count}
        maxParticipants={event.max_participants}
        entryFee={formatMoney(event.entry_fee)}
        deadline={event.registration_deadline ? formatDate(event.registration_deadline, { month: 'short', day: 'numeric' }) : 'None'}
      />

      <EventDetailsActions
        isRegistered={!!activeRegistration}
        isLoading={actionLoading}
        disabled={registrationState.disabled}
        label={registrationState.label}
        onRegisterToggle={handleRegistrationPress}
      />

      {actionError && <Text style={[styles.actionError, { color: mutedForeground }]}>{actionError}</Text>}

      <View style={styles.content}>
        <EventDetailsAbout description={event.description} />

        <EventDetailsCard
          startDate={formatDate(event.start_date)}
          endDate={formatDate(event.end_date)}
          time={formatTime(event.start_time, event.end_time)}
          location={venueName}
          address={venueAddress || 'Address TBA'}
        />

        {event.schedule.length > 0 && <EventSchedule schedule={event.schedule} />}

        {event.prizes.length > 0 && <EventPrizes prizes={event.prizes} />}

        {event.requirements.length > 0 && <EventRequirements requirements={event.requirements} />}

        <EventOrganizer name={organizerName} contact={organizerContact} email={organizerEmail} />
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  content: {
    padding: 16,
    gap: 16,
  },
  stateContainer: {
    flex: 1,
    justifyContent: 'center',
  },
  actionError: {
    fontSize: 13,
    paddingHorizontal: 16,
    paddingTop: 10,
    textAlign: 'center',
  },
});
