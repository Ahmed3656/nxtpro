import React, { useState } from 'react';
import { Animated, Modal, Platform, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import DateTimePicker from '@react-native-community/datetimepicker';

import { Ionicons } from '@expo/vector-icons';

import { useThemeColor } from '@/hooks/useThemeColor';

interface DatePickerInputProps {
  label: string;
  value: Date | null;
  onChange: (date: Date) => void;
  error?: string;
  maximumDate?: Date;
  minimumDate?: Date;
}

export function DatePickerInput({ label, value, onChange, error, maximumDate, minimumDate }: DatePickerInputProps) {
  const [show, setShow] = useState(false);
  const [slideAnim] = useState(new Animated.Value(300));

  const textColor = useThemeColor({}, 'text');
  const inputBg = useThemeColor({}, 'input');
  const border = useThemeColor({}, 'border');
  const icon = useThemeColor({}, 'icon');
  const destructive = useThemeColor({}, 'destructive');
  const card = useThemeColor({}, 'card');

  const formatDate = (date: Date | null): string => {
    if (!date) return '';
    const day = date.getDate().toString().padStart(2, '0');
    const month = (date.getMonth() + 1).toString().padStart(2, '0');
    const year = date.getFullYear();
    return `${day}/${month}/${year}`;
  };

  const handleOpen = () => {
    setShow(true);
    if (Platform.OS === 'ios') {
      Animated.spring(slideAnim, {
        toValue: 0,
        useNativeDriver: true,
        tension: 65,
        friction: 11,
      }).start();
    }
  };

  const handleClose = () => {
    if (Platform.OS === 'ios') {
      Animated.timing(slideAnim, {
        toValue: 300,
        duration: 250,
        useNativeDriver: true,
      }).start(() => setShow(false));
    } else {
      setShow(false);
    }
  };

  const handleChange = (event: any, selectedDate?: Date) => {
    if (Platform.OS === 'android') {
      setShow(false);
    }
    if (selectedDate) {
      onChange(selectedDate);
    }
  };

  return (
    <View style={styles.container}>
      <Text style={[styles.label, { color: textColor }]}>{label}</Text>
      <TouchableOpacity
        onPress={handleOpen}
        style={[styles.inputContainer, { backgroundColor: inputBg, borderColor: error ? destructive : border }]}
      >
        <Ionicons name="calendar-outline" size={20} color={icon} style={styles.icon} />
        <Text style={[styles.dateText, { color: value ? textColor : icon }]}>
          {value ? formatDate(value) : 'Select date of birth'}
        </Text>
        <Ionicons name="chevron-down" size={20} color={icon} />
      </TouchableOpacity>
      {error && <Text style={[styles.errorText, { color: destructive }]}>{error}</Text>}

      {/* Android native picker */}
      {show && Platform.OS === 'android' && (
        <DateTimePicker
          value={value || new Date()}
          mode="date"
          display="default"
          onChange={handleChange}
          maximumDate={maximumDate}
          minimumDate={minimumDate}
        />
      )}

      {/* iOS modal with animation */}
      {Platform.OS === 'ios' && (
        <Modal visible={show} transparent={true} animationType="fade" onRequestClose={handleClose}>
          <TouchableOpacity style={styles.iosModalOverlay} activeOpacity={1} onPress={handleClose}>
            <Animated.View style={[styles.iosModal, { backgroundColor: card, transform: [{ translateY: slideAnim }] }]}>
              <View style={[styles.iosModalHeader, { borderBottomColor: border }]}>
                <TouchableOpacity onPress={handleClose}>
                  <Text style={[styles.iosModalButton, { color: destructive }]}>Cancel</Text>
                </TouchableOpacity>
                <TouchableOpacity onPress={handleClose}>
                  <Text style={[styles.iosModalButton, { color: textColor }]}>Done</Text>
                </TouchableOpacity>
              </View>
              <View style={styles.iosPickerWrapper}>
                <DateTimePicker
                  value={value || new Date()}
                  mode="date"
                  display="spinner"
                  onChange={handleChange}
                  maximumDate={maximumDate}
                  minimumDate={minimumDate}
                  textColor={textColor}
                  style={styles.iosDatePicker}
                />
              </View>
            </Animated.View>
          </TouchableOpacity>
        </Modal>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    gap: 8,
  },
  label: {
    fontSize: 14,
    fontWeight: '600',
  },
  inputContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 12,
    borderWidth: 1,
    paddingHorizontal: 16,
    height: 52,
  },
  icon: {
    marginRight: 12,
  },
  dateText: {
    flex: 1,
    fontSize: 16,
  },
  errorText: {
    fontSize: 12,
  },
  iosModalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.5)',
    justifyContent: 'flex-end',
  },
  iosModal: {
    borderTopLeftRadius: 16,
    borderTopRightRadius: 16,
    paddingBottom: 34,
    height: 320,
  },
  iosModalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: 1,
  },
  iosModalButton: {
    fontSize: 16,
    fontWeight: '600',
  },
  iosDatePicker: {
    height: 216,
    width: '100%',
  },
  iosPickerWrapper: {
    alignItems: 'center',
    justifyContent: 'center',
    flex: 1,
  },
});
