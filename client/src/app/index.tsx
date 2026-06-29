import { Redirect } from 'expo-router';

import { useAuth } from '@/contexts/AuthContext';
import { getAuthenticatedLandingHref } from '@/lib/navigation';

export default function Index() {
  const { user } = useAuth();
  const href = getAuthenticatedLandingHref(user);

  return <Redirect href={href} />;
}
