import { StyleSheet, Text, TouchableOpacity } from 'react-native';

import { useThemeColor } from '@/hooks/useThemeColor';

export function LoadMoreButton() {
  const borderColor = useThemeColor({}, 'border');
  const textColor = useThemeColor({}, 'text');

  return (
    <TouchableOpacity
      style={[
        styles.button,
        {
          backgroundColor: 'transparent',
          borderColor: borderColor,
        },
      ]}
      activeOpacity={0.7}
    >
      <Text style={[styles.text, { color: textColor }]}>Load More Scouts</Text>
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  button: {
    width: '100%',
    paddingVertical: 12,
    paddingHorizontal: 16,
    borderRadius: 8,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  text: {
    fontSize: 15,
    fontWeight: '500',
  },
});
