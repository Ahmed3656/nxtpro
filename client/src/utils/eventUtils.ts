import { Event, EventType } from '@/types';

export const filterEvents = (events: Event[], selectedType: EventType | 'all'): Event[] => {
  if (selectedType === 'all') {
    return events;
  }

  return events.filter((event) => event.event_type === selectedType);
};

export const sortEvents = (events: Event[], sortId: string): Event[] => {
  const sorted = [...events];

  switch (sortId) {
    case 'date-asc':
      return sorted.sort((a, b) => new Date(a.start_date).getTime() - new Date(b.start_date).getTime());

    case 'date-desc':
      return sorted.sort((a, b) => new Date(b.start_date).getTime() - new Date(a.start_date).getTime());

    case 'participants-asc':
      return sorted.sort((a, b) => a.participant_count - b.participant_count);

    case 'participants-desc':
      return sorted.sort((a, b) => b.participant_count - a.participant_count);

    case 'availability-asc':
      return sorted.sort((a, b) => {
        const availA = a.max_participants - a.participant_count;
        const availB = b.max_participants - b.participant_count;
        return availB - availA;
      });

    case 'availability-desc':
      return sorted.sort((a, b) => {
        const availA = a.max_participants - a.participant_count;
        const availB = b.max_participants - b.participant_count;
        return availA - availB;
      });

    case 'title-asc':
      return sorted.sort((a, b) => a.title.localeCompare(b.title));

    case 'title-desc':
      return sorted.sort((a, b) => b.title.localeCompare(a.title));

    default:
      return sorted;
  }
};
