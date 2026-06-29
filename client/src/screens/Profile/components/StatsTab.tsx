import React, { useState } from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Skill } from '@/types';

import { Ionicons } from '@expo/vector-icons';

import { useThemeColor } from '@/hooks/useThemeColor';

import { SkillScoreSheet, type SkillScoreSubmission } from './SkillScoreSheet';
import type { StatsStyle } from '../PlayerProfileScreen';

interface StatsTabProps {
  skills: Skill[];
  style: StatsStyle;
  onStyleChange: (style: StatsStyle) => void;
  position: string;
  scoringSkillStatuses?: Record<string, SkillScoringStatus>;
  onSkillScoringSubmit?: (payload: SkillScoreSubmission) => void;
}

type SkillScoringStatus = 'uploading' | 'queued' | 'scoring' | 'saving';

function normalizeSkillName(name: string): string {
  return name.trim().toLowerCase();
}

function displaySkillLevel(level: number | null): string {
  return level == null ? '--' : String(level);
}

function skillProgressWidth(level: number | null): `${number}%` {
  return `${Math.max(0, Math.min(99, level ?? 0))}%`;
}

function statusLabel(status: SkillScoringStatus | undefined): string {
  if (status === 'uploading') return 'Uploading...';
  if (status === 'queued') return 'Queued';
  if (status === 'scoring') return 'Scoring...';
  if (status === 'saving') return 'Saving...';
  return 'Score';
}

export function StatsTab({
  skills,
  style,
  onStyleChange,
  position,
  scoringSkillStatuses = {},
  onSkillScoringSubmit,
}: StatsTabProps) {
  const card = useThemeColor({}, 'card');
  const border = useThemeColor({}, 'border');
  const [scoreSkillName, setScoreSkillName] = useState<string | null>(null);

  return (
    <>
      <View style={[styles.styleToggle, { backgroundColor: card, borderColor: border }]}>
        <TouchableOpacity
          style={[styles.toggleButton, style === 'progress' && styles.toggleButtonActive]}
          onPress={() => onStyleChange('progress')}
          activeOpacity={0.7}
        >
          <Ionicons name="bar-chart" size={18} color={style === 'progress' ? 'white' : '#64748b'} />
          <Text style={[styles.toggleText, style === 'progress' && styles.toggleTextActive]}>Progress</Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={[styles.toggleButton, style === 'fifa' && styles.toggleButtonActive]}
          onPress={() => onStyleChange('fifa')}
          activeOpacity={0.7}
        >
          <Ionicons name="grid" size={18} color={style === 'fifa' ? 'white' : '#64748b'} />
          <Text style={[styles.toggleText, style === 'fifa' && styles.toggleTextActive]}>FIFA Card</Text>
        </TouchableOpacity>
      </View>

      {style === 'progress' ? (
        <ProgressStats
          skills={skills}
          scoringSkillStatuses={scoringSkillStatuses}
          onOpenScore={setScoreSkillName}
        />
      ) : (
        <FifaCardStats
          skills={skills}
          scoringSkillStatuses={scoringSkillStatuses}
          position={position}
          onOpenScore={setScoreSkillName}
        />
      )}

      <SkillScoreSheet
        skillName={scoreSkillName ?? ''}
        visible={scoreSkillName !== null}
        onClose={() => setScoreSkillName(null)}
        onSubmitScore={onSkillScoringSubmit}
        scoring={scoreSkillName != null && scoringSkillStatuses[normalizeSkillName(scoreSkillName)] != null}
      />
    </>
  );
}

