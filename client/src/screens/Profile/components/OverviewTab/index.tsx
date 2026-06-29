import React from 'react';

import { OverviewAbout } from './OverviewAbout';
import { OverviewAchievements } from './OverviewAchievements';
import { OverviewStats } from './OverviewStats';

import type { Achievement, PlayerProfile } from '@/types';

interface OverviewTabProps {
  player: PlayerProfile;
  achievements: Achievement[];
  isOwnProfile?: boolean;
  onEditProfile?: () => void;
  onAddAchievement?: () => void;
  onEditAchievement?: (achievement: Achievement) => void;
  onDeleteAchievement?: (achievement: Achievement) => void;
}

export function OverviewTab({
  player,
  achievements,
  isOwnProfile = false,
  onEditProfile,
  onAddAchievement,
  onEditAchievement,
  onDeleteAchievement,
}: OverviewTabProps) {
  return (
    <>
      <OverviewStats player={player} isOwnProfile={isOwnProfile} onEditProfile={onEditProfile} />
      <OverviewAbout player={player} isOwnProfile={isOwnProfile} onEditProfile={onEditProfile} />
      <OverviewAchievements
        achievements={achievements}
        isOwnProfile={isOwnProfile}
        onAdd={onAddAchievement}
        onEdit={onEditAchievement}
        onDelete={onDeleteAchievement}
      />
    </>
  );
}
