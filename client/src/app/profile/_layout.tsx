import { Slot } from 'expo-router';

import { Header } from '@/components';
import { useColorScheme } from '@/hooks/useColorScheme';

export default function ProfileLayout() {
  const colorScheme = useColorScheme();
  const theme = colorScheme ?? 'light';

  return (
    <>
      <Header theme={theme} title="Profile" showBack />
      <Slot />
    </>
  );
}
