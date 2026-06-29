import React from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';

import { Ionicons } from '@expo/vector-icons';

import { useThemeColor } from '@/hooks/useThemeColor';

interface EventOrganizerProps {
  name: string;
  contact: string;
  email: string;
}

export function EventOrganizer({ name, contact, email }: EventOrganizerProps) {
  const card = useThemeColor({}, 'card');
  const cardForeground = useThemeColor({}, 'cardForeground');
  const brand = useThemeColor({}, 'brand');
  const border = useThemeColor({}, 'border');

  return (
    <View style={[styles.section, { backgroundColor: card, borderColor: border }]}>
      <Text style={[styles.sectionTitle, { color: cardForeground }]}>Organizer</Text>
      <Text style={[styles.organizerName, { color: cardForeground }]}>{name}</Text>
      <View style={styles.contactList}>
        <TouchableOpacity style={styles.contactItem} activeOpacity={0.7}>
          <Ionicons name="call" size={18} color={brand} />
          <Text style={[styles.contactText, { color: brand }]}>{contact}</Text>
        </TouchableOpacity>
        <TouchableOpacity style={styles.contactItem} activeOpacity={0.7}>
          <Ionicons name="mail" size={18} color={brand} />
          <Text style={[styles.contactText, { color: brand }]}>{email}</Text>
        </TouchableOpacity>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  section: {
    padding: 16,
    borderRadius: 12,
    borderWidth: 1,
  },
  sectionTitle: {
    fontSize: 18,
    fontWeight: 'bold',
    marginBottom: 12,
  },
  organizerName: {
    fontSize: 16,
    fontWeight: '600',
    marginBottom: 12,
  },
  contactList: {
    gap: 12,
  },
  contactItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  contactText: {
    fontSize: 15,
    fontWeight: '500',
  },
});
