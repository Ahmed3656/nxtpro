import React from 'react';
import { Image, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { User } from '@/types';

import * as Haptics from 'expo-haptics';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';

import { Colors } from '@/constants';

interface ChatHeaderProps {
  theme: 'light' | 'dark';
  chatParticipant: User;
  onChatHeaderPress: () => void;
}

export function ChatHeader({ theme, chatParticipant, onChatHeaderPress }: ChatHeaderProps) {
  const colors = Colors[theme];
  const router = useRouter();

  const handleBack = () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    if (router.canGoBack()) {
      router.back();
    } else {
      router.replace('/(tabs)/home');
    }
  };

  const handleChatHeaderPress = () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    onChatHeaderPress();
  };

  return (
    <SafeAreaView
      edges={['top']}
      style={[styles.header, { backgroundColor: colors.background + 'F2', borderBottomColor: colors.border }]}
    >
      <View style={styles.container}>
        <TouchableOpacity onPress={handleBack} style={styles.backButton}>
          <Ionicons name="chevron-back" size={28} color={colors.text} />
        </TouchableOpacity>

        <TouchableOpacity style={styles.chatInfoSection} onPress={handleChatHeaderPress} activeOpacity={0.7}>
          <View style={[styles.chatAvatar, { backgroundColor: colors.brand }]}>
            {chatParticipant.avatar ? (
              <Image source={{ uri: chatParticipant.avatar }} style={styles.chatAvatarImage} resizeMode="cover" />
            ) : (
              <Text style={[styles.chatAvatarText, { color: colors.brandForeground }]}>
                {chatParticipant.name.charAt(0).toUpperCase()}
              </Text>
            )}
          </View>
          <View style={styles.chatTextInfo}>
            <Text style={[styles.chatName, { color: colors.text }]} numberOfLines={1}>
              {chatParticipant.name}
            </Text>
            <Text style={[styles.chatPosition, { color: colors.mutedForeground }]} numberOfLines={1}>
              {chatParticipant.position}
            </Text>
          </View>
          <Ionicons name="information-circle" size={24} color={colors.mutedForeground} style={styles.chatChevron} />
        </TouchableOpacity>

        <View style={{ width: 40 }} />
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  header: {
    width: '100%',
    borderBottomWidth: 1,
  },
  container: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    height: 56,
    paddingHorizontal: 16,
    maxWidth: 512,
    width: '100%',
    alignSelf: 'center',
  },
  backButton: {
    padding: 4,
  },
  chatInfoSection: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    marginLeft: 8,
  },
  chatAvatar: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  chatAvatarImage: {
    width: '100%',
    height: '100%',
  },
  chatAvatarText: {
    fontSize: 15,
    fontWeight: '600',
  },
  chatTextInfo: {
    flex: 1,
    marginLeft: 10,
  },
  chatName: {
    fontSize: 15,
    fontWeight: '600',
  },
  chatPosition: {
    fontSize: 12,
    marginTop: 1,
  },
  chatIcon: {
    marginLeft: 4,
  },
  chatChevron: {
    marginLeft: 4,
  },
});
