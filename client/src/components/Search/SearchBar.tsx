import React, { useEffect, useRef, useState } from 'react';
import { FlatList, Image, StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';
import { BaseSearchResult, SearchConfig, SearchStatus, SkeletonConfig } from '@/types';

import { Ionicons } from '@expo/vector-icons';

import { useThemeColor } from '@/hooks/useThemeColor';

import { SearchBarSkeleton } from './SearchBarSkeleton';

interface SearchBarProps<T extends BaseSearchResult> {
  value: string;
  onChangeText: (text: string) => void;
  placeholder?: string;
  onClear?: () => void;
  rightAction?: React.ReactNode;
  searchConfig?: SearchConfig<T>;
  skeletonConfig?: SkeletonConfig;
}

export function SearchBar<T extends BaseSearchResult>({
  value,
  onChangeText,
  placeholder = 'Search...',
  onClear,
  rightAction,
  searchConfig,
  skeletonConfig,
}: SearchBarProps<T>) {
  const input = useThemeColor({}, 'input');
  const border = useThemeColor({}, 'border');
  const mutedForeground = useThemeColor({}, 'mutedForeground');
  const cardForeground = useThemeColor({}, 'cardForeground');
  const card = useThemeColor({}, 'card');
  const brand = useThemeColor({}, 'brand');

  const [status, setStatus] = useState<SearchStatus>('idle');
  const [results, setResults] = useState<T[]>([]);
  const [showDropdown, setShowDropdown] = useState(false);

  const debounceTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const minLoadingTime = 500; // TODO: Remove when linking to API

  useEffect(() => {
    if (!searchConfig) return;

    if (debounceTimer.current) {
      clearTimeout(debounceTimer.current);
    }

    if (!value) {
      setStatus('idle');
      setResults([]);
      setShowDropdown(false);
      return;
    }

    debounceTimer.current = setTimeout(async () => {
      try {
        setStatus('loading');
        setShowDropdown(true);

        const startTime = Date.now();
        const data = await searchConfig.searchFn(value);
        const elapsedTime = Date.now() - startTime;

        // TODO: Remove when linking to API, this is a temporary fix to ensure the skeleton animation is smooth
        const remainingTime = Math.max(0, minLoadingTime - elapsedTime);
        if (remainingTime > 0) {
          await new Promise((resolve) => setTimeout(resolve, remainingTime));
        }

        setResults(data);
        setStatus('success');
      } catch (error) {
        console.error('Search error:', error);
        setStatus('error');
      }
    });

    return () => {
      if (debounceTimer.current) {
        clearTimeout(debounceTimer.current);
      }
    };
  }, [value, searchConfig, minLoadingTime]);

  const handleClear = () => {
    onChangeText('');
    setResults([]);
    setShowDropdown(false);
    setStatus('idle');
    onClear?.();
  };

  const handleSelectResult = (item: T) => {
    searchConfig?.onSelectResult?.(item);
    setShowDropdown(false);
  };

  const renderDefaultResult = ({ item }: { item: T }) => {
    const initial = item.title?.[0]?.toUpperCase() ?? '?';

    return (
      <TouchableOpacity
        style={[styles.resultRow, { borderBottomColor: border }]}
        activeOpacity={0.7}
        onPress={() => handleSelectResult(item)}
      >
        <View style={[styles.avatar, { backgroundColor: `${brand}15` }]}>
          {item.avatarUrl ? (
            <Image source={{ uri: item.avatarUrl }} style={styles.avatarImage} resizeMode="cover" />
          ) : (
            <Text style={[styles.avatarText, { color: brand }]}>{initial}</Text>
          )}
        </View>

        <View style={styles.resultText}>
          <Text style={[styles.resultTitle, { color: cardForeground }]} numberOfLines={1}>
            {item.title}
          </Text>
          {item.subtitle && (
            <Text style={[styles.resultSubtitle, { color: mutedForeground }]} numberOfLines={1}>
              {item.subtitle}
            </Text>
          )}
          {item.meta && (
            <Text style={[styles.resultMeta, { color: mutedForeground }]} numberOfLines={1}>
              {item.meta}
            </Text>
          )}
        </View>
      </TouchableOpacity>
    );
  };

  const renderResultItem = ({ item }: { item: T }) => {
    if (searchConfig?.renderResult) {
      return (
        <TouchableOpacity activeOpacity={0.7} onPress={() => handleSelectResult(item)}>
          {searchConfig.renderResult(item)}
        </TouchableOpacity>
      );
    }
    return renderDefaultResult({ item });
  };

  return (
    <View style={styles.wrapper}>
      <View style={styles.container}>
        <View style={[styles.searchBar, { backgroundColor: input, borderColor: border }]}>
          <Ionicons name="search" size={20} color={mutedForeground} style={styles.searchIcon} />

          <TextInput
            style={[styles.input, { color: cardForeground }]}
            placeholder={placeholder}
            placeholderTextColor={mutedForeground}
            value={value}
            onChangeText={onChangeText}
            autoCapitalize="none"
            autoCorrect={false}
          />

          {value.length > 0 && (
            <TouchableOpacity
              onPress={handleClear}
              activeOpacity={0.7}
              hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
            >
              <Ionicons name="close-circle" size={20} color={mutedForeground} />
            </TouchableOpacity>
          )}
        </View>

        {rightAction}
      </View>

      {searchConfig && showDropdown && (
        <View style={[styles.dropdown, { backgroundColor: card, borderColor: border }]}>
          {status === 'loading' && (
            <SearchBarSkeleton
              count={skeletonConfig?.count ?? 5}
              showAvatar={skeletonConfig?.showAvatar ?? true}
              lines={skeletonConfig?.lines ?? 3}
            />
          )}

          {status === 'success' && results.length > 0 && (
            <FlatList
              data={results}
              keyExtractor={(item) => String(item.id)}
              renderItem={renderResultItem}
              keyboardShouldPersistTaps="handled"
              showsVerticalScrollIndicator={false}
            />
          )}

          {status === 'success' && results.length === 0 && (
            <View style={styles.emptyState}>
              <Ionicons name="search" size={20} color={mutedForeground} />
              <Text style={[styles.emptyText, { color: mutedForeground }]}>
                {searchConfig.emptyMessage ?? 'No results found'}
              </Text>
            </View>
          )}

          {status === 'error' && (
            <View style={styles.emptyState}>
              <Ionicons name="warning-outline" size={20} color={mutedForeground} />
              <Text style={[styles.emptyText, { color: mutedForeground }]}>
                {searchConfig.errorMessage ?? 'Something went wrong'}
              </Text>
            </View>
          )}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    paddingHorizontal: 16,
    paddingTop: 16,
    paddingBottom: 12,
  },
  container: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  searchBar: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 14,
    height: 50,
    borderRadius: 14,
    borderWidth: 1,
    gap: 10,
  },
  searchIcon: {
    marginLeft: 2,
  },
  input: {
    flex: 1,
    fontSize: 16,
    paddingVertical: 0,
  },
  dropdown: {
    marginTop: 8,
    borderRadius: 14,
    borderWidth: 1,
    maxHeight: 280,
    overflow: 'hidden',
    boxShadow: '0px 2px 8px rgba(0, 0, 0, 0.06)',
    elevation: 3,
  },
  resultRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingVertical: 12,
    gap: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  resultText: {
    flex: 1,
    gap: 3,
  },
  resultTitle: {
    fontSize: 15,
    fontWeight: '600',
    lineHeight: 20,
  },
  resultSubtitle: {
    fontSize: 13,
    lineHeight: 18,
  },
  resultMeta: {
    fontSize: 12,
    lineHeight: 16,
  },
  emptyState: {
    paddingVertical: 24,
    paddingHorizontal: 16,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
  },
  emptyText: {
    fontSize: 14,
    fontWeight: '500',
  },
  avatar: {
    width: 44,
    height: 44,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  avatarImage: {
    width: '100%',
    height: '100%',
  },
  avatarText: {
    fontSize: 17,
    fontWeight: '700',
  },
});