function ProgressStats({
  skills,
  scoringSkillStatuses,
  onOpenScore,
}: {
  skills: Skill[];
  scoringSkillStatuses: Record<string, SkillScoringStatus>;
  onOpenScore: (skillName: string) => void;
}) {
  const card = useThemeColor({}, 'card');
  const cardForeground = useThemeColor({}, 'cardForeground');
  const border = useThemeColor({}, 'border');
  const brand = useThemeColor({}, 'brand');
  const muted = useThemeColor({}, 'muted');

  return (
    <View style={[styles.section, { backgroundColor: card, borderColor: border }]}>
      <Text style={[styles.sectionTitle, { color: cardForeground }]}>Skills</Text>
      {skills.map((skill, index) => {
        const status = scoringSkillStatuses[normalizeSkillName(skill.name)];
        const isScoring = status != null;
        const canScore = skill.ai_scored !== true && !isScoring;

        return (
          <View key={index} style={styles.skillItem}>
            <View style={styles.skillHeader}>
              <Text style={[styles.skillName, { color: cardForeground }]}>{skill.name}</Text>
              <View style={styles.skillHeaderRight}>
                <Text style={[styles.skillValue, { color: brand }]}>{displaySkillLevel(skill.level)}</Text>
                {(canScore || isScoring) && (
                  <TouchableOpacity
                    style={[styles.scoreButton, { borderColor: brand }]}
                    onPress={() => onOpenScore(skill.name)}
                    disabled={isScoring}
                    activeOpacity={0.75}
                  >
                    <Text style={[styles.scoreButtonText, { color: brand }]}>{statusLabel(status)}</Text>
                  </TouchableOpacity>
                )}
              </View>
            </View>
            <View style={[styles.skillBar, { backgroundColor: muted }]}>
              <View style={[styles.skillProgress, { backgroundColor: brand, width: skillProgressWidth(skill.level) }]} />
            </View>
          </View>
        );
      })}
    </View>
  );
}

