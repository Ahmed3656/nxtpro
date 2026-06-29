import React from 'react';

import { PhysicalStats } from '../PhysicalStats';
import { SecondaryPositions } from '../SecondaryPositions';

import type { PlayerProfile } from '@/types';

interface OverviewStatsProps {
  player: PlayerProfile;
  isOwnProfile?: boolean;
  onEditProfile?: () => void;
}

export function OverviewStats({ player, isOwnProfile = false, onEditProfile }: OverviewStatsProps) {
  return (
    <>
      <PhysicalStats player={player} isOwnProfile={isOwnProfile} onEdit={onEditProfile} />
      <SecondaryPositions player={player} isOwnProfile={isOwnProfile} onEdit={onEditProfile} />
    </>
  );
}
