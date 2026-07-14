import * as Localization from 'expo-localization';
import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';
import { I18nManager } from 'react-native';

import ar from './locales/ar.json';
import ckb from './locales/ckb.json';
import en from './locales/en.json';
import kmr from './locales/kmr.json';

export const SUPPORTED_LANGUAGES = ['en', 'ckb', 'kmr', 'ar'] as const;
export type AppLanguage = (typeof SUPPORTED_LANGUAGES)[number];

export const LANGUAGE_META: Record<AppLanguage, { native: string; rtl: boolean }> = {
  en: { native: 'English', rtl: false },
  ckb: { native: 'کوردیی ناوەندی', rtl: true },
  kmr: { native: 'Kurmancî', rtl: false },
  ar: { native: 'العربية', rtl: true },
};

function detectDeviceLanguage(): AppLanguage {
  const tags = Localization.getLocales().map((l) => l.languageCode?.toLowerCase());
  for (const tag of tags) {
    if (tag === 'ckb' || tag === 'ku') return 'ckb';
    if (tag === 'kmr') return 'kmr';
    if (tag === 'ar') return 'ar';
    if (tag === 'en') return 'en';
  }
  return 'en';
}

export function initI18n(persistedLanguage?: AppLanguage) {
  const lng = persistedLanguage ?? detectDeviceLanguage();

  i18n.use(initReactI18next).init({
    resources: {
      en: { translation: en },
      ckb: { translation: ckb },
      kmr: { translation: kmr },
      ar: { translation: ar },
    },
    lng,
    fallbackLng: 'en',
    interpolation: { escapeValue: false },
    returnNull: false,
  });

  syncRtl(lng);
  return i18n;
}

/**
 * Aligns native layout direction with the active language.
 * Returns true when a direction flip was applied — caller must reload the app
 * (expo-updates reloadAsync / DevSettings) for RTL to take full effect.
 */
export function syncRtl(language: AppLanguage): boolean {
  const shouldBeRtl = LANGUAGE_META[language].rtl;
  if (I18nManager.isRTL !== shouldBeRtl) {
    I18nManager.allowRTL(shouldBeRtl);
    I18nManager.forceRTL(shouldBeRtl);
    return true;
  }
  return false;
}

export async function changeLanguage(language: AppLanguage): Promise<{ needsReload: boolean }> {
  await i18n.changeLanguage(language);
  const needsReload = syncRtl(language);
  return { needsReload };
}

export default i18n;
