import { useRef, useState } from 'react';
import { Pressable, TextInput, View } from 'react-native';

import { Text } from '@/shared/components/ui';
import { useTheme } from '@/theme';

const LENGTH = 6;

export interface OtpInputProps {
  value: string;
  onChange: (code: string) => void;
  onComplete?: (code: string) => void;
  disabled?: boolean;
}

/** Six-box one-time-code input backed by a single hidden TextInput. */
export function OtpInput({ value, onChange, onComplete, disabled }: OtpInputProps) {
  const { colors, radius, spacing } = useTheme();
  const inputRef = useRef<TextInput>(null);
  const [focused, setFocused] = useState(false);

  const handleChange = (raw: string) => {
    const code = raw.replace(/\D/g, '').slice(0, LENGTH);
    onChange(code);
    if (code.length === LENGTH) onComplete?.(code);
  };

  return (
    <Pressable onPress={() => inputRef.current?.focus()} disabled={disabled}>
      <View style={{ flexDirection: 'row', gap: spacing.xs, justifyContent: 'center' }}>
        {Array.from({ length: LENGTH }).map((_, i) => {
          const isActive = focused && value.length === i;
          return (
            <View
              key={i}
              style={{
                width: 48,
                height: 56,
                borderRadius: radius.sm,
                borderWidth: 1.5,
                borderColor: isActive ? colors.primary : colors.borderSubtle,
                backgroundColor: colors.bgSunken,
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <Text variant="title2" tabular>
                {value[i] ?? ''}
              </Text>
            </View>
          );
        })}
      </View>
      <TextInput
        ref={inputRef}
        value={value}
        onChangeText={handleChange}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        keyboardType="number-pad"
        textContentType="oneTimeCode"
        autoComplete="one-time-code"
        maxLength={LENGTH}
        editable={!disabled}
        style={{ position: 'absolute', opacity: 0, height: 1, width: 1 }}
        accessibilityLabel="One-time code"
      />
    </Pressable>
  );
}
