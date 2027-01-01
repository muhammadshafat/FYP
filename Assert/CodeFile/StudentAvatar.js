/*
 * Reusable StudentAvatar component
 * Displays the student's uploaded profile picture (from backend uploads/students/ or local URI)
 * and falls back cleanly to a circular initial badge if no picture is available.
 */
import React, { useEffect, useState } from 'react';
import { Image, StyleSheet, Text, View } from 'react-native';
import { getStudentImageUrl } from '../services/api';

export default function StudentAvatar({
  picture,
  name,
  size = 44,
  style,
  backgroundColor = '#DBEAFE',
  textColor = '#1D4ED8',
}) {
  const [failed, setFailed] = useState(false);
  const uri = getStudentImageUrl(picture);

  useEffect(() => {
    setFailed(false);
  }, [uri]);

  const initial = String(name || 'S').trim().charAt(0).toUpperCase() || 'S';
  const dimStyle = {
    width: size,
    height: size,
    borderRadius: size / 2,
  };

  if (uri && !failed) {
    return (
      <Image
        source={{ uri }}
        style={[styles.image, dimStyle, style]}
        resizeMode="cover"
        onError={() => setFailed(true)}
      />
    );
  }

  return (
    <View style={[styles.fallback, dimStyle, { backgroundColor }, style]}>
      <Text style={[styles.initial, { color: textColor, fontSize: Math.round(size * 0.42) }]}>
        {initial}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  image: {
    backgroundColor: '#E2E8F0',
    borderWidth: 1,
    borderColor: '#CBD5E1',
  },
  fallback: {
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: '#BFDBFE',
  },
  initial: {
    fontWeight: '800',
  },
});
