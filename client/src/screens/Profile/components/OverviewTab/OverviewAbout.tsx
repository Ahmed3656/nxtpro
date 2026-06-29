import React from 'react';

import { BioSection } from '../BioSection';

import type { PlayerProfile } from '@/types';

interface OverviewAboutProps {
  player: PlayerProfile;
  isOwnProfile?: boolean;
  onEditProfile?: () => void;
}

export function OverviewAbout({ player, isOwnProfile = false, onEditProfile }: OverviewAboutProps) {
  return <BioSection player={player} isOwnProfile={isOwnProfile} onEdit={onEditProfile} />;
}
