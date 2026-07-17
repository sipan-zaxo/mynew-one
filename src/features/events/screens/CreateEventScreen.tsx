import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Image } from 'expo-image';
import * as ImagePicker from 'expo-image-picker';
import { router } from 'expo-router';
import { ImagePlus } from 'lucide-react-native';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ScrollView, TextInput, View } from 'react-native';

import { AuthScaffold } from '@/features/auth/components/AuthScaffold';
import { AppError } from '@/lib/errors';
import { Button, Chip, DateTimeField, Text } from '@/shared/components/ui';
import { toast } from '@/shared/store/ui.store';
import { useTheme } from '@/theme';

import { eventsRepository, EVENT_TYPES, type EventType } from '../api/events.repository';

export function CreateEventScreen() {
  const { t } = useTranslation();
  const { colors, spacing, radius } = useTheme();
  const queryClient = useQueryClient();

  const [type, setType] = useState<EventType>('seminar');
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [venue, setVenue] = useState('');
  const [mapUrl, setMapUrl] = useState('');
  const [startsAt, setStartsAt] = useState<Date | null>(null);
  const [capacity, setCapacity] = useState('');
  const [cover, setCover] = useState<{ uri: string; mimeType: string } | null>(null);

  const create = useMutation({
    mutationFn: () =>
      eventsRepository.create({
        type,
        title,
        description,
        venue,
        mapUrl: mapUrl || undefined,
        startsAt: startsAt!,
        capacity: capacity ? Number(capacity) : undefined,
        cover: cover ?? undefined,
      }),
    onSuccess: (newEventId) => {
      queryClient.invalidateQueries({ queryKey: ['events'] });
      router.replace({ pathname: '/events/[eventId]', params: { eventId: newEventId } });
    },
    onError: (error) =>
      toast.error(t(error instanceof AppError ? error.messageKey : 'errors.generic')),
  });

  const pickCover = async () => {
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      allowsEditing: true,
      aspect: [16, 9],
      quality: 0.8,
    });
    if (!result.canceled && result.assets[0]) {
      setCover({ uri: result.assets[0].uri, mimeType: result.assets[0].mimeType ?? 'image/jpeg' });
    }
  };

  const canSubmit =
    title.trim().length >= 3 &&
    description.trim().length >= 10 &&
    venue.trim().length >= 2 &&
    !!startsAt &&
    startsAt > new Date() &&
    !create.isPending;

  const inputStyle = {
    backgroundColor: colors.bgSunken,
    borderRadius: radius.sm,
    borderWidth: 1.5,
    borderColor: colors.borderSubtle,
    paddingHorizontal: spacing.md,
    paddingVertical: 12,
    color: colors.textPrimary,
    fontSize: 15,
    fontFamily: 'Inter_400Regular',
  } as const;

  return (
    <AuthScaffold title={t('events.create')} subtitle={t('events.createSubtitle')}>
      <View style={{ gap: spacing.md }}>
        {/* Cover */}
        {cover ? (
          <Image
            source={{ uri: cover.uri }}
            style={{ width: '100%', height: 150, borderRadius: radius.md }}
            contentFit="cover"
            accessibilityIgnoresInvertColors
          />
        ) : null}
        <Button
          label={cover ? t('events.changeCover') : t('events.addCover')}
          variant="secondary"
          leftIcon={<ImagePlus size={16} color={colors.primaryText} strokeWidth={2} />}
          onPress={pickCover}
        />

        <ScrollView horizontal showsHorizontalScrollIndicator={false}>
          <View style={{ flexDirection: 'row', gap: spacing.xs }}>
            {EVENT_TYPES.map((et) => (
              <Chip key={et} label={t(`events.types.${et}`)} selected={type === et} onPress={() => setType(et)} />
            ))}
          </View>
        </ScrollView>

        <TextInput
          value={title}
          onChangeText={setTitle}
          placeholder={t('events.titlePlaceholder')}
          placeholderTextColor={colors.textTertiary}
          maxLength={150}
          style={inputStyle}
          accessibilityLabel={t('events.titlePlaceholder')}
        />
        <TextInput
          value={description}
          onChangeText={setDescription}
          placeholder={t('events.descriptionPlaceholder')}
          placeholderTextColor={colors.textTertiary}
          multiline
          maxLength={10000}
          style={[inputStyle, { minHeight: 110, textAlignVertical: 'top' }]}
          accessibilityLabel={t('events.descriptionPlaceholder')}
        />
        <TextInput
          value={venue}
          onChangeText={setVenue}
          placeholder={t('events.venuePlaceholder')}
          placeholderTextColor={colors.textTertiary}
          maxLength={200}
          style={inputStyle}
          accessibilityLabel={t('events.venuePlaceholder')}
        />
        <TextInput
          value={mapUrl}
          onChangeText={setMapUrl}
          placeholder={t('events.mapPlaceholder')}
          placeholderTextColor={colors.textTertiary}
          autoCapitalize="none"
          keyboardType="url"
          style={inputStyle}
          accessibilityLabel={t('events.mapPlaceholder')}
        />

        <DateTimeField
          label={t('events.whenPlaceholder')}
          value={startsAt}
          onChange={setStartsAt}
          minimumDate={new Date()}
        />

        <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
          <Text variant="subhead">{t('events.capacityLabel')}</Text>
          <TextInput
            value={capacity}
            onChangeText={(text) => setCapacity(text.replace(/[^0-9]/g, ''))}
            placeholder={t('events.capacityPlaceholder')}
            placeholderTextColor={colors.textTertiary}
            keyboardType="number-pad"
            maxLength={5}
            style={[inputStyle, { flex: 1 }]}
            accessibilityLabel={t('events.capacityLabel')}
          />
        </View>

        <Button
          label={t('events.publish')}
          variant="gradient"
          size="lg"
          fullWidth
          disabled={!canSubmit}
          loading={create.isPending}
          onPress={() => create.mutate()}
        />
      </View>
    </AuthScaffold>
  );
}
