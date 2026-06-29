import { useCallback, useEffect, useMemo, useState } from 'react';
import { ScrollView, StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';

import * as ImageManipulator from 'expo-image-manipulator';
import * as ImagePicker from 'expo-image-picker';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';

import { useThemeColor } from '@/hooks/useThemeColor';
import { useAuth } from '@/contexts/AuthContext';
import { useToast } from '@/contexts/ToastContext';
import { contactLabel, useContactActions } from '@/hooks/useContactActions';
import { ErrorState } from '@/components';
import { RequestMessageModal } from '@/components/RequestMessageModal';
import { api } from '@/lib/api';
import { resolveMediaUrl } from '@/lib/mediaUrls';

import { ProfileHeader } from './components/ProfileHeader';
import { ScoutProfileSkeleton } from './components/ProfileSkeletons';
import type { Chat, ScoutProfile } from '@/types';

interface ScoutProfileScreenProps {
  scoutId?: string;
}

type ScoutEditorDraft = {
  fullName: string;
  organization: string;
  organizationType: ScoutProfile['organization_type'];
  licenseNumber: string;
  yearsExperience: string;
  scoutingPositions: string;
  countriesCovered: string;
  bio: string;
};

const DEFAULT_PROFILE_IMAGE_MIME = 'image/jpeg';
const PROFILE_AVATAR_UPLOAD_WIDTH = 512;

function cleanList(values: string[] | null | undefined): string[] {
  return (values ?? []).map((value) => String(value).replace(/[{}]/g, '').trim()).filter(Boolean);
}

function splitCsv(value: string): string[] {
  return value
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean);
}

function formatOrganizationType(value: ScoutProfile['organization_type']): string {
  return value.charAt(0).toUpperCase() + value.slice(1);
}

