import DateTimePicker, { DateTimePickerAndroid } from '@react-native-community/datetimepicker';
import { CalendarClock } from 'lucide-react-native';
import { useState } from 'react';
import { Platform, View } from 'react-native';

import { useTheme } from '@/theme';

import { PressableScale } from './PressableScale';
import { Text } from './Text';

/**
 * Cross-platform date+time field. iOS shows an inline datetime picker;
 * Android chains the native date → time dialogs.
 */
export function DateTimeField({
  label,
  value,
  onChange,
  minimumDate,
}: {
  label: string;
  value: Date | null;
  onChange: (date: Date) => void;
  minimumDate?: Date;
}) {
  const { colors, spacing, radius } = useTheme();
  const [showIos, setShowIos] = useState(false);

  const openAndroid = () => {
    const base = value ?? new Date(Date.now() + 3600_000);
    DateTimePickerAndroid.open({
      value: base,
      mode: 'date',
      minimumDate,
      onChange: (event, date) => {
        if (event.type !== 'set' || !date) return;
        DateTimePickerAndroid.open({
          value: base,
          mode: 'time',
          is24Hour: true,
          onChange: (timeEvent, time) => {
            if (timeEvent.type !== 'set' || !time) return;
            const combined = new Date(date);
            combined.setHours(time.getHours(), time.getMinutes(), 0, 0);
            onChange(combined);
          },
        });
      },
    });
  };

  const open = () => {
    if (Platform.OS === 'android') openAndroid();
    else setShowIos((v) => !v);
  };

  return (
    <View style={{ gap: spacing.xxs }}>
      <PressableScale
        onPress={open}
        accessibilityLabel={label}
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          gap: spacing.xs,
          backgroundColor: colors.bgSunken,
          borderRadius: radius.sm,
          borderWidth: 1.5,
          borderColor: colors.borderSubtle,
          paddingHorizontal: spacing.md,
          paddingVertical: 12,
        }}
      >
        <CalendarClock size={18} color={colors.textTertiary} strokeWidth={2} />
        <Text variant="callout" color={value ? 'textPrimary' : 'textTertiary'}>
          {value ? value.toLocaleString() : label}
        </Text>
      </PressableScale>
      {showIos && Platform.OS === 'ios' ? (
        <DateTimePicker
          value={value ?? new Date(Date.now() + 3600_000)}
          mode="datetime"
          display="spinner"
          minimumDate={minimumDate}
          onChange={(_, date) => {
            if (date) onChange(date);
          }}
        />
      ) : null}
    </View>
  );
}
