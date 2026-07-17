import { useMutation } from '@tanstack/react-query';
import { CameraView, useCameraPermissions } from 'expo-camera';
import { router, useLocalSearchParams } from 'expo-router';
import { ArrowLeft, ArrowRight, CheckCircle2, ScanLine, XCircle } from 'lucide-react-native';
import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { I18nManager, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Button, PressableScale, Text } from '@/shared/components/ui';
import { minTouchTarget, useTheme } from '@/theme';

import { eventsRepository, type ScanResult } from '../api/events.repository';

export function TicketScannerScreen() {
  const { t } = useTranslation();
  const { colors, spacing, radius } = useTheme();
  const insets = useSafeAreaInsets();
  const { eventId } = useLocalSearchParams<{ eventId: string }>();
  const [permission, requestPermission] = useCameraPermissions();
  const [lastResult, setLastResult] = useState<ScanResult | null>(null);
  const busyRef = useRef(false);
  const BackIcon = I18nManager.isRTL ? ArrowRight : ArrowLeft;

  const verify = useMutation({
    mutationFn: (code: string) => eventsRepository.verifyTicket(code),
    onSuccess: (result) => setLastResult(result),
    onError: () => setLastResult({ result: 'invalid' }),
    onSettled: () => {
      // Small cooldown so one QR doesn't fire a burst of verifications.
      setTimeout(() => {
        busyRef.current = false;
      }, 1800);
    },
  });

  const onScanned = ({ data }: { data: string }) => {
    if (busyRef.current) return;
    busyRef.current = true;
    verify.mutate(data);
  };

  const banner =
    lastResult === null
      ? null
      : lastResult.result === 'ok'
        ? { color: colors.success, Icon: CheckCircle2, text: t('events.scanOk', { name: lastResult.attendeeName }) }
        : lastResult.result === 'already_used'
          ? { color: colors.warning, Icon: XCircle, text: t('events.scanUsed', { name: lastResult.attendeeName }) }
          : { color: colors.danger, Icon: XCircle, text: t('events.scanInvalid') };

  return (
    <View style={{ flex: 1, backgroundColor: colors.bgCanvas }}>
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          gap: spacing.sm,
          paddingTop: insets.top + spacing.xs,
          paddingHorizontal: spacing.gutter,
          paddingBottom: spacing.xs,
        }}
      >
        <PressableScale
          onPress={() => router.back()}
          accessibilityLabel="Back"
          style={{
            width: minTouchTarget,
            height: minTouchTarget,
            borderRadius: radius.sm,
            backgroundColor: colors.bgSurface,
            borderWidth: 1,
            borderColor: colors.borderSubtle,
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <BackIcon size={20} color={colors.textPrimary} strokeWidth={2} />
        </PressableScale>
        <Text variant="title3" style={{ flex: 1 }}>
          {t('events.scanTickets')}
        </Text>
      </View>

      {!permission?.granted ? (
        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', padding: spacing.xl, gap: spacing.md }}>
          <ScanLine size={40} color={colors.textTertiary} strokeWidth={1.5} />
          <Text variant="callout" color="textSecondary" align="center">
            {t('events.cameraPermission')}
          </Text>
          <Button label={t('events.allowCamera')} onPress={() => requestPermission()} />
        </View>
      ) : (
        <View style={{ flex: 1 }}>
          <CameraView
            style={{ flex: 1 }}
            facing="back"
            barcodeScannerSettings={{ barcodeTypes: ['qr'] }}
            onBarcodeScanned={eventId ? onScanned : undefined}
          />
          {banner ? (
            <View
              style={{
                position: 'absolute',
                left: spacing.gutter,
                right: spacing.gutter,
                bottom: insets.bottom + spacing.lg,
                backgroundColor: banner.color,
                borderRadius: radius.md,
                padding: spacing.md,
                flexDirection: 'row',
                alignItems: 'center',
                gap: spacing.sm,
              }}
            >
              <banner.Icon size={22} color="#FFFFFF" strokeWidth={2.25} />
              <Text variant="subhead" color="textInverse" style={{ flex: 1 }}>
                {banner.text}
              </Text>
            </View>
          ) : (
            <View
              style={{
                position: 'absolute',
                left: spacing.gutter,
                right: spacing.gutter,
                bottom: insets.bottom + spacing.lg,
                backgroundColor: 'rgba(0,0,0,0.6)',
                borderRadius: radius.md,
                padding: spacing.md,
              }}
            >
              <Text variant="footnote" color="textInverse" align="center">
                {t('events.scanHint')}
              </Text>
            </View>
          )}
        </View>
      )}
    </View>
  );
}
