import { useLocalSearchParams } from 'expo-router';

import { PlayerProfileScreen } from '@/screens/Profile';

export default function PlayerProfileRoute() {
  const { id } = useLocalSearchParams<{ id: string }>();

  return <PlayerProfileScreen playerId={id} />;
}
