import React from 'react';
import { Image, StyleSheet, View } from 'react-native';

import type { ImageStyle, StyleProp, ViewStyle } from 'react-native';

const logoSource = require('~/assets/images/nxtpro-logo.png');

type BrandLogoProps = {
  size?: number;
  style?: StyleProp<ViewStyle>;
  imageStyle?: StyleProp<ImageStyle>;
};

export function BrandLogo({ size = 48, style, imageStyle }: BrandLogoProps) {
  return (
    <View style={[styles.wrap, { width: size, height: size }, style]}>
      <Image source={logoSource} style={[styles.image, imageStyle]} resizeMode="contain" />
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  image: {
    width: '100%',
    height: '100%',
  },
});
