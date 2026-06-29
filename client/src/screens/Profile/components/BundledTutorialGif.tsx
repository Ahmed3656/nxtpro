import React from 'react';
import { StyleSheet, View } from 'react-native';
import { Image } from 'expo-image';

type BundledTutorialGifProps = {
  source: number;
};

export function BundledTutorialGif({ source }: BundledTutorialGifProps) {
  return (
    <View style={styles.wrap}>
      <Image
        source={source}
        style={styles.image}
        contentFit="contain"
        cachePolicy="memory-disk"
      />
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    width: '100%',
    borderRadius: 10,
    overflow: 'hidden',
    backgroundColor: '#0a0a0a',
  },
  image: {
    width: '100%',
    aspectRatio: 16 / 9,
  },
});
