import { useEffect, useState } from 'react';
import type { PropsWithChildren, ReactNode } from 'react';
import {
  Animated,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { Feather } from '@expo/vector-icons';
import { useThemeTokens } from '../theme/use-theme';
import { RADII, TYPOGRAPHY } from '../theme/tokens';
import { SpringPressable, triggerHaptic } from './Motion';

export function BodyText({
  text,
  muted = false,
  size = 14,
  strong = false,
}: {
  text: string;
  muted?: boolean;
  size?: number;
  strong?: boolean;
}) {
  const t = useThemeTokens();
  const scale = t.font === 'large' ? 1.12 : t.font === 'small' ? 0.92 : 1;
  return (
    <Text
      allowFontScaling
      style={{
        color: muted ? t.muted : t.text,
        fontSize: size * scale,
        lineHeight: size * scale * 1.5,
        fontFamily: strong ? TYPOGRAPHY.bodyBold : TYPOGRAPHY.body,
        fontWeight: strong ? '700' : '400',
      }}
    >
      {text}
    </Text>
  );
}
export function Panel({
  title,
  right,
  tinted = false,
  children,
}: PropsWithChildren<{ title?: string; right?: ReactNode; tinted?: boolean }>) {
  const t = useThemeTokens();
  const pad = t.density === 'compact' ? 14 : t.density === 'spacious' ? 22 : 18;
  return (
    <View
      style={[
        s.panel,
        {
          backgroundColor: tinted ? t.accentTint : t.surface,
          borderColor: tinted ? t.accentBorder : t.border,
          padding: pad,
        },
      ]}
    >
      {title || right ? (
        <View style={s.header}>
          {title ? (
            <Text
              accessibilityRole="header"
              allowFontScaling
              style={[s.title, { color: t.text, fontFamily: TYPOGRAPHY.heading }]}
            >
              {title}
            </Text>
          ) : (
            <View />
          )}
          {right}
        </View>
      ) : null}
      {children}
    </View>
  );
}
export function ActionButton({
  label,
  onPress,
  variant = 'primary',
  disabled = false,
}: {
  label: string;
  onPress: () => void;
  variant?: 'primary' | 'secondary' | 'danger';
  disabled?: boolean;
}) {
  const t = useThemeTokens();
  const bg =
    variant === 'primary' ? t.accent : variant === 'danger' ? t.danger + '18' : t.surfaceRaised;
  const color = variant === 'primary' ? '#fff' : variant === 'danger' ? t.danger : t.text;
  const scale = t.font === 'large' ? 1.1 : t.font === 'small' ? 0.93 : 1;
  return (
    <SpringPressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      scaleTo={0.96}
      haptic="light"
      contentStyle={[
        s.button,
        {
          backgroundColor: bg,
          borderColor: variant === 'primary' ? t.accent : t.border,
          opacity: disabled ? 0.42 : 1,
          minHeight: t.density === 'spacious' ? 48 : 44,
          paddingHorizontal: t.density === 'compact' ? 14 : 18,
        },
      ]}
    >
      <Text
        allowFontScaling
        style={[
          s.buttonText,
          { color, fontSize: 13.5 * scale, fontFamily: TYPOGRAPHY.bodySemibold },
        ]}
      >
        {label}
      </Text>
    </SpringPressable>
  );
}
export function TextButton({
  label,
  onPress,
  danger = false,
}: {
  label: string;
  onPress: () => void;
  danger?: boolean;
}) {
  const t = useThemeTokens();
  const scale = t.font === 'large' ? 1.1 : t.font === 'small' ? 0.93 : 1;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      hitSlop={8}
      style={s.textButton}
    >
      <Text
        allowFontScaling
        style={{
          color: danger ? t.danger : t.accent,
          fontSize: 12 * scale,
          fontWeight: '700',
          fontFamily: TYPOGRAPHY.bodyBold,
          paddingHorizontal: 4,
        }}
      >
        {label}
      </Text>
    </Pressable>
  );
}
export function Field({
  label,
  value,
  onChangeText,
  placeholder,
  multiline = false,
  keyboardType = 'default',
}: {
  label: string;
  value: string;
  onChangeText: (value: string) => void;
  placeholder?: string;
  multiline?: boolean;
  keyboardType?: 'default' | 'numeric' | 'decimal-pad';
}) {
  const t = useThemeTokens();
  const scale = t.font === 'large' ? 1.12 : t.font === 'small' ? 0.92 : 1;
  return (
    <View style={s.field}>
      {label ? (
        <Text
          allowFontScaling
          style={[
            s.label,
            { color: t.muted, fontSize: 11 * scale, fontFamily: TYPOGRAPHY.bodyBold },
          ]}
        >
          {label}
        </Text>
      ) : null}
      <TextInput
        allowFontScaling
        value={value}
        onChangeText={onChangeText}
        placeholder={placeholder ?? label}
        accessibilityLabel={label}
        placeholderTextColor={t.muted}
        keyboardType={keyboardType}
        multiline={multiline}
        style={[
          s.input,
          multiline && s.multiline,
          {
            color: t.text,
            backgroundColor: t.surfaceRaised,
            borderColor: t.border,
            fontSize: 14 * scale,
            fontFamily: TYPOGRAPHY.body,
            minHeight: multiline ? 96 : t.density === 'spacious' ? 50 : 46,
          },
        ]}
      />
    </View>
  );
}
export function ChoiceField({
  label,
  value,
  options,
  onChange,
  multi = false,
}: {
  label?: string;
  value: string | string[];
  options: string[];
  onChange: (value: string | string[]) => void;
  multi?: boolean;
}) {
  const t = useThemeTokens();
  const values = Array.isArray(value) ? value : [value];
  const scale = t.font === 'large' ? 1.08 : t.font === 'small' ? 0.93 : 1;
  return (
    <View style={s.field}>
      {label ? (
        <Text
          accessibilityRole="header"
          allowFontScaling
          style={[s.label, { color: t.muted, fontSize: 11 * scale }]}
        >
          {label}
        </Text>
      ) : null}
      <View style={s.wrap}>
        {options.map((item) => {
          const active = values.includes(item);
          return (
            <SpringPressable
              key={item || '__empty'}
              accessibilityRole={multi ? 'checkbox' : 'button'}
              accessibilityLabel={item || 'None'}
              accessibilityState={multi ? { checked: active } : { selected: active }}
              haptic="selection"
              scaleTo={0.95}
              onPress={() =>
                onChange(
                  multi ? (active ? values.filter((x) => x !== item) : [...values, item]) : item,
                )
              }
              contentStyle={[
                s.chip,
                {
                  backgroundColor: active ? t.accentSoft : t.surfaceRaised,
                  borderColor: active ? t.accent : t.border,
                  minHeight: 44,
                  justifyContent: 'center',
                  paddingVertical: t.density === 'compact' ? 6 : 8,
                  paddingHorizontal: t.density === 'compact' ? 12 : 14,
                },
              ]}
            >
              <Text
                allowFontScaling
                style={{
                  color: active ? t.accent : t.text,
                  fontSize: 12.5 * scale,
                  fontWeight: '600',
                  fontFamily: TYPOGRAPHY.bodySemibold,
                }}
              >
                {item || 'None'}
              </Text>
            </SpringPressable>
          );
        })}
      </View>
    </View>
  );
}
export type SelectOption = string | { value: string; label: string };

