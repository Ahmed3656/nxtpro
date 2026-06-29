import { ScoutProfileScreen } from '@/screens/Profile/ScoutProfileScreen';

import { useLocalSearchParams } from 'expo-router';

export default function ScoutProfileRoute() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return <ScoutProfileScreen scoutId={id} />;
}
