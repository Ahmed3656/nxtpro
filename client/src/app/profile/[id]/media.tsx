import { useLocalSearchParams } from 'expo-router';

import { ProfileMediaScreen } from '@/screens/Profile/ProfileMediaScreen';

export default function ProfileMediaRoute() {
  const { id } = useLocalSearchParams<{ id: string }>();

  return <ProfileMediaScreen playerId={id} />;
}
