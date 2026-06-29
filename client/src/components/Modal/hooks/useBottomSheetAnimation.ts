import { useEffect, useRef } from 'react';
import { Animated, Dimensions } from 'react-native';

const { height: SCREEN_HEIGHT } = Dimensions.get('window');
const EXTENSION_OFFSET = 25;

export function useBottomSheetAnimation(visible: boolean, onClosed: () => void) {
  const slideAnim = useRef(new Animated.Value(SCREEN_HEIGHT)).current;
  const fadeAnim = useRef(new Animated.Value(0)).current;
  const panY = useRef(new Animated.Value(0)).current;

  const runClose = () => {
    Animated.parallel([
      Animated.timing(slideAnim, {
        toValue: SCREEN_HEIGHT,
        duration: 250,
        useNativeDriver: true,
      }),
      Animated.timing(fadeAnim, {
        toValue: 0,
        duration: 200,
        useNativeDriver: true,
      }),
    ]).start(() => {
      panY.setValue(0);
      onClosed();
    });
  };

  useEffect(() => {
    if (visible) {
      slideAnim.setValue(SCREEN_HEIGHT);
      fadeAnim.setValue(0);
      panY.setValue(0);

      Animated.parallel([
        Animated.spring(slideAnim, {
          toValue: EXTENSION_OFFSET,
          useNativeDriver: true,
          tension: 65,
          friction: 9,
        }),
        Animated.timing(fadeAnim, {
          toValue: 1,
          duration: 200,
          useNativeDriver: true,
        }),
      ]).start();
    } else {
      runClose();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible, fadeAnim, panY, slideAnim]);

  return { slideAnim, fadeAnim, panY, runClose };
}
