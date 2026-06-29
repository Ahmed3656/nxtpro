import { useAuth } from '@/contexts/AuthContext';
import { FYPScreen, HomeScreen } from '@/screens';

export default function HomeFeedRoute() {
  const { isAuthenticated } = useAuth();

  if (!isAuthenticated) {
    return <HomeScreen />;
  }

  return <FYPScreen presentation="feed" />;
}
