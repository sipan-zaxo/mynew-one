import { memo } from 'react';
import { View } from 'react-native';
import Markdown from 'react-native-markdown-display';

import { Text } from '@/shared/components/ui';
import { useTheme, type Theme } from '@/theme';

function markdownStyles(theme: Theme) {
  const { colors, typography, radius, spacing } = theme;
  return {
    body: {
      color: colors.textPrimary,
      fontSize: typography.body.fontSize,
      lineHeight: typography.body.lineHeight,
      fontFamily: 'Inter_400Regular',
    },
    heading1: { fontFamily: 'Inter_700Bold', fontSize: 22, lineHeight: 30, marginTop: 8 },
    heading2: { fontFamily: 'Inter_700Bold', fontSize: 19, lineHeight: 26, marginTop: 8 },
    heading3: { fontFamily: 'Inter_600SemiBold', fontSize: 17, lineHeight: 24, marginTop: 6 },
    strong: { fontFamily: 'Inter_700Bold' },
    code_inline: {
      backgroundColor: colors.bgSunken,
      borderRadius: 4,
      paddingHorizontal: 4,
      fontFamily: 'monospace',
      fontSize: 14,
    },
    fence: {
      backgroundColor: colors.bgSunken,
      borderColor: colors.borderSubtle,
      borderRadius: radius.sm,
      padding: spacing.sm,
      fontFamily: 'monospace',
      fontSize: 13,
    },
    code_block: {
      backgroundColor: colors.bgSunken,
      borderColor: colors.borderSubtle,
      borderRadius: radius.sm,
      padding: spacing.sm,
      fontFamily: 'monospace',
      fontSize: 13,
    },
    blockquote: {
      backgroundColor: colors.bgSunken,
      borderLeftColor: colors.primary,
      borderLeftWidth: 3,
      paddingHorizontal: spacing.sm,
    },
    bullet_list_icon: { color: colors.textSecondary },
    table: { borderColor: colors.borderSubtle, borderRadius: radius.xs },
    th: { padding: 6, fontFamily: 'Inter_600SemiBold' },
    td: { padding: 6, borderColor: colors.borderSubtle },
    hr: { backgroundColor: colors.borderSubtle },
    link: { color: colors.primaryText },
  } as const;
}

export const MessageBubble = memo(function MessageBubble({
  role,
  content,
  streaming = false,
}: {
  role: 'user' | 'assistant';
  content: string;
  streaming?: boolean;
}) {
  const theme = useTheme();
  const { colors, spacing, radius } = theme;

  if (role === 'user') {
    return (
      <View
        style={{
          alignSelf: 'flex-end',
          maxWidth: '85%',
          backgroundColor: colors.primary,
          borderRadius: radius.lg,
          borderBottomRightRadius: radius.xs,
          paddingHorizontal: spacing.md,
          paddingVertical: spacing.xs,
        }}
      >
        <Text variant="body" color="textInverse">
          {content}
        </Text>
      </View>
    );
  }

  return (
    <View
      style={{
        alignSelf: 'flex-start',
        maxWidth: '92%',
        backgroundColor: colors.bgSurface,
        borderRadius: radius.lg,
        borderBottomLeftRadius: radius.xs,
        borderWidth: 1,
        borderColor: colors.borderSubtle,
        paddingHorizontal: spacing.md,
        paddingVertical: spacing.xxs,
      }}
    >
      <Markdown style={markdownStyles(theme)}>
        {content + (streaming ? ' ▍' : '')}
      </Markdown>
    </View>
  );
});
