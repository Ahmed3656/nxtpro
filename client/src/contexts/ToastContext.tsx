import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { Animated, StyleSheet, Text, View } from 'react-native';

import { Ionicons } from '@expo/vector-icons';

import { useThemeColor } from '@/hooks/useThemeColor';

export type ToastType = 'success' | 'warning' | 'info' | 'error';

interface ToastOptions {
  message: string;
  title?: string;
  type?: ToastType;
  duration?: number;
}

interface ToastContextValue {
  showToast: (options: ToastOptions) => void;
  success: (message: string, title?: string) => void;
  warning: (message: string, title?: string) => void;
  info: (message: string, title?: string) => void;
  error: (message: string, title?: string) => void;
}

interface ToastState {
  message: string;
  title?: string;
  type: ToastType;
  visible: boolean;
}

const ToastContext = createContext<ToastContextValue | null>(null);

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [toast, setToast] = useState<ToastState>({
    message: '',
    title: undefined,
    type: 'info',
    visible: false,
  });

  const card = useThemeColor({}, 'card');
  const cardForeground = useThemeColor({}, 'cardForeground');
  const border = useThemeColor({}, 'border');
  const success = useThemeColor({}, 'success');
  const destructive = useThemeColor({}, 'destructive');
  const brand = useThemeColor({}, 'brand');

  const translateY = useRef(new Animated.Value(-120)).current;
  const opacity = useRef(new Animated.Value(0)).current;
  const hideTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (hideTimeoutRef.current) {
        clearTimeout(hideTimeoutRef.current);
      }
    };
  }, []);

  const hideToast = useCallback(() => {
    Animated.parallel([
      Animated.timing(translateY, {
        toValue: -120,
        duration: 220,
        useNativeDriver: true,
      }),
      Animated.timing(opacity, {
        toValue: 0,
        duration: 180,
        useNativeDriver: true,
      }),
    ]).start(() => {
      setToast((prev) => ({ ...prev, visible: false }));
    });
  }, [opacity, translateY]);

  const showToast = useCallback(
    ({ message, title, type = 'info', duration = 2600 }: ToastOptions) => {
      if (hideTimeoutRef.current) {
        clearTimeout(hideTimeoutRef.current);
      }

      setToast({ message, title, type, visible: true });

      translateY.setValue(-120);
      opacity.setValue(0);

      Animated.parallel([
        Animated.spring(translateY, {
          toValue: 0,
          useNativeDriver: true,
          tension: 80,
          friction: 12,
        }),
        Animated.timing(opacity, {
          toValue: 1,
          duration: 180,
          useNativeDriver: true,
        }),
      ]).start(() => {
        hideTimeoutRef.current = setTimeout(hideToast, duration);
      });
    },
    [hideToast, opacity, translateY],
  );

  const value = useMemo<ToastContextValue>(
    () => ({
      showToast,
      success: (message, title = 'Success') => showToast({ message, title, type: 'success' }),
      warning: (message, title = 'Warning') => showToast({ message, title, type: 'warning' }),
      info: (message, title = 'Info') => showToast({ message, title, type: 'info' }),
      error: (message, title = 'Error') => showToast({ message, title, type: 'error' }),
    }),
    [showToast],
  );

  const typeConfig: Record<ToastType, { color: string; icon: keyof typeof Ionicons.glyphMap }> = {
    success: { color: success, icon: 'checkmark-circle' },
    warning: { color: '#f59e0b', icon: 'warning' },
    info: { color: brand, icon: 'information-circle' },
    error: { color: destructive, icon: 'close-circle' },
  };

  const activeType = typeConfig[toast.type];

  return (
    <ToastContext.Provider value={value}>
      {children}
      {toast.visible && (
        <View pointerEvents="none" style={styles.container}>
          <Animated.View
            style={[
              styles.toast,
              {
                backgroundColor: card,
                borderColor: border,
                opacity,
                transform: [{ translateY }],
              },
            ]}
          >
            <View style={[styles.accent, { backgroundColor: activeType.color }]} />
            <View style={styles.iconWrap}>
              <Ionicons name={activeType.icon} size={20} color={activeType.color} />
            </View>
            <View style={styles.content}>
              {toast.title ? <Text style={[styles.title, { color: cardForeground }]}>{toast.title}</Text> : null}
              <Text style={[styles.message, { color: cardForeground }]}>{toast.message}</Text>
            </View>
          </Animated.View>
        </View>
      )}
    </ToastContext.Provider>
  );
}

export function useToast(): ToastContextValue {
  const context = useContext(ToastContext);
  if (!context) {
    throw new Error('useToast must be used within a ToastProvider');
  }
  return context;
}

const styles = StyleSheet.create({
  container: {
    position: 'absolute',
    top: 56,
    left: 12,
    right: 12,
    zIndex: 9999,
  },
  toast: {
    borderWidth: 1,
    borderRadius: 12,
    minHeight: 64,
    flexDirection: 'row',
    alignItems: 'center',
    overflow: 'hidden',
  },
  accent: {
    width: 4,
    alignSelf: 'stretch',
  },
  iconWrap: {
    width: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  content: {
    flex: 1,
    paddingVertical: 12,
    paddingRight: 12,
  },
  title: {
    fontSize: 14,
    fontWeight: '700',
    marginBottom: 2,
  },
  message: {
    fontSize: 13,
    lineHeight: 18,
  },
});
