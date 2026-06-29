import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';

import { useThemeColor } from '@/hooks/useThemeColor';

interface FilterButtonProps {
  label: string;
  variant?: 'default' | 'outline';
  icon?: React.ReactNode;
  onPress?: () => void;
}

export function FilterButton({ label, variant = 'outline', icon, onPress }: FilterButtonProps) {
  const brand = useThemeColor({}, 'brand');
  const brandForeground = useThemeColor({}, 'brandForeground');
  const card = useThemeColor({}, 'card');
  const border = useThemeColor({}, 'border');
  const textColor = useThemeColor({}, 'text');

  const isDefault = variant === 'default';

  return (
    <TouchableOpacity
      onPress={onPress}
      style={[
        styles.container,
        isDefault ? { backgroundColor: brand, borderColor: brand } : { backgroundColor: card, borderColor: border },
      ]}
      activeOpacity={0.7}
    >
      {icon && <View style={styles.iconContainer}>{icon}</View>}
      <Text style={[styles.text, { color: isDefault ? brandForeground : textColor }]}>{label}</Text>
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 16,
    paddingVertical: 10,
    height: 38,
    borderRadius: 10,
    borderWidth: 1,
  },
  text: {
    fontSize: 14,
    fontWeight: '500',
  },
  iconContainer: {
    justifyContent: 'center',
    alignItems: 'center',
  },
  scrollContainer: {
    paddingHorizontal: 16,
    paddingBottom: 12,
    marginBottom: 8,
    gap: 8,
  },
});
