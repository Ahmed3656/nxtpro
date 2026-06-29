import React, { useEffect, useMemo, useState } from 'react';
import {
  Alert,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import * as ImagePicker from 'expo-image-picker';

import { BottomSheetModal } from '@/components';
import { getBundledTutorialGif } from '@/constants/bundledTutorials';
import { useThemeColor } from '@/hooks/useThemeColor';
import { type PhysicalDrillConfig, PHYSICAL_DRILLS_V15 } from '@/lib/aiTaxonomy';
import { allSlotsFilled, type PickedFile } from '@/lib/skillAiSubmission';

import { BundledTutorialGif } from './BundledTutorialGif';

interface SkillScoreSheetProps {
  skillName: string;
  visible: boolean;
  onClose: () => void;
  onSubmitScore?: (payload: SkillScoreSubmission) => void;
  scoring?: boolean;
}

export type SkillScoreSubmission = {
  skillName: string;
  normalizedSkill: string;
  files: Record<string, PickedFile | undefined>;
  heightCm: number;
};

type RequirementItem = {
  key: string;
  label: string;
  upload: 'video' | 'image';
  needsHeight?: boolean;
};

function getRequirementItems(skillName: string): { headline: string; items: RequirementItem[] } {
  const n = skillName.trim().toLowerCase();
  if (n === 'pace' || n === 'speed') {
    return {
      headline: 'Record your run, enter your height, then add your video.',
      items: [{ key: 'pace', label: 'Pace', upload: 'video', needsHeight: true }],
    };
  }
  if (n === 'passing') {
    return {
      headline: 'Add one video of you passing.',
      items: [{ key: 'passing', label: 'Passing', upload: 'video' }],
    };
  }
  if (n === 'shooting' || n === 'finishing') {
    return {
      headline: 'Add one video of your shot attempt.',
      items: [{ key: 'shooting', label: 'Shooting', upload: 'video' }],
    };
  }
  if (n === 'dribbling') {
    return {
      headline: 'Upload slalom and figure-8 drills (separate videos per v1.5).',
      items: [
        { key: 'slalom', label: 'Slalom', upload: 'video' },
        { key: 'figure8', label: 'Figure-8', upload: 'video' },
      ],
    };
  }
  if (n === 'physical') {
    return {
      headline: 'One upload per drill (agility covers hops - same endpoint).',
      items: PHYSICAL_DRILLS_V15.map((d: PhysicalDrillConfig) => ({
        key: d.key,
        label: d.label,
        upload: d.upload,
        needsHeight: d.needsHeight,
      })),
    };
  }
  return {
    headline: 'Add your video.',
    items: [{ key: 'generic', label: skillName, upload: 'video' }],
  };
}

async function ensureMediaAccess(): Promise<boolean> {
  const { status } = await ImagePicker.requestMediaLibraryPermissionsAsync();
  if (status !== 'granted') {
    Alert.alert('Permission needed', 'Allow access to your photos and videos to continue.');
    return false;
  }
  return true;
}

function TutorialVideoPlaceholder() {
  const border = useThemeColor({}, 'border');
  const mutedForeground = useThemeColor({}, 'mutedForeground');
  const muted = useThemeColor({}, 'muted');

  return (
    <View style={[styles.tutorialBox, { borderColor: border, backgroundColor: muted + '40' }]}>
      <Text style={[styles.tutorialHint, { color: mutedForeground }]}>Tutorial</Text>
      <Text style={[styles.tutorialSubhint, { color: mutedForeground }]}>Coming soon.</Text>
    </View>
  );
}

function TutorialImagePlaceholder() {
  const border = useThemeColor({}, 'border');
  const mutedForeground = useThemeColor({}, 'mutedForeground');
  const muted = useThemeColor({}, 'muted');

  return (
    <View style={[styles.tutorialBox, { borderColor: border, backgroundColor: muted + '40' }]}>
      <Text style={[styles.tutorialHint, { color: mutedForeground }]}>Example</Text>
      <Text style={[styles.tutorialSubhint, { color: mutedForeground }]}>Full-body photo.</Text>
    </View>
  );
}

export function SkillScoreSheet({ skillName, visible, onClose, onSubmitScore, scoring = false }: SkillScoreSheetProps) {
  const cardFgText = useThemeColor({}, 'cardForeground');
  const mutedForeground = useThemeColor({}, 'mutedForeground');
  const brand = useThemeColor({}, 'brand');
  const border = useThemeColor({}, 'border');
  const inputBg = useThemeColor({}, 'muted');

  const { headline, items } = useMemo(() => getRequirementItems(skillName), [skillName]);
  const normalized = skillName.trim().toLowerCase();

  const [files, setFiles] = useState<Record<string, PickedFile | undefined>>({});
  const [heightCm, setHeightCm] = useState('');

  useEffect(() => {
    if (!visible) {
      setFiles({});
      setHeightCm('');
    }
  }, [visible]);

  const needsHeightField =
    normalized === 'pace' || normalized === 'speed' || normalized === 'physical';

  const heightNum = Number(heightCm.replace(',', '.').trim());
  const heightOk = !needsHeightField || (Number.isFinite(heightNum) && heightNum > 0);

  const itemKeys = useMemo(() => items.map((i) => i.key), [items]);
  const slotsOk = useMemo(
    () => allSlotsFilled(normalized, itemKeys, files),
    [normalized, itemKeys, files],
  );

  const canSubmit = slotsOk && heightOk && !scoring;

  const pickVideo = async (key: string) => {
    if (!(await ensureMediaAccess())) return;
    const res = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ImagePicker.MediaTypeOptions.Videos,
      quality: 1,
    });
    if (!res.canceled && res.assets[0]) {
      const a = res.assets[0];
      setFiles((p) => ({
        ...p,
        [key]: { uri: a.uri, fileName: a.fileName, mimeType: a.mimeType },
      }));
    }
  };

  const pickImage = async (key: string) => {
    if (!(await ensureMediaAccess())) return;
    const res = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ImagePicker.MediaTypeOptions.Images,
      quality: 1,
    });
    if (!res.canceled && res.assets[0]) {
      const a = res.assets[0];
      setFiles((p) => ({
        ...p,
        [key]: { uri: a.uri, fileName: a.fileName, mimeType: a.mimeType },
      }));
    }
  };

  const onSubmit = () => {
    if (!canSubmit) return;
    onSubmitScore?.({
      skillName,
      normalizedSkill: normalized,
      files,
      heightCm: heightNum,
    });
    onClose();
  };

  return (
    <BottomSheetModal visible={visible} onClose={onClose}>
      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
      >
        <Text style={[styles.title, { color: cardFgText }]}>Score - {skillName}</Text>
        <Text style={[styles.intro, { color: mutedForeground }]}>{headline}</Text>

        {needsHeightField && (
          <View style={[styles.heightRow, { borderColor: border }]}>
            <Text style={[styles.heightLabel, { color: cardFgText }]}>Your height (cm)</Text>
            <TextInput
              style={[styles.heightInput, { borderColor: border, color: cardFgText, backgroundColor: inputBg }]}
              placeholder="e.g. 180"
              placeholderTextColor={mutedForeground}
              keyboardType="decimal-pad"
              value={heightCm}
              onChangeText={setHeightCm}
            />
          </View>
        )}

        <View style={styles.blocks}>
          {items.map((item) => {
            const bundled = item.upload === 'video' ? getBundledTutorialGif(item.key) : undefined;
            const picked = files[item.key];
            const shortName =
              picked?.fileName ?? (picked?.uri ? picked.uri.split('/').pop()?.slice(-24) : undefined);

            return (
              <View key={item.key} style={[styles.drillBlock, { borderColor: border }]}>
                <Text style={[styles.drillTitle, { color: cardFgText }]}>{item.label}</Text>
                {item.needsHeight && (
                  <Text style={[styles.heightNote, { color: mutedForeground }]}>Uses your height above.</Text>
                )}

                {item.upload === 'image' ? (
                  <TutorialImagePlaceholder />
                ) : bundled !== undefined ? (
                  <BundledTutorialGif source={bundled} />
                ) : (
                  <TutorialVideoPlaceholder />
                )}

                <TouchableOpacity
                  style={[styles.uploadBox, { borderColor: border }]}
                  onPress={() => (item.upload === 'image' ? pickImage(item.key) : pickVideo(item.key))}
                  activeOpacity={0.75}
                >
                  <Text style={[styles.uploadTitle, { color: cardFgText }]}>
                    {item.upload === 'image' ? 'Your photo' : 'Your video'}
                  </Text>
                  <Text style={[styles.uploadHint, { color: brand }]}>
                    {picked ? shortName ?? 'File added' : 'Tap to add'}
                  </Text>
                </TouchableOpacity>
              </View>
            );
          })}
        </View>

        <TouchableOpacity
          style={[styles.primaryCta, { backgroundColor: brand, opacity: canSubmit ? 1 : 0.45 }]}
          activeOpacity={0.85}
          disabled={!canSubmit}
          onPress={onSubmit}
        >
          <Text style={styles.primaryCtaText}>{scoring ? 'Uploading...' : 'Start scoring'}</Text>
        </TouchableOpacity>
      </ScrollView>
    </BottomSheetModal>
  );
}