export function SelectField({
  label,
  value,
  options,
  onChange,
  placeholder = 'Select…',
}: {
  label?: string;
  value: string;
  options: SelectOption[];
  onChange: (value: string) => void;
  placeholder?: string;
}) {
  const t = useThemeTokens();
  const [visible, setVisible] = useState(false);
  const scale = t.font === 'large' ? 1.08 : t.font === 'small' ? 0.93 : 1;
  const normalized = options.map((item) =>
    typeof item === 'string' ? { value: item, label: item } : item,
  );
  const selected = normalized.find((item) => item.value === value);

  return (
    <View style={s.field}>
      {label ? (
        <Text
          allowFontScaling
          style={[
            s.label,
            { color: t.muted, fontSize: 11 * scale, fontFamily: TYPOGRAPHY.bodyBold },
          ]}
        >
          {label}
        </Text>
      ) : null}
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={
          label ? `${label}: ${selected?.label ?? placeholder}` : (selected?.label ?? placeholder)
        }
        accessibilityHint="Opens a list of options"
        onPress={() => setVisible(true)}
        style={[
          s.input,
          s.selectTrigger,
          {
            backgroundColor: t.surfaceRaised,
            borderColor: t.border,
            minHeight: t.density === 'spacious' ? 50 : 46,
          },
        ]}
      >
        <Text
          allowFontScaling
          numberOfLines={1}
          style={{
            flex: 1,
            color: selected ? t.text : t.muted,
            fontSize: 14 * scale,
            fontFamily: TYPOGRAPHY.body,
          }}
        >
          {selected?.label ?? placeholder}
        </Text>
        <Feather name="chevron-down" size={16} color={t.muted} />
      </Pressable>
      <Modal
        visible={visible}
        transparent
        animationType="fade"
        onRequestClose={() => setVisible(false)}
      >
        <Pressable style={s.selectBackdrop} onPress={() => setVisible(false)}>
          <Pressable
            accessibilityViewIsModal
            accessibilityLabel={label ?? 'Choose option'}
            onPress={(event) => event.stopPropagation()}
            style={[s.selectCard, { backgroundColor: t.surface, borderColor: t.border }]}
          >
            {label ? (
              <View style={[s.selectHeader, { borderBottomColor: t.border }]}>
                <Text
                  accessibilityRole="header"
                  allowFontScaling
                  style={{ color: t.text, fontSize: 15, fontFamily: TYPOGRAPHY.heading }}
                >
                  {label}
                </Text>
              </View>
            ) : null}
            <ScrollView style={s.selectList} keyboardShouldPersistTaps="handled">
              {normalized.map((item) => {
                const active = item.value === value;
                return (
                  <Pressable
                    key={item.value || '__empty'}
                    accessibilityRole="button"
                    accessibilityLabel={item.label}
                    accessibilityState={{ selected: active }}
                    onPress={() => {
                      onChange(item.value);
                      setVisible(false);
                    }}
                    style={[
                      s.selectOption,
                      {
                        borderBottomColor: t.border,
                        backgroundColor: active ? t.accentSoft : 'transparent',
                      },
                    ]}
                  >
                    <Text
                      allowFontScaling
                      style={{
                        flex: 1,
                        color: active ? t.accent : t.text,
                        fontSize: 14 * scale,
                        fontFamily: active ? TYPOGRAPHY.bodySemibold : TYPOGRAPHY.body,
                      }}
                    >
                      {item.label}
                    </Text>
                    {active ? <Feather name="check" size={16} color={t.accent} /> : null}
                  </Pressable>
                );
              })}
            </ScrollView>
          </Pressable>
        </Pressable>
      </Modal>
    </View>
  );
}

