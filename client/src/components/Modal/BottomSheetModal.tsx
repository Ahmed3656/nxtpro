import { ReactNode } from 'react';
import { Animated, Modal, StyleSheet, TouchableWithoutFeedback, View } from 'react-native';

import { useThemeColor } from '@/hooks/useThemeColor';

import { useBottomSheetAnimation, useBottomSheetPanResponder } from './hooks';

interface BottomSheetModalProps {
  visible: boolean;
  onClose: () => void;
  children: ReactNode;
}

export function BottomSheetModal({ visible, onClose, children }: BottomSheetModalProps) {
  const cardColor = useThemeColor({}, 'card');
  const borderColor = useThemeColor({}, 'border');

  const { slideAnim, fadeAnim, panY, runClose } = useBottomSheetAnimation(visible, onClose);
  const panResponder = useBottomSheetPanResponder({ slideAnim, fadeAnim, panY, onClose });

  return (
    <Modal visible={visible} transparent animationType="none" statusBarTranslucent>
      <View style={styles.container}>
        <TouchableWithoutFeedback onPress={runClose}>
          <Animated.View style={[styles.backdrop, { opacity: fadeAnim }]} />
        </TouchableWithoutFeedback>

        <Animated.View
          style={[
            styles.sheet,
            { backgroundColor: cardColor, transform: [{ translateY: Animated.add(slideAnim, panY) }] },
          ]}
        >
          <View style={styles.handle} {...panResponder.panHandlers}>
            <View style={[styles.handleBar, { backgroundColor: borderColor }]} />
          </View>

          {children}
        </Animated.View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    justifyContent: 'flex-end',
  },
  backdrop: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(0,0,0,0.5)',
  },
  sheet: {
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    paddingBottom: 75,
    maxHeight: '85%',
  },
  handle: {
    alignItems: 'center',
    paddingVertical: 16,
  },
  handleBar: {
    width: 40,
    height: 5,
    borderRadius: 3,
    opacity: 0.4,
  },
});
