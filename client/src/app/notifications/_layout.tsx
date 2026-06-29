import { Slot } from 'expo-router';

import { Header } from '@/components';
import { useColorScheme } from '@/hooks/useColorScheme';

export default function NotificationsLayout() {
  const colorScheme = useColorScheme();
  const theme = colorScheme ?? 'light';

  return (
    <>
      <Header theme={theme} title="Notifications" showBack />
      <Slot />
    </>
  );
}