export function DatePickerField({
  label,
  value,
  onChange,
  optional = false,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  optional?: boolean;
}) {
  const t = useThemeTokens();
  const [visible, setVisible] = useState(false);
  const [month, setMonth] = useState(() => {
    const parsed = value ? new Date(`${value}T12:00:00`) : new Date();
    return Number.isNaN(parsed.getTime()) ? new Date() : parsed;
  });
  const selected = value ? new Date(`${value}T12:00:00`) : null;
  const year = month.getFullYear();
  const monthIndex = month.getMonth();
  const firstWeekday = (new Date(year, monthIndex, 1).getDay() + 6) % 7;
  const daysInMonth = new Date(year, monthIndex + 1, 0).getDate();
  const cells = [
    ...Array(firstWeekday).fill(0),
    ...Array.from({ length: daysInMonth }, (_, i) => i + 1),
  ];
  const dateLabel = value
    ? new Date(`${value}T12:00:00`).toLocaleDateString(undefined, {
        day: 'numeric',
        month: 'short',
        year: 'numeric',
      })
    : optional
      ? 'No date selected'
      : 'Select a date';
  const formatDate = (day: number) =>
    `${year}-${String(monthIndex + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
  const moveMonth = (offset: number) => setMonth(new Date(year, monthIndex + offset, 1));
  return (
    <View style={s.field}>
      {label ? (
        <Text allowFontScaling style={[s.label, { color: t.muted }]}>
          {label}
        </Text>
      ) : null}
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={label}
        accessibilityHint="Opens a calendar date picker"
        onPress={() => {
          const parsed = value ? new Date(`${value}T12:00:00`) : new Date();
          setMonth(Number.isNaN(parsed.getTime()) ? new Date() : parsed);
          setVisible(true);
        }}
        style={[
          s.input,
          { backgroundColor: t.surfaceRaised, borderColor: t.border, justifyContent: 'center' },
        ]}
      >
        <Text
          allowFontScaling
          style={{ color: value ? t.text : t.muted, fontFamily: TYPOGRAPHY.body }}
        >
          {dateLabel}
        </Text>
      </Pressable>
      <Modal
        visible={visible}
        transparent
        animationType="fade"
        onRequestClose={() => setVisible(false)}
      >
        <Pressable style={s.backdrop} onPress={() => setVisible(false)}>
          <Pressable
            onPress={() => undefined}
            style={{
              margin: 20,
              padding: 16,
              borderRadius: 18,
              borderWidth: 1,
              borderColor: t.border,
              backgroundColor: t.surface,
              gap: 16,
            }}
          >
            <View
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                justifyContent: 'space-between',
              }}
            >
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Previous month"
                onPress={() => moveMonth(-1)}
                style={s.button}
              >
                <Text style={{ color: t.text }}>‹</Text>
              </Pressable>
              <Text
                accessibilityRole="header"
                style={{ color: t.text, fontFamily: TYPOGRAPHY.heading, fontSize: 16 }}
              >
                {month.toLocaleDateString(undefined, { month: 'long', year: 'numeric' })}
              </Text>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Next month"
                onPress={() => moveMonth(1)}
                style={s.button}
              >
                <Text style={{ color: t.text }}>›</Text>
              </Pressable>
            </View>
            <View style={{ flexDirection: 'row' }}>
              {['M', 'T', 'W', 'T', 'F', 'S', 'S'].map((day, index) => (
                <Text
                  key={index}
                  style={{
                    flex: 1,
                    textAlign: 'center',
                    color: t.muted,
                    fontFamily: TYPOGRAPHY.bodySemibold,
                  }}
                >
                  {day}
                </Text>
              ))}
            </View>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
              {cells.map((day, index) => {
                const active =
                  day > 0 &&
                  selected !== null &&
                  selected.getFullYear() === year &&
                  selected.getMonth() === monthIndex &&
                  selected.getDate() === day;
                return (
                  <View key={index} style={{ width: '14.2857%', padding: 2 }}>
                    {day > 0 ? (
                      <Pressable
                        accessibilityRole="button"
                        accessibilityLabel={`${month.toLocaleDateString(undefined, { month: 'long' })} ${day}, ${year}`}
                        accessibilityState={{ selected: active }}
                        onPress={() => {
                          onChange(formatDate(day));
                          setVisible(false);
                        }}
                        style={{
                          height: 40,
                          borderRadius: 10,
                          alignItems: 'center',
                          justifyContent: 'center',
                          backgroundColor: active ? t.accent : t.surfaceRaised,
                        }}
                      >
                        <Text
                          style={{
                            color: active ? '#fff' : t.text,
                            fontFamily: TYPOGRAPHY.bodyMedium,
                          }}
                        >
                          {day}
                        </Text>
                      </Pressable>
                    ) : (
                      <View style={{ height: 40 }} />
                    )}
                  </View>
                );
              })}
            </View>
            <View
              style={{
                flexDirection: 'row',
                justifyContent: 'space-between',
                alignItems: 'center',
              }}
            >
              {optional ? (
                <Pressable
                  onPress={() => {
                    onChange('');
                    setVisible(false);
                  }}
                  style={s.button}
                >
                  <Text style={{ color: t.muted }}>Clear date</Text>
                </Pressable>
              ) : (
                <View />
              )}
              <Pressable onPress={() => setVisible(false)} style={s.button}>
                <Text style={{ color: t.accent }}>Cancel</Text>
              </Pressable>
            </View>
          </Pressable>
        </Pressable>
      </Modal>
    </View>
  );
}

export function SwitchRow({
  label,
  value,
  onChange,
  description,
}: {
  label: string;
  value: boolean;
  onChange: (value: boolean) => void;
  description?: string;
}) {
  const t = useThemeTokens();
  const [knobX] = useState(() => new Animated.Value(value ? 20 : 0));
  useEffect(() => {
    Animated.spring(knobX, {
      toValue: value ? 20 : 0,
      tension: 240,
      friction: 18,
      useNativeDriver: true,
    }).start();
  }, [value, knobX]);
  return (
    <Pressable
      onPress={() => {
        triggerHaptic('selection');
        onChange(!value);
      }}
      accessibilityRole="switch"
      accessibilityLabel={label}
      accessibilityHint={description}
      accessibilityState={{ checked: value }}
      style={[
        s.switchRow,
        {
          borderBottomColor: t.border,
          minHeight: 48,
          paddingVertical: t.density === 'compact' ? 8 : t.density === 'spacious' ? 16 : 12,
        },
      ]}
    >
      <View style={{ flex: 1 }}>
        <Text
          allowFontScaling
          style={{
            color: t.text,
            fontSize: 14,
            fontWeight: '600',
            fontFamily: TYPOGRAPHY.bodySemibold,
          }}
        >
          {label}
        </Text>
        {description ? (
          <Text
            allowFontScaling
            style={{ color: t.muted, fontSize: 12, fontFamily: TYPOGRAPHY.body, marginTop: 3 }}
          >
            {description}
          </Text>
        ) : null}
      </View>
      <View
        accessible={false}
        style={[s.track, { backgroundColor: value ? t.accent : t.surfaceHighest }]}
      >
        <Animated.View style={[s.knob, { transform: [{ translateX: knobX }] }]} />
      </View>
    </Pressable>
  );
}
export function Metric({
  label,
  value,
  detail,
  tinted = false,
}: {
  label: string;
  value: string;
  detail?: string;
  tinted?: boolean;
}) {
  const t = useThemeTokens();
  const scale = t.font === 'large' ? 1.1 : t.font === 'small' ? 0.93 : 1;
  return (
    <View
      accessible
      accessibilityRole="text"
      accessibilityLabel={[label, value, detail].filter(Boolean).join(': ')}
      style={[
        s.metric,
        {
          backgroundColor: tinted ? t.accentTint : t.surfaceRaised,
          borderColor: tinted ? t.accentBorder : t.border,
          padding: t.density === 'compact' ? 11 : t.density === 'spacious' ? 16 : 14,
        },
      ]}
    >
      <Text
        allowFontScaling
        style={[
          s.metricValue,
          {
            color: tinted ? t.accent : t.text,
            fontSize: 22 * scale,
            fontFamily: TYPOGRAPHY.displayExtraBold,
            fontVariant: ['tabular-nums'],
          },
        ]}
      >
        {value}
      </Text>
      <Text
        allowFontScaling
        style={{
          color: t.muted,
          fontSize: 11.5 * scale,
          fontWeight: '600',
          fontFamily: TYPOGRAPHY.bodySemibold,
        }}
      >
        {label}
      </Text>
      {detail ? (
        <Text allowFontScaling style={{ color: t.muted, fontSize: 11 * scale }}>
          {detail}
        </Text>
      ) : null}
    </View>
  );
}
export function EmptyState({ text }: { text: string }) {
  const t = useThemeTokens();
  return (
    <View
      accessible
      accessibilityRole="text"
      accessibilityLabel={text}
      style={[
        s.empty,
        {
          borderColor: t.border,
          padding: t.density === 'compact' ? 16 : t.density === 'spacious' ? 28 : 22,
        },
      ]}
    >
      <Text
        allowFontScaling
        style={{ color: t.muted, textAlign: 'center', lineHeight: 20, fontFamily: TYPOGRAPHY.body }}
      >
        {text}
      </Text>
    </View>
  );
}
export function RecordRow({
  title,
  subtitle,
  right,
  onPress,
  children,
}: PropsWithChildren<{
  title: string;
  subtitle?: string;
  right?: ReactNode;
  onPress?: () => void;
}>) {
  const t = useThemeTokens();
  const inner = (
    <View style={s.recordInner}>
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text
          allowFontScaling
          style={{
            color: t.text,
            fontSize: 14.5,
            fontWeight: '600',
            fontFamily: TYPOGRAPHY.bodySemibold,
          }}
        >
          {title}
        </Text>
        {subtitle ? (
          <Text
            allowFontScaling
            style={{ color: t.muted, fontSize: 12, fontFamily: TYPOGRAPHY.body, marginTop: 4 }}
          >
            {subtitle}
          </Text>
        ) : null}
        {children}
      </View>
      {right}
    </View>
  );
  const style = [
    s.record,
    {
      borderBottomColor: t.border,
      minHeight: 48,
      paddingVertical: t.density === 'compact' ? 9 : t.density === 'spacious' ? 16 : 12,
    },
  ];
  return onPress ? (
    <SpringPressable
      accessibilityRole="button"
      accessibilityLabel={subtitle ? `${title}. ${subtitle}` : title}
      onPress={onPress}
      scaleTo={0.98}
      haptic="light"
      contentStyle={style}
    >
      {inner}
    </SpringPressable>
  ) : (
    <View style={style}>{inner}</View>
  );
}
export function Sheet({
  visible,
  title,
  onClose,
  onSave,
  children,
  saveLabel = 'Save',
}: PropsWithChildren<{
  visible: boolean;
  title: string;
  onClose: () => void;
  onSave?: () => void;
  saveLabel?: string;
}>) {
  const t = useThemeTokens();
  useEffect(() => {
    if (!visible || Platform.OS !== 'web') return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        onClose();
      }
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [visible, onClose]);

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <View style={s.backdrop}>
        <View
          accessibilityViewIsModal
          accessibilityLabel={title}
          style={[s.sheet, { backgroundColor: t.surface, borderColor: t.border }]}
        >
          <View style={[s.sheetHandle, { backgroundColor: t.borderStrong }]} />
          <View style={[s.sheetHeader, { borderBottomColor: t.border }]}>
            <Text
              accessibilityRole="header"
              allowFontScaling
              style={[s.sheetTitle, { color: t.text, fontFamily: TYPOGRAPHY.heading }]}
            >
              {title}
            </Text>
            <TextButton label="Close" onPress={onClose} />
          </View>
          <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={s.sheetBody}>
            {children}
          </ScrollView>
          {onSave ? (
            <View style={[s.footer, { borderTopColor: t.border }]}>
              <ActionButton label="Cancel" variant="secondary" onPress={onClose} />
              <ActionButton label={saveLabel} onPress={onSave} />
            </View>
          ) : null}
        </View>
      </View>
    </Modal>
  );
}
const s = StyleSheet.create({
  panel: {
    borderWidth: 1,
    borderRadius: RADII.large,
    padding: 18,
    gap: 13,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.12,
    shadowRadius: 16,
    elevation: 3,
  },
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 10 },
  title: { fontSize: 16, fontWeight: '600', letterSpacing: -0.2, flex: 1 },
  button: {
    borderWidth: 1,
    minHeight: 44,
    paddingHorizontal: 16,
    borderRadius: 999,
    justifyContent: 'center',
    alignItems: 'center',
    alignSelf: 'flex-start',
  },
  buttonText: { fontSize: 13, fontWeight: '600' },
  textButton: { minHeight: 44, minWidth: 44, alignItems: 'center', justifyContent: 'center' },
  field: { gap: 6, width: '100%' },
  label: { fontSize: 11.5, fontWeight: '600', letterSpacing: 0.1 },
  input: {
    borderWidth: 1,
    borderRadius: 14,
    minHeight: 46,
    paddingHorizontal: 14,
    paddingVertical: 10,
    fontSize: 14,
  },
  multiline: { minHeight: 94, textAlignVertical: 'top' },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 7 },
  chip: {
    borderWidth: 1,
    minHeight: 44,
    justifyContent: 'center',
    paddingVertical: 8,
    paddingHorizontal: 11,
    borderRadius: 30,
  },
  switchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 16,
    paddingVertical: 11,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  track: { width: 46, height: 26, borderRadius: 999, padding: 3, justifyContent: 'center' },
  knob: { width: 20, height: 20, borderRadius: 999, backgroundColor: '#fff' },
  metric: { minWidth: 95, flexGrow: 1, borderWidth: 1, borderRadius: 18, padding: 14, gap: 4 },
  metricValue: { fontSize: 20, fontWeight: '700' },
  empty: { borderWidth: 1, borderStyle: 'dashed', borderRadius: 16, padding: 22 },
  record: { minHeight: 48, paddingVertical: 12, borderBottomWidth: StyleSheet.hairlineWidth },
  recordInner: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  selectTrigger: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  selectBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.55)',
    justifyContent: 'center',
    padding: 24,
  },
  selectCard: {
    borderWidth: 1,
    borderRadius: 18,
    maxHeight: '70%',
    overflow: 'hidden',
  },
  selectHeader: {
    paddingHorizontal: 16,
    paddingVertical: 13,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  selectList: {
    flexGrow: 0,
  },
  selectOption: {
    minHeight: 48,
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.55)', justifyContent: 'flex-end' },
  sheet: {
    maxHeight: '93%',
    minHeight: '55%',
    borderWidth: 1,
    borderTopLeftRadius: 26,
    borderTopRightRadius: 26,
  },
  sheetHandle: {
    width: 38,
    height: 4,
    borderRadius: 999,
    alignSelf: 'center',
    marginTop: 10,
  },
  sheetHeader: {
    paddingHorizontal: 18,
    paddingVertical: 14,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    borderBottomWidth: 1,
  },
  sheetTitle: { fontSize: 18, fontWeight: '700', letterSpacing: -0.2, flex: 1 },
  sheetBody: { padding: 17, gap: 14 },
  footer: {
    padding: 14,
    borderTopWidth: 1,
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: 9,
  },
});
