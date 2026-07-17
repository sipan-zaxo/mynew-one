import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Image } from 'expo-image';
import * as ImagePicker from 'expo-image-picker';
import { router } from 'expo-router';
import { ImagePlus, X } from 'lucide-react-native';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ScrollView, Switch, TextInput, View } from 'react-native';

import { AuthScaffold } from '@/features/auth/components/AuthScaffold';
import { AppError } from '@/lib/errors';
import { Button, Card, Chip, PressableScale, Text } from '@/shared/components/ui';
import { toast } from '@/shared/store/ui.store';
import { useTheme } from '@/theme';

import { listingRepository } from '../api/listing.repository';
import {
  LISTING_CATEGORIES,
  LISTING_CONDITIONS,
  type ListingCategory,
  type ListingCondition,
  type ListingCurrency,
} from '../types/marketplace.types';

const MAX_IMAGES = 5;

export function CreateListingScreen() {
  const { t } = useTranslation();
  const { colors, spacing, radius } = useTheme();
  const queryClient = useQueryClient();

  const [category, setCategory] = useState<ListingCategory | null>(null);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [price, setPrice] = useState('');
  const [currency, setCurrency] = useState<ListingCurrency>('IQD');
  const [condition, setCondition] = useState<ListingCondition | null>(null);
  const [city, setCity] = useState('');
  const [isNegotiable, setIsNegotiable] = useState(true);
  const [images, setImages] = useState<{ uri: string; mimeType: string }[]>([]);

  const create = useMutation({
    mutationFn: () =>
      listingRepository.create({
        category: category!,
        title,
        description,
        price: Math.round(Number(price)),
        currency,
        isNegotiable,
        condition: condition ?? undefined,
        city,
        images,
      }),
    onSuccess: (listingId) => {
      queryClient.invalidateQueries({ queryKey: ['marketplace'] });
      router.replace({ pathname: '/marketplace/[listingId]', params: { listingId } });
    },
    onError: (error) =>
      toast.error(t(error instanceof AppError ? error.messageKey : 'errors.generic')),
  });

  const pickImages = async () => {
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      allowsMultipleSelection: true,
      selectionLimit: MAX_IMAGES - images.length,
      quality: 0.8,
    });
    if (result.canceled) return;
    const picked = result.assets.map((a) => ({ uri: a.uri, mimeType: a.mimeType ?? 'image/jpeg' }));
    setImages((prev) => [...prev, ...picked].slice(0, MAX_IMAGES));
  };

  const priceValue = Number(price);
  const canSubmit =
    !!category &&
    title.trim().length >= 3 &&
    description.trim().length >= 3 &&
    price.trim().length > 0 &&
    Number.isFinite(priceValue) &&
    priceValue >= 0 &&
    city.trim().length >= 2 &&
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
    <AuthScaffold title={t('marketplace.sell')} subtitle={t('marketplace.sellSubtitle')}>
      <View style={{ gap: spacing.md }}>
        {/* Photos */}
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs }}>
          {images.map((image, i) => (
            <View key={image.uri} style={{ position: 'relative' }}>
              <Image
                source={{ uri: image.uri }}
                style={{ width: 76, height: 76, borderRadius: radius.sm }}
                contentFit="cover"
                accessibilityIgnoresInvertColors
              />
              <PressableScale
                onPress={() => setImages((prev) => prev.filter((_, j) => j !== i))}
                accessibilityLabel={t('common.cancel')}
                hitSlop={8}
                style={{
                  position: 'absolute',
                  top: -6,
                  right: -6,
                  backgroundColor: colors.danger,
                  borderRadius: 10,
                  width: 20,
                  height: 20,
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <X size={12} color={colors.textInverse} strokeWidth={2.5} />
              </PressableScale>
            </View>
          ))}
          {images.length < MAX_IMAGES ? (
            <View>
              <Button
                label={t('marketplace.addPhotos')}
                variant="secondary"
                size="sm"
                leftIcon={<ImagePlus size={16} color={colors.primaryText} strokeWidth={2} />}
                onPress={pickImages}
              />
            </View>
          ) : null}
        </View>

        {/* Category */}
        <View style={{ gap: spacing.xs }}>
          <Text variant="subhead">{t('marketplace.categoryLabel')}</Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false}>
            <View style={{ flexDirection: 'row', gap: spacing.xs }}>
              {LISTING_CATEGORIES.map((c) => (
                <Chip
                  key={c}
                  label={t(`marketplace.categories.${c}`)}
                  selected={category === c}
                  onPress={() => setCategory(c)}
                />
              ))}
            </View>
          </ScrollView>
        </View>

        <TextInput
          value={title}
          onChangeText={setTitle}
          placeholder={t('marketplace.titlePlaceholder')}
          placeholderTextColor={colors.textTertiary}
          maxLength={120}
          style={inputStyle}
          accessibilityLabel={t('marketplace.titlePlaceholder')}
        />
        <TextInput
          value={description}
          onChangeText={setDescription}
          placeholder={t('marketplace.descriptionPlaceholder')}
          placeholderTextColor={colors.textTertiary}
          multiline
          maxLength={5000}
          style={[inputStyle, { minHeight: 100, textAlignVertical: 'top' }]}
          accessibilityLabel={t('marketplace.descriptionPlaceholder')}
        />

        {/* Price */}
        <View style={{ flexDirection: 'row', gap: spacing.xs, alignItems: 'center' }}>
          <TextInput
            value={price}
            onChangeText={(text) => setPrice(text.replace(/[^0-9]/g, ''))}
            placeholder={t('marketplace.pricePlaceholder')}
            placeholderTextColor={colors.textTertiary}
            keyboardType="number-pad"
            maxLength={12}
            style={[inputStyle, { flex: 1 }]}
            accessibilityLabel={t('marketplace.pricePlaceholder')}
          />
          <Chip label="IQD" selected={currency === 'IQD'} onPress={() => setCurrency('IQD')} />
          <Chip label="USD" selected={currency === 'USD'} onPress={() => setCurrency('USD')} />
        </View>

        {/* Condition */}
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs }}>
          {LISTING_CONDITIONS.map((c) => (
            <Chip
              key={c}
              label={t(`marketplace.conditions.${c}`)}
              selected={condition === c}
              onPress={() => setCondition(condition === c ? null : c)}
            />
          ))}
        </View>

        <TextInput
          value={city}
          onChangeText={setCity}
          placeholder={t('marketplace.cityPlaceholder')}
          placeholderTextColor={colors.textTertiary}
          maxLength={80}
          style={inputStyle}
          accessibilityLabel={t('marketplace.cityPlaceholder')}
        />

        <Card style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
          <View style={{ flex: 1 }}>
            <Text variant="subhead">{t('marketplace.negotiable')}</Text>
            <Text variant="caption" color="textTertiary">
              {t('marketplace.negotiableHint')}
            </Text>
          </View>
          <Switch
            value={isNegotiable}
            onValueChange={setIsNegotiable}
            trackColor={{ true: colors.primary, false: colors.borderSubtle }}
            accessibilityLabel={t('marketplace.negotiable')}
          />
        </Card>

        <Button
          label={t('marketplace.publish')}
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
