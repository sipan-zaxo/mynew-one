import * as Speech from 'expo-speech';
import { FileText, Volume2, VolumeX } from 'lucide-react-native';
import { memo, useEffect, useState } from 'react';
import { View } from 'react-native';
import Markdown from 'react-native-markdown-display';

import { PressableScale, Text } from '@/shared/components/ui';
import { useTheme, type Theme } from '@/theme';

import type { AiSource } from '../types/ai.types';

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

/** Markdown → plain text for TTS. */
function speakable(md: string): string {
  return md
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/!?\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/[#*_>|~]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 3800);
}

export const MessageBubble = memo(function MessageBubble({
  role,
  content,
  streaming = false,
  sources,
}: {
  role: 'user' | 'assistant';
  content: string;
  streaming?: boolean;
  sources?: AiSource[];
}) {
  const theme = useTheme();
  const { colors, spacing, radius } = theme;
  const [speaking, setSpeaking] = useState(false);

  // Leaving the screen mid-speech must not leave the voice running.
  useEffect(() => {
    return () => {
      if (speaking) Speech.stop();
    };
  }, [speaking]);

  const toggleSpeech = () => {
    if (speaking) {
      Speech.stop();
      setSpeaking(false);
      return;
    }
    Speech.stop();
    Speech.speak(speakable(content), {
      onDone: () => setSpeaking(false),
      onStopped: () => setSpeaking(false),
      onError: () => setSpeaking(false),
    });
    setSpeaking(true);
  };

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

  const SpeechIcon = speaking ? VolumeX : Volume2;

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
      <Markdown style={markdownStyles(theme)}>{content + (streaming ? ' ▍' : '')}</Markdown>

      {sources && sources.length > 0 ? (
        <View
          style={{
            flexDirection: 'row',
            flexWrap: 'wrap',
            gap: spacing.xxs,
            paddingBottom: spacing.xs,
          }}
        >
          {sources.map((source, i) => (
            <View
              key={`${source.title}-${source.page ?? i}`}
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                gap: 4,
                backgroundColor: colors.bgSunken,
                borderWidth: 1,
                borderColor: colors.borderSubtle,
                borderRadius: radius.full,
                paddingHorizontal: spacing.xs,
                paddingVertical: 3,
              }}
            >
              <FileText size={11} color={colors.textTertiary} strokeWidth={2} />
              <Text variant="caption" color="textSecondary" numberOfLines={1}>
                {source.title}
                {source.page ? ` · ${source.page}` : ''}
              </Text>
            </View>
          ))}
        </View>
      ) : null}

      {!streaming && content ? (
        <View style={{ flexDirection: 'row', paddingBottom: spacing.xxs }}>
          <PressableScale onPress={toggleSpeech} accessibilityLabel="Speak" hitSlop={8}>
            <SpeechIcon
              size={15}
              color={speaking ? colors.primary : colors.textTertiary}
              strokeWidth={2}
            />
          </PressableScale>
        </View>
      ) : null}
    </View>
  );
});