export function ScoutProfileScreen({ scoutId }: ScoutProfileScreenProps) {
  const router = useRouter();
  const { user, token } = useAuth();
  const { currentUser, startContact } = useContactActions();
  const { info: showInfo, success: showSuccess, error: showError } = useToast();
  const resolvedScoutId = useMemo(() => scoutId ?? user?.id ?? null, [scoutId, user?.id]);

  const [profile, setProfile] = useState<ScoutProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [isAvatarUploading, setIsAvatarUploading] = useState(false);
  const [isContacting, setIsContacting] = useState(false);
  const [chatStatus, setChatStatus] = useState<Chat['status'] | null>(null);
  const [requestMessageVisible, setRequestMessageVisible] = useState(false);
  const [profileEditorOpen, setProfileEditorOpen] = useState(false);
  const [profileDraft, setProfileDraft] = useState<ScoutEditorDraft | null>(null);
  const [isSavingProfile, setIsSavingProfile] = useState(false);

  const backgroundColor = useThemeColor({}, 'background');
  const cardColor = useThemeColor({}, 'card');
  const textColor = useThemeColor({}, 'text');
  const mutedColor = useThemeColor({}, 'textSecondary');
  const brand = useThemeColor({}, 'brand');
  const border = useThemeColor({}, 'border');
  const muted = useThemeColor({}, 'muted');
  const brandForeground = useThemeColor({}, 'brandForeground');
  const success = useThemeColor({}, 'success');

  const scoutContactUserId = profile?.user_id ?? null;
  const scoutAvatarUrl = resolveMediaUrl(profile?.profile_picture_url);
  const isOwnProfile = !!user?.id && !!scoutContactUserId && user.id === scoutContactUserId;
  const scoutContactLabel = contactLabel({
    currentUserId: currentUser?.id,
    currentRole: currentUser?.role,
    targetUserId: scoutContactUserId,
    targetRole: 'scout',
    chatStatus,
  });
  const canContactScout = !isOwnProfile && (scoutContactLabel === 'Contact' || scoutContactLabel === 'Open Chat');
  const countriesCovered = cleanList(profile?.countries_covered);
  const scoutingPositions = cleanList(profile?.scouting_positions);

  const handleAvatarUpload = useCallback(async () => {
    if (!token) {
      showInfo('Please sign in before updating your profile photo.');
      return;
    }

    try {
      const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!permission.granted) {
        showError('Please allow gallery access to update your profile photo.');
        return;
      }

      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ImagePicker.MediaTypeOptions.Images,
        allowsEditing: true,
        aspect: [1, 1],
        quality: 0.85,
      });

      if (result.canceled || !result.assets[0]) {
        return;
      }

      setIsAvatarUploading(true);
      const asset = result.assets[0];
      const compressed = await ImageManipulator.manipulateAsync(
        asset.uri,
        [{ resize: { width: PROFILE_AVATAR_UPLOAD_WIDTH } }],
        {
          compress: 0.8,
          format: ImageManipulator.SaveFormat.JPEG,
        },
      );
      const uploaded = await api.media.upload(
        token,
        {
          uri: compressed.uri,
          name: asset.fileName ?? `scout-avatar-${Date.now()}.jpg`,
          type: DEFAULT_PROFILE_IMAGE_MIME,
        },
        { resourceType: 'image' },
      );
      const saved = await api.profileMedia.uploadAvatar(token, uploaded.url);
      const nextUrl = saved.url || uploaded.url;

      setProfile((prev) => (prev ? { ...prev, profile_picture_url: nextUrl } : prev));
      showSuccess('Profile photo updated.', 'Upload complete');
    } catch (err) {
      showError(err instanceof Error ? err.message : 'Failed to update profile photo.');
    } finally {
      setIsAvatarUploading(false);
    }
  }, [showError, showInfo, showSuccess, token]);

  const openProfileEditor = useCallback(() => {
    if (!profile) return;
    setProfileDraft({
      fullName: profile.full_name ?? '',
      organization: profile.organization ?? '',
      organizationType: profile.organization_type ?? 'independent',
      licenseNumber: profile.license_number ?? '',
      yearsExperience: profile.years_experience == null ? '' : String(profile.years_experience),
      scoutingPositions: cleanList(profile.scouting_positions).join(', '),
      countriesCovered: cleanList(profile.countries_covered).join(', '),
      bio: profile.bio ?? '',
    });
    setProfileEditorOpen(true);
  }, [profile]);

  const saveProfileEditor = useCallback(async () => {
    if (!token || !profileDraft || isSavingProfile) return;

    setIsSavingProfile(true);
    try {
      const updated = await api.scouts.update(token, {
        fullName: profileDraft.fullName.trim(),
        organization: profileDraft.organization.trim(),
        organizationType: profileDraft.organizationType,
        licenseNumber: profileDraft.licenseNumber.trim(),
        yearsExperience: Number(profileDraft.yearsExperience || 0),
        scoutingPositions: splitCsv(profileDraft.scoutingPositions),
        countriesCovered: splitCsv(profileDraft.countriesCovered),
        bio: profileDraft.bio.trim(),
      });
      setProfile(updated);
      setProfileEditorOpen(false);
      showSuccess('Scout profile updated.');
    } catch (err) {
      showError(err instanceof Error ? err.message : 'Failed to update scout profile.');
    } finally {
      setIsSavingProfile(false);
    }
  }, [isSavingProfile, profileDraft, showError, showSuccess, token]);

  const handleContactScout = useCallback(async () => {
    if (isContacting || !canContactScout) return;

    if (currentUser?.role === 'player') {
      setRequestMessageVisible(true);
      return;
    }

    setIsContacting(true);
    try {
      const chat = await startContact({ userId: scoutContactUserId, role: 'scout' });
      if (chat) {
        setChatStatus(chat.status);
      }
    } finally {
      setIsContacting(false);
    }
  }, [canContactScout, currentUser?.role, isContacting, scoutContactUserId, startContact]);

  const handleSubmitRequestMessage = useCallback(
    async (initialMessage?: string) => {
      if (isContacting || !canContactScout) return;

      setIsContacting(true);
      try {
        const chat = await startContact({ userId: scoutContactUserId, role: 'scout', initialMessage });
        if (chat) {
          setChatStatus(chat.status);
          setRequestMessageVisible(false);
        }
      } finally {
        setIsContacting(false);
      }
    },
    [canContactScout, isContacting, scoutContactUserId, startContact],
  );

  useEffect(() => {
    let mounted = true;

    const loadProfile = async () => {
      if (!resolvedScoutId) {
        setError('Missing scout id');
        setLoading(false);
        return;
      }

      try {
        setLoading(true);
        const data = await api.scouts.getById(resolvedScoutId, token ?? undefined);
        if (!mounted) return;
        setProfile(data);
        setError(null);
      } catch (err) {
        if (!mounted) return;
        const message = err instanceof Error ? err.message : 'Failed to load scout profile';
        setError(message);
      } finally {
        if (mounted) {
          setLoading(false);
        }
      }
    };

    void loadProfile();

    return () => {
      mounted = false;
    };
  }, [resolvedScoutId, token]);

  if (loading) {
    return (
      <View style={[styles.screen, { backgroundColor }]}>
        <ScoutProfileSkeleton />
      </View>
    );
  }

  if (error || !profile) {
    return (
      <View style={[styles.centered, { backgroundColor }]}>
        <ErrorState title="Unable to load profile" message={error ?? 'Profile not found'} />
      </View>
    );
  }

  return (
    <View style={[styles.screen, { backgroundColor }]}>
      <RequestMessageModal
        visible={requestMessageVisible}
        recipientName={profile.full_name}
        isSubmitting={isContacting}
        onCancel={() => setRequestMessageVisible(false)}
        onSubmit={(message) => void handleSubmitRequestMessage(message)}
      />
      <ScrollView style={styles.screen} contentContainerStyle={styles.scrollContent}>
        <ProfileHeader
          name={profile.full_name}
          subtitle={profile.organization}
          avatarUrl={scoutAvatarUrl}
          isOwnProfile={isOwnProfile}
          isAvatarUploading={isAvatarUploading}
          onAvatarPress={handleAvatarUpload}
          verificationBadge={
            profile.verification_status === 'verified' ? (
              <View style={[styles.scoutVerifiedBadge, { backgroundColor: success }]}>
                <Ionicons name="checkmark" size={18} color="white" />
              </View>
            ) : null
          }
          metaItems={[
            { icon: 'business', text: formatOrganizationType(profile.organization_type) },
            { icon: 'shield-checkmark', text: profile.verification_status },
          ]}
        />

        <View style={[styles.quickStats, { backgroundColor: cardColor, borderColor: border }]}>
          <View style={styles.statItem}>
            <Text style={[styles.statValue, { color: textColor }]}>{profile.total_notes}</Text>
            <Text style={[styles.statLabel, { color: mutedColor }]}>Notes</Text>
          </View>
          <View style={[styles.statDivider, { backgroundColor: border }]} />
          <View style={styles.statItem}>
            <Text style={[styles.statValue, { color: textColor }]}>{countriesCovered.length}</Text>
            <Text style={[styles.statLabel, { color: mutedColor }]}>Countries</Text>
          </View>
          <View style={[styles.statDivider, { backgroundColor: border }]} />
          <View style={styles.statItem}>
            <Text style={[styles.statValue, { color: textColor }]}>
              {profile.years_experience == null ? '-' : profile.years_experience}
            </Text>
            <Text style={[styles.statLabel, { color: mutedColor }]}>Years</Text>
          </View>
        </View>

        <View style={styles.actions}>
          {!isOwnProfile ? (
            <TouchableOpacity
              style={[styles.primaryAction, { backgroundColor: canContactScout ? brand : muted }]}
              activeOpacity={0.8}
              disabled={isContacting || !canContactScout}
              onPress={handleContactScout}
            >
              <Ionicons name="mail" size={20} color={canContactScout ? brandForeground : mutedColor} />
              <Text style={[styles.primaryActionText, { color: canContactScout ? brandForeground : mutedColor }]}>
                {isContacting ? 'Opening...' : scoutContactLabel}
              </Text>
            </TouchableOpacity>
          ) : null}

          {isOwnProfile && (
            <TouchableOpacity
              style={[styles.secondaryAction, { backgroundColor: cardColor, borderColor: border }]}
              activeOpacity={0.8}
              onPress={() => router.push('/settings' as any)}
            >
              <Ionicons name="settings-outline" size={20} color={brand} />
            </TouchableOpacity>
          )}
        </View>

        {isOwnProfile ? (
          <View style={styles.content}>
            <View style={[styles.card, { backgroundColor: cardColor, borderColor: border }]}>
              <View style={styles.editCardHeader}>
                <View>
                  <Text style={[styles.sectionTitle, { color: textColor }]}>Scout Profile Details</Text>
                  <Text style={[styles.editSubtitle, { color: mutedColor }]}>Keep your public scout profile current.</Text>
                </View>
                <TouchableOpacity onPress={openProfileEditor} activeOpacity={0.75}>
                  <Text style={[styles.editLink, { color: brand }]}>{profileEditorOpen ? 'Close' : 'Edit'}</Text>
                </TouchableOpacity>
              </View>

              {profileEditorOpen && profileDraft ? (
                <View style={styles.editForm}>
                  <TextInput
                    style={[styles.editInput, { borderColor: border, color: textColor }]}
                    value={profileDraft.fullName}
                    onChangeText={(fullName) => setProfileDraft((prev) => (prev ? { ...prev, fullName } : prev))}
                    placeholder="Full name"
                    placeholderTextColor={mutedColor}
                  />
                  <TextInput
                    style={[styles.editInput, { borderColor: border, color: textColor }]}
                    value={profileDraft.organization}
                    onChangeText={(organization) => setProfileDraft((prev) => (prev ? { ...prev, organization } : prev))}
                    placeholder="Organization"
                    placeholderTextColor={mutedColor}
                  />
                  <View style={styles.segmentRow}>
                    {(['club', 'agency', 'independent'] as ScoutProfile['organization_type'][]).map((type) => (
                      <TouchableOpacity
                        key={type}
                        style={[
                          styles.segmentButton,
                          {
                            borderColor: border,
                            backgroundColor: profileDraft.organizationType === type ? brand : 'transparent',
                          },
                        ]}
                        onPress={() => setProfileDraft((prev) => (prev ? { ...prev, organizationType: type } : prev))}
                      >
                        <Text style={{ color: profileDraft.organizationType === type ? brandForeground : textColor }}>{type}</Text>
                      </TouchableOpacity>
                    ))}
                  </View>
                  <View style={styles.editRow}>
                    <TextInput
                      style={[styles.editInput, styles.editHalfInput, { borderColor: border, color: textColor }]}
                      value={profileDraft.licenseNumber}
                      onChangeText={(licenseNumber) => setProfileDraft((prev) => (prev ? { ...prev, licenseNumber } : prev))}
                      placeholder="License number"
                      placeholderTextColor={mutedColor}
                    />
                    <TextInput
                      style={[styles.editInput, styles.editHalfInput, { borderColor: border, color: textColor }]}
                      value={profileDraft.yearsExperience}
                      onChangeText={(yearsExperience) =>
                        setProfileDraft((prev) => (prev ? { ...prev, yearsExperience } : prev))
                      }
                      keyboardType="numeric"
                      placeholder="Years"
                      placeholderTextColor={mutedColor}
                    />
                  </View>
                  <TextInput
                    style={[styles.editInput, { borderColor: border, color: textColor }]}
                    value={profileDraft.scoutingPositions}
                    onChangeText={(scoutingPositions) =>
                      setProfileDraft((prev) => (prev ? { ...prev, scoutingPositions } : prev))
                    }
                    placeholder="Scouting positions, comma separated"
                    placeholderTextColor={mutedColor}
                  />
                  <TextInput
                    style={[styles.editInput, { borderColor: border, color: textColor }]}
                    value={profileDraft.countriesCovered}
                    onChangeText={(countriesCovered) => setProfileDraft((prev) => (prev ? { ...prev, countriesCovered } : prev))}
                    placeholder="Countries covered, comma separated"
                    placeholderTextColor={mutedColor}
                  />
                  <TextInput
                    style={[styles.editInput, styles.editTextArea, { borderColor: border, color: textColor }]}
                    value={profileDraft.bio}
                    onChangeText={(bio) => setProfileDraft((prev) => (prev ? { ...prev, bio } : prev))}
                    placeholder="Bio"
                    placeholderTextColor={mutedColor}
                    multiline
                  />
                  <View style={styles.editActions}>
                    <TouchableOpacity style={[styles.secondaryEditButton, { borderColor: border }]} onPress={() => setProfileEditorOpen(false)}>
                      <Text style={[styles.secondaryEditButtonText, { color: textColor }]}>Cancel</Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                      style={[styles.primaryEditButton, { backgroundColor: brand }]}
                      onPress={saveProfileEditor}
                      disabled={isSavingProfile}
                    >
                      <Text style={[styles.primaryEditButtonText, { color: brandForeground }]}>
                        {isSavingProfile ? 'Saving...' : 'Save'}
                      </Text>
                    </TouchableOpacity>
                  </View>
                </View>
              ) : null}
            </View>
          </View>
        ) : null}

        <View style={styles.content}>
          <View style={[styles.card, { backgroundColor: cardColor, borderColor: border }]}>
            <View style={styles.sectionHeader}>
              <View style={styles.sectionTitleRow}>
                <Ionicons name="information-circle-outline" size={20} color={brand} />
                <Text style={[styles.sectionTitle, { color: textColor }]}>About</Text>
              </View>
              {isOwnProfile ? (
                <TouchableOpacity onPress={openProfileEditor} activeOpacity={0.75}>
                  <Text style={[styles.editLink, { color: brand }]}>{profile.bio?.trim() ? 'Edit' : 'Add'}</Text>
                </TouchableOpacity>
              ) : null}
            </View>
            <Text style={[styles.body, { color: mutedColor }]}>{profile.bio?.trim() || 'No bio provided.'}</Text>
          </View>

          <View style={[styles.card, { backgroundColor: cardColor, borderColor: border }]}>
            <View style={styles.sectionHeader}>
              <Ionicons name="briefcase-outline" size={20} color={brand} />
              <Text style={[styles.sectionTitle, { color: textColor }]}>Credentials</Text>
            </View>
            <View style={styles.detailGrid}>
              <View style={[styles.detailItem, { backgroundColor: muted }]}>
                <Text style={[styles.detailLabel, { color: mutedColor }]}>License</Text>
                <Text style={[styles.detailValue, { color: textColor }]}>
                  {profile.license_number?.trim() || 'Not listed'}
                </Text>
              </View>
              <View style={[styles.detailItem, { backgroundColor: muted }]}>
                <Text style={[styles.detailLabel, { color: mutedColor }]}>Organization</Text>
                <Text style={[styles.detailValue, { color: textColor }]}>{formatOrganizationType(profile.organization_type)}</Text>
              </View>
            </View>
          </View>

          <View style={[styles.card, { backgroundColor: cardColor, borderColor: border }]}>
            <View style={styles.sectionHeader}>
              <Ionicons name="earth-outline" size={20} color={brand} />
              <Text style={[styles.sectionTitle, { color: textColor }]}>Coverage</Text>
            </View>
            {countriesCovered.length > 0 ? (
              <View style={styles.chips}>
                {countriesCovered.map((country) => (
                  <View key={country} style={[styles.chip, { backgroundColor: muted }]}>
                    <Text style={[styles.chipText, { color: textColor }]}>{country}</Text>
                  </View>
                ))}
              </View>
            ) : (
              <Text style={[styles.body, { color: mutedColor }]}>No countries listed.</Text>
            )}
          </View>

          <View style={[styles.card, { backgroundColor: cardColor, borderColor: border }]}>
            <View style={styles.sectionHeader}>
              <Ionicons name="football-outline" size={20} color={brand} />
              <Text style={[styles.sectionTitle, { color: textColor }]}>Scouting Positions</Text>
            </View>
            {scoutingPositions.length > 0 ? (
              <View style={styles.chips}>
                {scoutingPositions.map((position) => (
                  <View key={position} style={[styles.chip, { backgroundColor: muted }]}>
                    <Text style={[styles.chipText, { color: textColor }]}>{position}</Text>
                  </View>
                ))}
              </View>
            ) : (
              <Text style={[styles.body, { color: mutedColor }]}>No positions listed.</Text>
            )}
          </View>
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
  },
  scrollContent: {
    paddingBottom: 24,
  },
  scoutVerifiedBadge: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: 'white',
  },
  quickStats: {
    flexDirection: 'row',
    marginHorizontal: 16,
    marginTop: -20,
    borderRadius: 16,
    borderWidth: 0,
    padding: 20,
    boxShadow: '0px 2px 8px rgba(0, 0, 0, 0.1)',
    elevation: 4,
  },
  statItem: {
    flex: 1,
    alignItems: 'center',
  },
  statDivider: {
    width: 1,
    height: '100%',
  },
  statValue: {
    fontSize: 24,
    fontWeight: '700',
    marginBottom: 4,
  },
  statLabel: {
    fontSize: 12,
  },
  actions: {
    flexDirection: 'row',
    paddingHorizontal: 16,
    paddingTop: 20,
    gap: 12,
  },
  primaryAction: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    minHeight: 48,
    paddingVertical: 12,
    borderRadius: 8,
  },
  primaryActionText: {
    fontSize: 16,
    fontWeight: '600',
  },
  secondaryAction: {
    width: 48,
    height: 48,
    borderRadius: 8,
    borderWidth: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  content: {
    padding: 16,
    gap: 16,
  },
  centered: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 24,
  },
  card: {
    borderWidth: 1,
    borderRadius: 12,
    padding: 16,
    gap: 12,
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  sectionTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  sectionTitle: {
    fontSize: 18,
    fontWeight: '600',
  },
  editCardHeader: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 12,
  },
  editSubtitle: {
    marginTop: 2,
    fontSize: 13,
  },
  editLink: {
    fontSize: 13,
    fontWeight: '800',
  },
  editForm: {
    gap: 10,
  },
  editInput: {
    borderWidth: 1,
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
  },
  editTextArea: {
    minHeight: 96,
    textAlignVertical: 'top',
  },
  editRow: {
    flexDirection: 'row',
    gap: 10,
  },
  editHalfInput: {
    flex: 1,
  },
  segmentRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  segmentButton: {
    minHeight: 36,
    borderRadius: 8,
    borderWidth: 1,
    paddingHorizontal: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  editActions: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: 10,
  },
  secondaryEditButton: {
    minHeight: 40,
    borderRadius: 8,
    borderWidth: 1,
    paddingHorizontal: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  secondaryEditButtonText: {
    fontSize: 13,
    fontWeight: '800',
  },
  primaryEditButton: {
    minHeight: 40,
    borderRadius: 8,
    paddingHorizontal: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  primaryEditButtonText: {
    fontSize: 13,
    fontWeight: '800',
  },
  body: {
    fontSize: 14,
    lineHeight: 20,
  },
  detailGrid: {
    flexDirection: 'row',
    gap: 10,
  },
  detailItem: {
    flex: 1,
    borderRadius: 8,
    padding: 12,
    gap: 4,
  },
  detailLabel: {
    fontSize: 12,
    fontWeight: '600',
  },
  detailValue: {
    fontSize: 14,
    fontWeight: '600',
  },
  chips: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  chip: {
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 7,
  },
  chipText: {
    fontSize: 13,
    fontWeight: '600',
  },
});
