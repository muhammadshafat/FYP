/*
 * Reusable StudentAvatar component
 * Displays the student's uploaded profile picture (from backend uploads/students/ or local URI)
 * and falls back cleanly to a circular initial badge if no picture is available.
 */
import React, { useEffect, useState } from 'react';
import { Image, StyleSheet, Text, View } from 'react-native';
import { getStudentImageUrl } from '../services/api';

export default function StudentAvatar(props) {
  const picture = props.picture;
  const name = props.name;
  const size = props.size || 44;
  const style = props.style;
  const backgroundColor = props.backgroundColor || '#DBEAFE';
  const textColor = props.textColor || '#1D4ED8';

  // Tracks if the image failed to load so we can show the fallback initial circle
  const [failed, setFailed] = useState(false);
  const uri = getStudentImageUrl(picture);

  // Reset error state whenever the image URL changes
  useEffect(function () {
    setFailed(false);
  }, [uri]);

  const trimmedName = String(name || 'S').trim();
  const initial = trimmedName.charAt(0).toUpperCase() || 'S';
  const dimStyle = {
    width: size,
    height: size,
    borderRadius: size / 2,
  };

  if (uri && !failed) {
    return (
      <Image
        source={{ uri: uri }}
        style={[styles.image, dimStyle, style]}
        resizeMode="cover"
        onError={function () {
          setFailed(true);
        }}
      />
    );
  }

  return (
    <View style={[styles.fallback, dimStyle, { backgroundColor: backgroundColor }, style]}>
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