const styles = StyleSheet.create({
  scroll: {
    maxHeight: '100%',
  },
  scrollContent: {
    paddingHorizontal: 20,
    paddingBottom: 28,
  },
  title: {
    fontSize: 20,
    fontWeight: 'bold',
    marginBottom: 8,
  },
  intro: {
    fontSize: 14,
    lineHeight: 20,
    marginBottom: 16,
  },
  heightRow: {
    borderWidth: 1,
    borderRadius: 12,
    padding: 12,
    marginBottom: 16,
    gap: 8,
  },
  heightLabel: {
    fontSize: 14,
    fontWeight: '600',
  },
  heightInput: {
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 16,
  },
  blocks: {
    gap: 16,
  },
  drillBlock: {
    borderRadius: 12,
    borderWidth: 1,
    padding: 12,
    gap: 10,
  },
  drillTitle: {
    fontSize: 15,
    fontWeight: '600',
  },
  heightNote: {
    fontSize: 12,
    lineHeight: 16,
    marginBottom: 2,
  },
  tutorialBox: {
    borderRadius: 10,
    borderWidth: 1,
    borderStyle: 'dashed',
    padding: 14,
    minHeight: 100,
    justifyContent: 'center',
  },
  tutorialHint: {
    fontSize: 14,
    fontWeight: '600',
  },
  tutorialSubhint: {
    fontSize: 12,
    marginTop: 6,
    lineHeight: 16,
  },
  uploadBox: {
    borderRadius: 10,
    borderWidth: 1,
    paddingVertical: 14,
    paddingHorizontal: 12,
    alignItems: 'center',
  },
  uploadTitle: {
    fontSize: 14,
    fontWeight: '600',
  },
  uploadHint: {
    fontSize: 13,
    marginTop: 4,
    textAlign: 'center',
  },
  primaryCta: {
    marginTop: 20,
    borderRadius: 12,
    paddingVertical: 14,
    alignItems: 'center',
    minHeight: 48,
    justifyContent: 'center',
  },
  primaryCtaText: {
    color: 'white',
    fontSize: 16,
    fontWeight: '700',
  },
});
