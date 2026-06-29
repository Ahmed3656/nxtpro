import React, { useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Image,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';

import * as DocumentPicker from 'expo-document-picker';
import * as ImageManipulator from 'expo-image-manipulator';
import * as ImagePicker from 'expo-image-picker';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';

import { useThemeColor } from '@/hooks/useThemeColor';
import { useAuth } from '@/contexts/AuthContext';
import { useToast } from '@/contexts/ToastContext';
import { useUploadQueue } from '@/contexts/UploadQueueContext';
import { api } from '@/lib/api';
import { composePostContent } from '@/utils';

import type { UploadQueueFile } from '@/contexts/UploadQueueContext';

const TITLE_MAX_LENGTH = 120;
const BODY_MAX_LENGTH = 2000;
const MAX_MEDIA_COUNT = 6;
const MAX_UPLOAD_IMAGE_WIDTH = 1600;
const MAX_IMAGE_UPLOAD_BYTES = Number(process.env.EXPO_PUBLIC_MAX_IMAGE_UPLOAD_MB ?? '30') * 1024 * 1024;
const MAX_VIDEO_UPLOAD_BYTES = Number(process.env.EXPO_PUBLIC_MAX_VIDEO_UPLOAD_MB ?? '500') * 1024 * 1024;
const MAX_AUDIO_UPLOAD_BYTES = Number(process.env.EXPO_PUBLIC_MAX_AUDIO_UPLOAD_MB ?? '100') * 1024 * 1024;

type SelectedMediaItem = {
  id: string;
  uri: string;
  type: 'image' | 'video';
  mimeType: string;
  fileName: string;
  width?: number;
  size?: number;
  file?: Blob;
};

type SelectedMusicItem = {
  id: string;
  uri: string;
  mimeType: string;
  fileName: string;
  size?: number;
  file?: Blob;
};

const DEFAULT_IMAGE_MIME = 'image/jpeg';
const DEFAULT_VIDEO_MIME = 'video/mp4';
const DEFAULT_AUDIO_MIME = 'audio/mpeg';

function formatMegabytes(bytes: number): string {
  return `${Math.round(bytes / (1024 * 1024))}MB`;
}

function extensionFromMime(mimeType: string, fallback: string): string {
  const lower = mimeType.toLowerCase();
  if (lower.includes('png')) return 'png';
  if (lower.includes('webp')) return 'webp';
  if (lower.includes('gif')) return 'gif';
  if (lower.includes('jpeg') || lower.includes('jpg')) return 'jpg';
  if (lower.includes('mov')) return 'mov';
  if (lower.includes('avi')) return 'avi';
  if (lower.includes('mkv')) return 'mkv';
  if (lower.includes('webm')) return 'webm';
  if (lower.includes('mp4')) return 'mp4';
  if (lower.includes('mpeg') || lower.includes('mp3')) return 'mp3';
  if (lower.includes('aac')) return 'aac';
  if (lower.includes('m4a')) return 'm4a';
  if (lower.includes('wav')) return 'wav';
  if (lower.includes('ogg') || lower.includes('oga')) return 'ogg';
  if (lower.includes('flac')) return 'flac';
  return fallback;
}

function inferAudioMime(fileName: string, mimeType?: string | null): string {
  if (mimeType?.startsWith('audio/')) return mimeType;

  const lower = fileName.toLowerCase();
  if (lower.endsWith('.m4a')) return 'audio/mp4';
  if (lower.endsWith('.aac')) return 'audio/aac';
  if (lower.endsWith('.wav')) return 'audio/wav';
  if (lower.endsWith('.ogg') || lower.endsWith('.oga')) return 'audio/ogg';
  if (lower.endsWith('.flac')) return 'audio/flac';
  if (lower.endsWith('.webm')) return 'audio/webm';
  return DEFAULT_AUDIO_MIME;
}

function isSupportedAudioFile(fileName: string, mimeType: string): boolean {
  return mimeType.startsWith('audio/') || /\.(mp3|m4a|aac|wav|ogg|oga|flac|webm)(\?|#|$)/i.test(fileName);
}

function isSupportedAudioUrl(url: string): boolean {
  return /\.(mp3|m4a|aac|wav|ogg|oga|flac|webm)(\?|#|$)/i.test(url);
}

export default function CreatePostScreen() {
  const router = useRouter();
  const { user, token } = useAuth();
  const { success: showSuccess, error: showError, info: showInfo } = useToast();
  const { enqueuePostUpload } = useUploadQueue();

  const backgroundColor = useThemeColor({}, 'background');
  const card = useThemeColor({}, 'card');
  const textColor = useThemeColor({}, 'text');
  const textSecondary = useThemeColor({}, 'textSecondary');
  const border = useThemeColor({}, 'border');
  const brand = useThemeColor({}, 'brand');

  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [visibility, setVisibility] = useState<'public' | 'private'>('public');
  const [isLoading, setIsLoading] = useState(false);
  const [mediaItems, setMediaItems] = useState<SelectedMediaItem[]>([]);
  const [musicFile, setMusicFile] = useState<SelectedMusicItem | null>(null);
  const [musicUrl, setMusicUrl] = useState('');
  const [musicTitle, setMusicTitle] = useState('');
  const [musicArtist, setMusicArtist] = useState('');
  const [showMusicLinkInput, setShowMusicLinkInput] = useState(false);
  const [profilePictureUrl, setProfilePictureUrl] = useState<string | null>(null);

  const canSubmit = useMemo(
    () =>
      Boolean(title.trim()) ||
      Boolean(body.trim()) ||
      mediaItems.length > 0 ||
      Boolean(musicUrl.trim()) ||
      Boolean(musicFile),
    [body, mediaItems.length, musicFile, musicUrl, title],
  );

  const canPost = canSubmit && !isLoading;

  const mediaStatusText = useMemo(() => {
    if (mediaItems.length > 0) {
      return `${mediaItems.length}/${MAX_MEDIA_COUNT} attachments ready. Upload starts when you post.`;
    }
    return `Up to ${MAX_MEDIA_COUNT} photos/videos`;
  }, [mediaItems.length]);

  useEffect(() => {
    let mounted = true;

    if (!token || !user?.id) {
      setProfilePictureUrl(null);
      return;
    }

    void (async () => {
      try {
        const profile =
          user.role === 'scout' ? await api.scouts.getById(user.id, token) : await api.players.getById(user.id, token);
        const nextUrl = (profile as { profile_picture_url?: string | null }).profile_picture_url ?? null;
        if (mounted) {
          setProfilePictureUrl(nextUrl);
        }
      } catch {
        if (mounted) {
          setProfilePictureUrl(null);
        }
      }
    })();

    return () => {
      mounted = false;
    };
  }, [token, user?.id, user?.role]);

  const openGallery = async () => {
    if (!token) {
      showInfo('Please sign in before attaching media.');
      router.push('/(auth)/login');
      return;
    }

    if (mediaItems.length >= MAX_MEDIA_COUNT) {
      showInfo(`You can attach up to ${MAX_MEDIA_COUNT} media items.`);
      return;
    }

    const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!permission.granted) {
      showError('Please allow gallery access to attach media.');
      return;
    }

    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ImagePicker.MediaTypeOptions.All,
      allowsMultipleSelection: true,
      quality: 0.85,
      selectionLimit: MAX_MEDIA_COUNT,
    });

    if (result.canceled) return;

    const remainingSlots = MAX_MEDIA_COUNT - mediaItems.length;
    const picked = result.assets.slice(0, remainingSlots);

    const normalized: SelectedMediaItem[] = [];
    const rejected: string[] = [];

    picked.forEach((asset, index) => {
      const type = asset.type === 'video' ? 'video' : 'image';
      const defaultMime = type === 'video' ? DEFAULT_VIDEO_MIME : DEFAULT_IMAGE_MIME;
      const mimeType = asset.mimeType ?? defaultMime;
      const ext = extensionFromMime(mimeType, type === 'video' ? 'mp4' : 'jpg');
      const size = Number((asset as { fileSize?: number }).fileSize ?? 0);
      const maxBytes = type === 'video' ? MAX_VIDEO_UPLOAD_BYTES : MAX_IMAGE_UPLOAD_BYTES;

      if (size > 0 && size > maxBytes) {
        rejected.push(`${asset.fileName ?? `${type} ${index + 1}`} exceeds ${formatMegabytes(maxBytes)}`);
        return;
      }

      normalized.push({
        id: `${Date.now()}-${index}`,
        uri: asset.uri,
        type,
        mimeType,
        fileName: asset.fileName ?? `media-${Date.now()}-${index}.${ext}`,
        width: asset.width,
        size: size > 0 ? size : undefined,
        file: (asset as { file?: Blob }).file,
      });
    });

    if (rejected.length > 0) {
      showError(rejected.slice(0, 2).join('\n'));
    }

    if (normalized.length === 0) return;

    setMediaItems((prev) => [...prev, ...normalized].slice(0, MAX_MEDIA_COUNT));
  };

  const removeMediaAt = (index: number) => {
    setMediaItems((prev) => prev.filter((_, i) => i !== index));
  };

  const pickMusicFile = async () => {
    if (!token) {
      showInfo('Please sign in before adding music.');
      router.push('/(auth)/login');
      return;
    }

    const result = await DocumentPicker.getDocumentAsync({
      type: 'audio/*',
      multiple: false,
      copyToCacheDirectory: true,
    });

    if (result.canceled) return;

    const asset = result.assets[0];
    if (!asset) return;

    const fileName = asset.name || `music-${Date.now()}.mp3`;
    const mimeType = inferAudioMime(fileName, asset.mimeType);
    const size = Number(asset.size ?? 0);

    if (!isSupportedAudioFile(fileName, mimeType)) {
      showError('Choose a supported audio file: MP3, M4A, AAC, WAV, OGG, FLAC, or WEBM.');
      return;
    }

    if (size > 0 && size > MAX_AUDIO_UPLOAD_BYTES) {
      showError(`${fileName} exceeds ${formatMegabytes(MAX_AUDIO_UPLOAD_BYTES)}.`);
      return;
    }

    setMusicFile({
      id: `${Date.now()}-music`,
      uri: asset.uri,
      mimeType,
      fileName,
      size: size > 0 ? size : undefined,
      file: (asset as { file?: Blob }).file,
    });
    setMusicUrl('');
    setShowMusicLinkInput(false);
    if (!musicTitle.trim()) {
      setMusicTitle(fileName.replace(/\.[^.]+$/, ''));
    }
  };

  const prepareImageUpload = async (
    item: SelectedMediaItem,
  ): Promise<{ uri: string; name: string; type: string; file?: Blob }> => {
    if (item.mimeType.toLowerCase().includes('gif')) {
      return {
        uri: item.uri,
        name: item.fileName,
        type: item.mimeType,
        file: item.file,
      };
    }

    try {
      const actions =
        item.width && item.width > MAX_UPLOAD_IMAGE_WIDTH ? [{ resize: { width: MAX_UPLOAD_IMAGE_WIDTH } }] : [];
      const compressed = await ImageManipulator.manipulateAsync(item.uri, actions, {
        compress: 0.75,
        format: ImageManipulator.SaveFormat.JPEG,
      });
      return {
        uri: compressed.uri,
        name: item.fileName.replace(/\.[^.]+$/, '.jpg'),
        type: DEFAULT_IMAGE_MIME,
      };
    } catch {
      return {
        uri: item.uri,
        name: item.fileName,
        type: item.mimeType,
        file: item.file,
      };
    }
  };

  const buildQueueFiles = async (): Promise<UploadQueueFile[]> => {
    const files: UploadQueueFile[] = [];

    for (const item of mediaItems) {
      const prepared =
        item.type === 'image'
          ? await prepareImageUpload(item)
          : {
              uri: item.uri,
              name: item.fileName,
              type: item.mimeType,
              file: item.file,
            };

      files.push({
        id: item.id,
        uri: prepared.uri,
        name: prepared.name,
        type: prepared.type,
        resourceType: item.type,
        size: item.size,
        file: prepared.file,
      });
    }

    return files;
  };

  const handleCreatePost = async () => {
    if (!canSubmit) {
      showError('Add a title, body, media, or music.');
      return;
    }

    if (!token) {
      showInfo('Please sign in to create a post.');
      router.push('/(auth)/login');
      return;
    }

    setIsLoading(true);
    try {
      const caption = composePostContent(title, body);
      const trimmedMusicUrl = musicUrl.trim();
      const hasMusicMetadata = Boolean(musicFile || trimmedMusicUrl || musicTitle.trim() || musicArtist.trim());

      if (hasMusicMetadata && !musicFile && !trimmedMusicUrl) {
        showError('Choose an audio file or add a music URL before saving music details.');
        return;
      }

      if (trimmedMusicUrl && !isSupportedAudioUrl(trimmedMusicUrl)) {
        showError('Music URL must point to a supported audio file.');
        return;
      }

      const files = await buildQueueFiles();

      enqueuePostUpload({
        caption,
        visibility,
        media: files,
        music: hasMusicMetadata
          ? {
              url: musicFile ? null : trimmedMusicUrl,
              title: musicTitle.trim() || null,
              artist: musicArtist.trim() || null,
              file: musicFile
                ? {
                    id: musicFile.id,
                    uri: musicFile.uri,
                    name: musicFile.fileName,
                    type: musicFile.mimeType,
                    resourceType: 'audio',
                    size: musicFile.size,
                    file: musicFile.file,
                  }
                : undefined,
            }
          : null,
      });

      showSuccess('Post queued. We will let you know when it is created.', 'Upload started');
      setTitle('');
      setBody('');
      setMediaItems([]);
      setMusicFile(null);
      setMusicUrl('');
      setMusicTitle('');
      setMusicArtist('');
      setShowMusicLinkInput(false);
      setVisibility('public');
      router.replace('/(tabs)/home');
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Failed to queue post';
      showError(message);
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={{ flex: 1, backgroundColor }}>
      <ScrollView style={styles.container} contentContainerStyle={styles.content} bounces={false}>
        <View style={[styles.userInfoCard, { backgroundColor: card, borderColor: border }]}>
          <View style={[styles.avatar, { backgroundColor: brand }]}>
            {profilePictureUrl ? (
              <Image source={{ uri: profilePictureUrl }} style={styles.avatarImage} resizeMode="cover" />
            ) : (
              <Text style={styles.avatarText}>{user?.name?.charAt(0).toUpperCase() || '?'}</Text>
            )}
          </View>
          <View style={styles.userDetails}>
            <Text style={[styles.userName, { color: textColor }]}>{user?.name || 'User'}</Text>
            <Text style={[styles.userRole, { color: textSecondary }]}>
              {' '}
              {user?.role === 'player' ? 'Player' : 'Scout'}{' '}
            </Text>
          </View>
          <TouchableOpacity
            style={[
              styles.visibilityButton,
              {
                backgroundColor: visibility === 'public' ? brand : card,
                borderColor: border,
              },
            ]}
            onPress={() => setVisibility(visibility === 'public' ? 'private' : 'public')}
          >
            <Ionicons
              name={visibility === 'public' ? 'globe' : 'lock-closed'}
              size={16}
              color={visibility === 'public' ? '#fff' : textSecondary}
            />
            <Text
              style={[
                styles.visibilityText,
                {
                  color: visibility === 'public' ? '#fff' : textSecondary,
                },
              ]}
            >
              {visibility === 'public' ? 'Public' : 'Private'}
            </Text>
          </TouchableOpacity>
        </View>

        <View style={[styles.card, { backgroundColor: card, borderColor: border }]}>
          <TextInput
            style={[styles.titleInput, { color: textColor, borderBottomColor: border }]}
            placeholder="Title"
            placeholderTextColor={textSecondary}
            value={title}
            onChangeText={setTitle}
            maxLength={TITLE_MAX_LENGTH}
          />
          <TextInput
            style={[styles.captionInput, { color: textColor }]}
            placeholder="Write your post body..."
            placeholderTextColor={textSecondary}
            value={body}
            onChangeText={setBody}
            multiline
            maxLength={BODY_MAX_LENGTH}
          />
          <Text style={[styles.charCount, { color: textSecondary }]}>
            {body.length}/{BODY_MAX_LENGTH}
          </Text>
        </View>

        <View style={[styles.card, { backgroundColor: card, borderColor: border }]}>
          <View style={styles.mediaHeaderRow}>
            <Text style={[styles.sectionTitle, { color: textColor }]}>Add Media</Text>
            <TouchableOpacity
              style={[styles.pickButton, { backgroundColor: brand, opacity: isLoading ? 0.7 : 1 }]}
              onPress={openGallery}
              disabled={isLoading}
            >
              <Ionicons name="images" size={16} color="#fff" />
              <Text style={styles.pickButtonText}>Choose from Gallery</Text>
            </TouchableOpacity>
          </View>

          <Text style={[styles.mediaHint, { color: mediaItems.length > 0 ? brand : textSecondary }]}>
            {mediaStatusText}
          </Text>

          {mediaItems.length > 0 ? (
            <View style={styles.mediaGrid}>
              {mediaItems.map((item, index) => (
                <View key={item.id} style={styles.mediaItem}>
                  {item.type === 'image' ? (
                    <Image source={{ uri: item.uri }} style={styles.mediaImage} resizeMode="cover" />
                  ) : (
                    <View style={styles.videoPreview}>
                      <Ionicons name="videocam" size={26} color="#fff" />
                    </View>
                  )}

                  <View style={styles.mediaBadge}>
                    <Text style={styles.mediaBadgeText}>{item.type.toUpperCase()}</Text>
                  </View>

                  <TouchableOpacity
                    style={styles.removeMediaButton}
                    onPress={() => removeMediaAt(index)}
                    disabled={isLoading}
                    hitSlop={{ top: 8, right: 8, bottom: 8, left: 8 }}
                  >
                    <Ionicons name="close-circle" size={20} color="#fff" />
                  </TouchableOpacity>
                </View>
              ))}
            </View>
          ) : (
            <View style={[styles.emptyMedia, { borderColor: border }]}>
              <Ionicons name="image-outline" size={18} color={textSecondary} />
              <Text style={[styles.emptyMediaText, { color: textSecondary }]}>No media selected yet</Text>
            </View>
          )}
        </View>

        <View style={[styles.card, { backgroundColor: card, borderColor: border }]}>
          <View style={styles.musicHeaderRow}>
            <View style={styles.musicHeaderTitle}>
              <Ionicons name="musical-notes" size={17} color={brand} />
              <Text style={[styles.sectionTitle, { color: textColor }]}>Music</Text>
            </View>
            {musicFile || musicUrl || musicTitle || musicArtist ? (
              <TouchableOpacity
                onPress={() => {
                  setMusicFile(null);
                  setMusicUrl('');
                  setMusicTitle('');
                  setMusicArtist('');
                  setShowMusicLinkInput(false);
                }}
                activeOpacity={0.75}
              >
                <Text style={[styles.clearMusicText, { color: brand }]}>Clear</Text>
              </TouchableOpacity>
            ) : null}
          </View>
          <TouchableOpacity
            style={[styles.musicPickerButton, { borderColor: border, backgroundColor: `${brand}12` }]}
            onPress={pickMusicFile}
            activeOpacity={0.78}
            disabled={isLoading}
          >
            <View style={[styles.musicPickerIcon, { backgroundColor: brand }]}>
              <Ionicons name="musical-note" size={16} color="#fff" />
            </View>
            <View style={styles.musicPickerTextWrap}>
              <Text style={[styles.musicPickerTitle, { color: textColor }]} numberOfLines={1}>
                {musicFile ? musicFile.fileName : 'Choose audio file'}
              </Text>
              <Text style={[styles.musicPickerSubtitle, { color: textSecondary }]} numberOfLines={1}>
                {musicFile?.size ? `${formatMegabytes(musicFile.size)} selected` : 'MP3, M4A, WAV, OGG, FLAC'}
              </Text>
            </View>
            <Ionicons name="chevron-forward" size={18} color={textSecondary} />
          </TouchableOpacity>

          {!musicFile ? (
            <TouchableOpacity
              style={styles.musicLinkToggle}
              onPress={() => setShowMusicLinkInput((prev) => !prev)}
              activeOpacity={0.75}
            >
              <Ionicons name="link" size={14} color={brand} />
              <Text style={[styles.musicLinkToggleText, { color: brand }]}>
                {showMusicLinkInput ? 'Hide link option' : 'Use audio link instead'}
              </Text>
            </TouchableOpacity>
          ) : null}

          {showMusicLinkInput && !musicFile ? (
            <TextInput
              style={[styles.musicInput, { color: textColor, borderColor: border }]}
              placeholder="Audio file URL (.mp3, .m4a, .wav...)"
              placeholderTextColor={textSecondary}
              value={musicUrl}
              onChangeText={setMusicUrl}
              autoCapitalize="none"
              autoCorrect={false}
            />
          ) : null}
          <View style={styles.musicMetaRow}>
            <TextInput
              style={[styles.musicInput, styles.musicMetaInput, { color: textColor, borderColor: border }]}
              placeholder="Track title"
              placeholderTextColor={textSecondary}
              value={musicTitle}
              onChangeText={setMusicTitle}
              maxLength={160}
            />
            <TextInput
              style={[styles.musicInput, styles.musicMetaInput, { color: textColor, borderColor: border }]}
              placeholder="Artist"
              placeholderTextColor={textSecondary}
              value={musicArtist}
              onChangeText={setMusicArtist}
              maxLength={160}
            />
          </View>
        </View>

        <View style={[styles.infoBox, { backgroundColor: `${brand}15`, borderColor: brand }]}>
          <Ionicons name="information-circle" size={16} color={brand} />
          <Text style={[styles.infoText, { color: brand }]}>Posts respect your selected visibility setting.</Text>
        </View>
      </ScrollView>

      <View style={[styles.footer, { borderTopColor: border, backgroundColor }]}>
        <TouchableOpacity
          style={[
            styles.createButton,
            {
              backgroundColor: brand,
              opacity: isLoading || !canPost ? 0.6 : 1,
            },
          ]}
          onPress={handleCreatePost}
          disabled={isLoading || !canPost}
        >
          {isLoading ? (
            <View style={styles.submitLoadingRow}>
              <ActivityIndicator color="#fff" />
              <Text style={styles.createButtonText}>Queueing...</Text>
            </View>
          ) : (
            <Text style={styles.createButtonText}>Post</Text>
          )}
        </TouchableOpacity>
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  content: {
    flexGrow: 1,
    paddingHorizontal: 14,
    paddingTop: 12,
    paddingBottom: 96,
    gap: 12,
  },
  userInfoCard: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingVertical: 12,
    gap: 12,
    borderWidth: 1,
    borderRadius: 12,
  },
  avatar: {
    width: 40,
    height: 40,
    borderRadius: 20,
    justifyContent: 'center',
    alignItems: 'center',
    overflow: 'hidden',
  },
  avatarImage: {
    width: '100%',
    height: '100%',
  },
  avatarText: {
    color: '#fff',
    fontSize: 18,
    fontWeight: '600',
  },
  userDetails: {
    flex: 1,
  },
  userName: {
    fontSize: 14,
    fontWeight: '600',
  },
  userRole: {
    fontSize: 12,
  },
  visibilityButton: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 16,
    borderWidth: 1,
    gap: 4,
  },
  visibilityText: {
    fontSize: 12,
    fontWeight: '500',
  },
  card: {
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  titleInput: {
    fontSize: 16,
    fontWeight: '700',
    paddingBottom: 10,
    marginBottom: 10,
    borderBottomWidth: 1,
  },
  captionInput: {
    fontSize: 16,
    lineHeight: 24,
    minHeight: 120,
    textAlignVertical: 'top',
  },
  charCount: {
    marginTop: 8,
    fontSize: 12,
    textAlign: 'right',
  },
  mediaHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 10,
  },
  musicHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  musicHeaderTitle: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
  },
  clearMusicText: {
    fontSize: 12,
    fontWeight: '700',
  },
  sectionTitle: {
    fontSize: 14,
    fontWeight: '600',
  },
  pickButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    borderRadius: 18,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  pickButtonText: {
    color: '#fff',
    fontSize: 12,
    fontWeight: '600',
  },
  mediaHint: {
    fontSize: 12,
    marginTop: 8,
  },
  musicPickerButton: {
    marginTop: 12,
    minHeight: 58,
    borderWidth: 1,
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 10,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  musicPickerIcon: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: 'center',
    justifyContent: 'center',
  },
  musicPickerTextWrap: {
    flex: 1,
    minWidth: 0,
  },
  musicPickerTitle: {
    fontSize: 14,
    fontWeight: '700',
  },
  musicPickerSubtitle: {
    marginTop: 2,
    fontSize: 12,
  },
  musicLinkToggle: {
    alignSelf: 'flex-start',
    marginTop: 10,
    minHeight: 28,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  musicLinkToggleText: {
    fontSize: 12,
    fontWeight: '700',
  },
  musicInput: {
    marginTop: 10,
    borderWidth: 1,
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
  },
  musicMetaRow: {
    flexDirection: 'row',
    gap: 8,
  },
  musicMetaInput: {
    flex: 1,
  },
  mediaGrid: {
    marginTop: 12,
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  mediaItem: {
    width: '31.5%',
    aspectRatio: 1,
    borderRadius: 8,
    overflow: 'hidden',
    position: 'relative',
  },
  mediaImage: {
    width: '100%',
    height: '100%',
  },
  videoPreview: {
    width: '100%',
    height: '100%',
    backgroundColor: '#111827',
    justifyContent: 'center',
    alignItems: 'center',
  },
  mediaBadge: {
    position: 'absolute',
    left: 6,
    bottom: 6,
    paddingHorizontal: 6,
    paddingVertical: 3,
    borderRadius: 999,
    backgroundColor: 'rgba(0,0,0,0.7)',
  },
  mediaBadgeText: {
    color: '#fff',
    fontSize: 10,
    fontWeight: '700',
  },
  uploadOverlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: 'rgba(0,0,0,0.35)',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 6,
  },
  uploadOverlayText: {
    color: '#fff',
    fontSize: 11,
    fontWeight: '700',
  },
  removeMediaButton: {
    position: 'absolute',
    top: 6,
    right: 6,
  },
  uploadErrorBadge: {
    position: 'absolute',
    top: 6,
    left: 6,
    backgroundColor: '#dc2626',
    minHeight: 22,
    borderRadius: 999,
    paddingHorizontal: 6,
    paddingVertical: 4,
    flexDirection: 'row',
    gap: 3,
    justifyContent: 'center',
    alignItems: 'center',
  },
  uploadErrorText: {
    color: '#fff',
    fontSize: 10,
    fontWeight: '700',
  },
  emptyMedia: {
    marginTop: 12,
    borderWidth: 1,
    borderStyle: 'dashed',
    borderRadius: 10,
    paddingVertical: 20,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  emptyMediaText: {
    fontSize: 12,
  },
  infoBox: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: 8,
    borderWidth: 1,
    gap: 8,
  },
  infoText: {
    flex: 1,
    fontSize: 12,
    lineHeight: 16,
  },
  footer: {
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderTopWidth: 1,
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
  },
  createButton: {
    paddingVertical: 12,
    paddingHorizontal: 16,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  createButtonText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: '600',
  },
  submitLoadingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
});
