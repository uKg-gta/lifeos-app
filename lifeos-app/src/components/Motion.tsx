import { useEffect, useRef, useState } from 'react';
import type { PropsWithChildren } from 'react';
import { Animated, Easing, Platform, Pressable, StyleSheet, View } from 'react-native';
import type { PressableProps, StyleProp, ViewStyle } from 'react-native';
import * as Haptics from 'expo-haptics';

export type HapticKind = 'light' | 'medium' | 'success' | 'selection';

export function triggerHaptic(kind: HapticKind = 'light'): void {
  if (Platform.OS === 'web') return;
  try {
    if (kind === 'selection') {
      void Haptics.selectionAsync();
    } else if (kind === 'success') {
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    } else if (kind === 'medium') {
      void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    } else {
      void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    }
  } catch {
    // Ignore haptic failures on unsupported devices or test environments.
  }
}

export function FadeRise({
  children,
  delay = 0,
  distance = 10,
  style,
}: PropsWithChildren<{ delay?: number; distance?: number; style?: StyleProp<ViewStyle> }>) {
  const [opacity] = useState(() => new Animated.Value(0));
  const [translateY] = useState(() => new Animated.Value(distance));

  useEffect(() => {
    const anim = Animated.parallel([
      Animated.timing(opacity, {
        toValue: 1,
        duration: 280,
        delay,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }),
      Animated.spring(translateY, {
        toValue: 0,
        delay,
        tension: 95,
        friction: 14,
        useNativeDriver: true,
      }),
    ]);
    anim.start();
    return () => anim.stop();
  }, [delay, opacity, translateY]);

  return (
    <Animated.View style={[style, { opacity, transform: [{ translateY }] }]}>
      {children}
    </Animated.View>
  );
}

interface SpringPressableProps extends Omit<PressableProps, 'style'> {
  scaleTo?: number;
  haptic?: HapticKind | false;
  style?: StyleProp<ViewStyle>;
  contentStyle?: StyleProp<ViewStyle>;
}

export function SpringPressable({
  children,
  scaleTo = 0.965,
  haptic = 'light',
  style,
  contentStyle,
  onPress,
  onPressIn,
  onPressOut,
  disabled,
  ...rest
}: SpringPressableProps) {
  const [scale] = useState(() => new Animated.Value(1));

  const animateTo = (toValue: number) => {
    Animated.spring(scale, {
      toValue,
      tension: 260,
      friction: 18,
      useNativeDriver: true,
    }).start();
  };

  return (
    <Animated.View style={[style, { transform: [{ scale }] }]}>
      <Pressable
        {...rest}
        disabled={disabled}
        onPressIn={(event) => {
          if (!disabled) animateTo(scaleTo);
          onPressIn?.(event);
        }}
        onPressOut={(event) => {
          animateTo(1);
          onPressOut?.(event);
        }}
        onPress={(event) => {
          if (!disabled && haptic) triggerHaptic(haptic);
          onPress?.(event);
        }}
        style={contentStyle}
      >
        {children}
      </Pressable>
    </Animated.View>
  );
}

export function AnimatedBar({
  percent,
  color,
  trackColor,
  height = 10,
}: {
  percent: number;
  color: string;
  trackColor: string;
  height?: number;
}) {
  const clamped = Math.max(0, Math.min(100, percent));
  const [widthAnim] = useState(() => new Animated.Value(clamped));

  useEffect(() => {
    const anim = Animated.timing(widthAnim, {
      toValue: clamped,
      duration: 480,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: false,
    });
    anim.start();
    return () => anim.stop();
  }, [clamped, widthAnim]);

  const widthInterpolated = widthAnim.interpolate({
    inputRange: [0, 100],
    outputRange: ['0%', '100%'],
  });

  return (
    <View style={[styles.barTrack, { backgroundColor: trackColor, height }]}>
      <Animated.View
        style={[styles.barFill, { backgroundColor: color, width: widthInterpolated }]}
      />
    </View>
  );
}

export function PopBadge({
  triggerKey,
  children,
  style,
}: PropsWithChildren<{ triggerKey: string | number | boolean; style?: StyleProp<ViewStyle> }>) {
  const [scale] = useState(() => new Animated.Value(1));
  const mounted = useRef(false);

  useEffect(() => {
    if (!mounted.current) {
      mounted.current = true;
      return;
    }
    scale.setValue(0.86);
    const anim = Animated.spring(scale, {
      toValue: 1,
      tension: 240,
      friction: 11,
      useNativeDriver: true,
    });
    anim.start();
    return () => anim.stop();
  }, [triggerKey, scale]);

  return <Animated.View style={[style, { transform: [{ scale }] }]}>{children}</Animated.View>;
}

export function BreathingAura({
  active,
  color,
  size = 224,
}: {
  active: boolean;
  color: string;
  size?: number;
}) {
  const [scale] = useState(() => new Animated.Value(1));
  const [opacity] = useState(() => new Animated.Value(0));

  useEffect(() => {
    if (!active) {
      Animated.parallel([
        Animated.timing(opacity, { toValue: 0, duration: 240, useNativeDriver: true }),
        Animated.timing(scale, { toValue: 1, duration: 240, useNativeDriver: true }),
      ]).start();
      return undefined;
    }

    opacity.setValue(0.2);
    const loop = Animated.loop(
      Animated.sequence([
        Animated.parallel([
          Animated.timing(scale, {
            toValue: 1.09,
            duration: 1800,
            easing: Easing.inOut(Easing.sin),
            useNativeDriver: true,
          }),
          Animated.timing(opacity, {
            toValue: 0.45,
            duration: 1800,
            easing: Easing.inOut(Easing.sin),
            useNativeDriver: true,
          }),
        ]),
        Animated.parallel([
          Animated.timing(scale, {
            toValue: 0.98,
            duration: 1800,
            easing: Easing.inOut(Easing.sin),
            useNativeDriver: true,
          }),
          Animated.timing(opacity, {
            toValue: 0.16,
            duration: 1800,
            easing: Easing.inOut(Easing.sin),
            useNativeDriver: true,
          }),
        ]),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [active, opacity, scale]);

  return (
    <Animated.View
      pointerEvents="none"
      style={[
        styles.aura,
        {
          width: size,
          height: size,
          borderRadius: size / 2,
          borderColor: color,
          backgroundColor: `${color}22`,
          opacity,
          transform: [{ scale }],
        },
      ]}
    />
  );
}

const styles = StyleSheet.create({
  barTrack: {
    width: '100%',
    borderRadius: 999,
    overflow: 'hidden',
  },
  barFill: {
    height: '100%',
    borderRadius: 999,
  },
  aura: {
    position: 'absolute',
    borderWidth: 1.5,
  },
});
