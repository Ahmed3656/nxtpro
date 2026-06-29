import { PlayerFilters, PlayerSortOption, PlayerWithStats } from '@/types';

export const calculateAge = (dateOfBirth: string): number => {
  const today = new Date();
  const birthDate = new Date(dateOfBirth);
  let age = today.getFullYear() - birthDate.getFullYear();
  const monthDiff = today.getMonth() - birthDate.getMonth();

  if (monthDiff < 0 || (monthDiff === 0 && today.getDate() < birthDate.getDate())) {
    age--;
  }

  return age;
};

export const filterPlayers = (players: PlayerWithStats[], filters: PlayerFilters): PlayerWithStats[] => {
  return players.filter((player) => {
    // Position filter
    if (filters.positions.length > 0) {
      const hasPosition = filters.positions.includes(player.position);
      const hasSecondaryPosition = player.secondary_positions.some((pos) => filters.positions.includes(pos));

      if (!hasPosition && !hasSecondaryPosition) {
        return false;
      }
    }

    // Age filter
    const age = calculateAge(player.date_of_birth);
    if (age < filters.minAge || age > filters.maxAge) {
      return false;
    }

    // Rating filter
    if ((player.stats.avg_rating ?? 0) < filters.minRating) {
      return false;
    }

    // Verified filter
    if (filters.verified !== null && player.is_verified !== filters.verified) {
      return false;
    }

    // Availability status filter
    if (filters.availabilityStatus !== null && player.availability_status !== filters.availabilityStatus) {
      return false;
    }

    return true;
  });
};

export const sortPlayers = (players: PlayerWithStats[], sortBy: PlayerSortOption): PlayerWithStats[] => {
  const sorted = [...players];

  switch (sortBy) {
    case 'ai_score_desc':
      return sorted.sort((a, b) => b.ai_score - a.ai_score);

    case 'ai_score_asc':
      return sorted.sort((a, b) => a.ai_score - b.ai_score);

    case 'avg_rating_desc':
      return sorted.sort((a, b) => (b.stats.avg_rating ?? 0) - (a.stats.avg_rating ?? 0));

    case 'avg_rating_asc':
      return sorted.sort((a, b) => (a.stats.avg_rating ?? 0) - (b.stats.avg_rating ?? 0));

    case 'matches_desc':
      return sorted.sort((a, b) => b.stats.matches_played - a.stats.matches_played);

    case 'goals_desc':
      return sorted.sort((a, b) => b.stats.goals - a.stats.goals);

    case 'name_asc':
      return sorted.sort((a, b) => a.full_name.localeCompare(b.full_name));

    case 'name_desc':
      return sorted.sort((a, b) => b.full_name.localeCompare(a.full_name));

    default:
      return sorted;
  }
};
