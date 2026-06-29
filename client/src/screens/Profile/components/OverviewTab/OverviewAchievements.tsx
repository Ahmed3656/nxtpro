import React from 'react';

import { AchievementsSection } from '../AchievementsSection';

import type { Achievement } from '@/types';

interface OverviewAchievementsProps {
  achievements: Achievement[];
  isOwnProfile?: boolean;
  onAdd?: () => void;
  onEdit?: (achievement: Achievement) => void;
  onDelete?: (achievement: Achievement) => void;
}

export function OverviewAchievements({
  achievements,
  isOwnProfile = false,
  onAdd,
  onEdit,
  onDelete,
}: OverviewAchievementsProps) {
  return (
    <AchievementsSection
      achievements={achievements}
      isOwnProfile={isOwnProfile}
      onAdd={onAdd}
      onEdit={onEdit}
      onDelete={onDelete}
    />
  );
}
