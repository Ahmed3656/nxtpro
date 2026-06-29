import { Slot } from 'expo-router';

import { Header } from '@/components';
import { useColorScheme } from '@/hooks/useColorScheme';

export default function EventsLayout() {
  const colorScheme = useColorScheme();
  const theme = colorScheme ?? 'light';

  return (
    <>
      <Header theme={theme} title="Event Details" showBack />
      <Slot />
    </>
  );
}
