import { useEffect, useState } from 'react';
import {
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';

import { useThemeColor } from '@/hooks/useThemeColor';

interface RequestMessageModalProps {
  visible: boolean;
  recipientName?: string;
  isSubmitting?: boolean;
  onCancel: () => void;
  onSubmit: (message?: string) => void;
}

const MAX_MESSAGE_LENGTH = 1000;

export function RequestMessageModal({
  visible,
  recipientName,
  isSubmitting = false,
  onCancel,
  onSubmit,
}: RequestMessageModalProps) {
  const [message, setMessage] = useState('');
  const background = useThemeColor({}, 'background');
  const card = useThemeColor({}, 'card');
  const text = useThemeColor({}, 'text');
  const mutedForeground = useThemeColor({}, 'mutedForeground');
  const border = useThemeColor({}, 'border');
  const brand = useThemeColor({}, 'brand');
  const brandForeground = useThemeColor({}, 'brandForeground');

  useEffect(() => {
    if (!visible) {
      setMessage('');
    }
  }, [visible]);

  const trimmed = message.trim();

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onCancel}>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={styles.overlay}>
        <Pressable style={StyleSheet.absoluteFill} onPress={isSubmitting ? undefined : onCancel} />
        <View style={[styles.sheet, { backgroundColor: card, borderColor: border }]}>
          <Text style={[styles.title, { color: text }]}>Add a request message</Text>
          <Text style={[styles.subtitle, { color: mutedForeground }]}>
            {recipientName ? `Introduce yourself to ${recipientName}.` : 'Introduce yourself to the scout.'}
          </Text>

          <TextInput
            value={message}
            onChangeText={setMessage}
            editable={!isSubmitting}
            multiline
            maxLength={MAX_MESSAGE_LENGTH}
            placeholder="Optional message"
            placeholderTextColor={mutedForeground}
            style={[styles.input, { backgroundColor: background, borderColor: border, color: text }]}
            textAlignVertical="top"
          />

          <Text style={[styles.count, { color: mutedForeground }]}>
            {message.length}/{MAX_MESSAGE_LENGTH}
          </Text>

          <View style={styles.actions}>
            <TouchableOpacity
              style={[styles.secondaryButton, { borderColor: border }]}
              activeOpacity={0.75}
              disabled={isSubmitting}
              onPress={() => onSubmit(undefined)}
            >
              <Text style={[styles.secondaryText, { color: text }]}>Skip</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.primaryButton, { backgroundColor: brand }]}
              activeOpacity={0.75}
              disabled={isSubmitting}
              onPress={() => onSubmit(trimmed || undefined)}
            >
              <Text style={[styles.primaryText, { color: brandForeground }]}>
                {isSubmitting ? 'Sending...' : trimmed ? 'Send Request' : 'Request'}
              </Text>
            </TouchableOpacity>
          </View>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    justifyContent: 'center',
    padding: 20,
    backgroundColor: 'rgba(0,0,0,0.42)',
  },
  sheet: {
    borderWidth: 1,
    borderRadius: 12,
    padding: 16,
    gap: 10,
  },
  title: {
    fontSize: 18,
    fontWeight: '700',
  },
  subtitle: {
    fontSize: 13,
    lineHeight: 18,
  },
  input: {
    minHeight: 110,
    maxHeight: 170,
    borderWidth: 1,
    borderRadius: 10,
    padding: 12,
    fontSize: 15,
    lineHeight: 20,
  },
  count: {
    alignSelf: 'flex-end',
    fontSize: 12,
  },
  actions: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: 10,
  },
  secondaryButton: {
    borderWidth: 1,
    borderRadius: 8,
    minWidth: 82,
    paddingHorizontal: 14,
    paddingVertical: 10,
    alignItems: 'center',
  },
  primaryButton: {
    borderRadius: 8,
    minWidth: 116,
    paddingHorizontal: 14,
    paddingVertical: 10,
    alignItems: 'center',
  },
  secondaryText: {
    fontSize: 14,
    fontWeight: '700',
  },
  primaryText: {
    fontSize: 14,
    fontWeight: '700',
  },
});