function FifaCardStats({
  skills,
  scoringSkillStatuses,
  position,
  onOpenScore,
}: {
  skills: Skill[];
  scoringSkillStatuses: Record<string, SkillScoringStatus>;
  position: string;
  onOpenScore: (skillName: string) => void;
}) {
  const card = useThemeColor({}, 'card');
  const cardForeground = useThemeColor({}, 'cardForeground');
  const border = useThemeColor({}, 'border');
  const brand = useThemeColor({}, 'brand');
  const muted = useThemeColor({}, 'muted');
  const mutedForeground = useThemeColor({}, 'mutedForeground');

  const isGoalkeeper = position.toLowerCase() === 'goalkeeper';
  const scoredSkills = skills.filter((skill) => skill.level != null);
  const overall =
    scoredSkills.length > 0
      ? String(Math.round(scoredSkills.reduce((sum, skill) => sum + (skill.level ?? 0), 0) / scoredSkills.length))
      : '--';

  const getSkillAbbreviation = (skillName: string): string => {
    const gkAbbr: Record<string, string> = {
      Diving: 'DIV',
      Handling: 'HAN',
      Kicking: 'KIC',
      Positioning: 'POS',
      Reflexes: 'REF',
      Speed: 'SPD',
      Finishing: 'FIN',
      Dribbling: 'DRI',
      Passing: 'PAS',
      Physical: 'PHY',
      Defense: 'DEF',
    };
    return gkAbbr[skillName] || skillName.toUpperCase().slice(0, 3);
  };

  const getScoreColor = (score: number | null): string => {
    if (score == null) return mutedForeground;
    if (score >= 90) return '#16a34a';
    if (score >= 80) return '#0ea5e9';
    if (score >= 70) return '#f59e0b';
    return '#ef4444';
  };

  return (
    <View style={[styles.fifaCard, { backgroundColor: card, borderColor: border }]}>
      <View style={styles.fifaHeaderRow}>
        <View style={[styles.overallBadge, { backgroundColor: brand }]}>
          <Text style={styles.overallValue}>{overall}</Text>
          <Text style={styles.overallLabel}>OVR</Text>
        </View>
        <View style={[styles.playerMeta, { backgroundColor: muted, borderColor: border }]}>
          <Text style={[styles.playerRole, { color: mutedForeground }]}>
            {isGoalkeeper ? 'GOALKEEPER' : 'OUTFIELD PLAYER'}
          </Text>
          <Text style={[styles.playerPosition, { color: cardForeground }]}>{position?.toUpperCase() || 'PLAYER'}</Text>
        </View>
      </View>

      <View style={styles.statsGrid}>
        {skills.map((skill, index) => {
          const status = scoringSkillStatuses[normalizeSkillName(skill.name)];
          const isScoring = status != null;
          const canScore = skill.ai_scored !== true && !isScoring;

          return (
            <View key={index} style={[styles.statTile, { backgroundColor: muted, borderColor: border }]}>
              <Text style={[styles.statAbbr, { color: mutedForeground }]}>{getSkillAbbreviation(skill.name)}</Text>
              <Text style={[styles.statScore, { color: getScoreColor(skill.level) }]}>
                {displaySkillLevel(skill.level)}
              </Text>
              {(canScore || isScoring) && (
                <TouchableOpacity
                  style={[styles.fifaScoreButton, { borderColor: brand }]}
                  onPress={() => onOpenScore(skill.name)}
                  disabled={isScoring}
                  activeOpacity={0.75}
                >
                  <Text style={[styles.fifaScoreButtonText, { color: brand }]}>{statusLabel(status)}</Text>
                </TouchableOpacity>
              )}
            </View>
          );
        })}
      </View>

      <View style={[styles.footer, { borderTopColor: border }]}>
        <Ionicons name="shield-checkmark" size={14} color={mutedForeground} />
        <Text style={[styles.footerText, { color: mutedForeground }]}>Refined card view</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  styleToggle: {
    flexDirection: 'row',
    padding: 4,
    borderRadius: 12,
    borderWidth: 1,
    gap: 4,
    marginBottom: 16,
  },
  toggleButton: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 10,
    borderRadius: 8,
  },
  toggleButtonActive: {
    backgroundColor: '#1d4ed8',
  },
  toggleText: {
    fontSize: 14,
    fontWeight: '600',
    color: '#64748b',
  },
  toggleTextActive: {
    color: 'white',
  },
  section: {
    padding: 16,
    borderRadius: 12,
    borderWidth: 1,
  },
  sectionTitle: {
    fontSize: 18,
    fontWeight: '700',
    marginBottom: 16,
  },
  skillItem: {
    marginBottom: 16,
  },
  skillHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
  },
  skillHeaderRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  skillName: {
    fontSize: 15,
    fontWeight: '500',
  },
  skillValue: {
    fontSize: 15,
    fontWeight: '700',
  },
  scoreButton: {
    borderWidth: 1,
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  scoreButtonText: {
    fontSize: 12,
    fontWeight: '700',
  },
  skillBar: {
    height: 8,
    borderRadius: 999,
    overflow: 'hidden',
  },
  skillProgress: {
    height: '100%',
    borderRadius: 999,
  },
  fifaCard: {
    borderRadius: 16,
    borderWidth: 1,
    padding: 14,
  },
  fifaHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginBottom: 14,
  },
  overallBadge: {
    width: 70,
    height: 70,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  overallValue: {
    color: 'white',
    fontSize: 26,
    fontWeight: '800',
    lineHeight: 28,
  },
  overallLabel: {
    color: 'white',
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 0.8,
  },
  playerMeta: {
    flex: 1,
    minHeight: 70,
    borderRadius: 12,
    borderWidth: 1,
    justifyContent: 'center',
    paddingHorizontal: 12,
    paddingVertical: 8,
    gap: 2,
  },
  playerRole: {
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 0.6,
  },
  playerPosition: {
    fontSize: 18,
    fontWeight: '800',
  },
  statsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  statTile: {
    width: '31.6%',
    minHeight: 72,
    borderRadius: 10,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 3,
    paddingVertical: 8,
  },
  statAbbr: {
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 0.7,
  },
  statScore: {
    fontSize: 24,
    fontWeight: '800',
    lineHeight: 28,
  },
  fifaScoreButton: {
    borderWidth: 1,
    borderRadius: 8,
    paddingHorizontal: 8,
    paddingVertical: 4,
    marginTop: 2,
  },
  fifaScoreButtonText: {
    fontSize: 11,
    fontWeight: '800',
  },
  footer: {
    marginTop: 12,
    paddingTop: 9,
    borderTopWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  footerText: {
    fontSize: 12,
    fontWeight: '500',
  },
});
