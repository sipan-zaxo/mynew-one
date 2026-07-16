import { Sparkles } from 'lucide-react-native';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { TextInput, View } from 'react-native';

import { Button, Card, Text } from '@/shared/components/ui';
import { useTheme } from '@/theme';

/** Topic → generate box shared by the decks and quizzes screens. */
export function GenerateTopicCard({
  title,
  placeholder,
  pending,
  onGenerate,
}: {
  title: string;
  placeholder: string;
  pending: boolean;
  onGenerate: (topic: string) => void;
}) {
  const { t } = useTranslation();
  const { colors, spacing, radius } = useTheme();
  const [topic, setTopic] = useState('');

  return (
    <Card style={{ gap: spacing.sm }}>
      <Text variant="subhead">{title}</Text>
      <View
        style={{
          backgroundColor: colors.bgSunken,
          borderRadius: radius.sm,
          borderWidth: 1.5,
          borderColor: colors.borderSubtle,
          paddingHorizontal: spacing.md,
        }}
      >
        <TextInput
          value={topic}
          onChangeText={setTopic}
          placeholder={placeholder}
          placeholderTextColor={colors.textTertiary}
          editable={!pending}
          style={{
            color: colors.textPrimary,
            fontSize: 15,
            fontFamily: 'Inter_400Regular',
            paddingVertical: 12,
          }}
          accessibilityLabel={placeholder}
        />
      </View>
      <Button
        label={t('ai.generate')}
        loading={pending}
        disabled={!topic.trim()}
        leftIcon={<Sparkles size={18} color="#FFFFFF" strokeWidth={2} />}
        onPress={() => {
          const trimmed = topic.trim();
          if (!trimmed) return;
          onGenerate(trimmed);
          setTopic('');
        }}
      />
    </Card>
  );
}
