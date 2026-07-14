/**
 * UniHub design tokens — single source of truth for color, space, type, motion.
 * Components consume these via `useTheme()`; never hard-code raw values in features.
 * Spec: docs/05-design-system.md
 */

export const palette = {
  // Brand — "UniHub Purple"
  primary50: '#F0EFFE',
  primary100: '#E2E0FD',
  primary300: '#A5A0F8',
  primary500: '#6C63FF',
  primary600: '#5A50E8',
  primary700: '#483FC4',
  primary900: '#2A2478',

  // Functional
  successLight: '#10B981',
  successDark: '#34D399',
  warningLight: '#F59E0B',
  warningDark: '#FBBF24',
  dangerLight: '#EF4444',
  dangerDark: '#F87171',
  infoLight: '#3B82F6',
  infoDark: '#60A5FA',
  streakLight: '#FF6B35',
  streakDark: '#FF7A47',
  xpLight: '#F5B301',
  xpDark: '#FFC838',

  white: '#FFFFFF',
  black: '#000000',
} as const;

type ColorTokenName =
  | 'bgCanvas'
  | 'bgSurface'
  | 'bgRaised'
  | 'bgSunken'
  | 'borderSubtle'
  | 'borderStrong'
  | 'textPrimary'
  | 'textSecondary'
  | 'textTertiary'
  | 'textInverse'
  | 'primary'
  | 'primaryPressed'
  | 'primaryTint'
  | 'primaryTintBorder'
  | 'primaryText'
  | 'success'
  | 'warning'
  | 'danger'
  | 'info'
  | 'streak'
  | 'xp'
  | 'overlay'
  | 'glassSurface'
  | 'glassBorder'
  | 'skeleton'
  | 'skeletonHighlight';

/** Module accent colors — icons, empty states, category chips only. */
export const moduleAccents = {
  ai: '#6C63FF',
  library: '#0EA5E9',
  community: '#F97316',
  groups: '#10B981',
  marketplace: '#EC4899',
  jobs: '#3B82F6',
  tutoring: '#8B5CF6',
  events: '#F59E0B',
  focus: '#14B8A6',
} as const;

const light: Record<ColorTokenName, string> = {
  bgCanvas: '#F7F7FB',
  bgSurface: '#FFFFFF',
  bgRaised: '#FFFFFF',
  bgSunken: '#EFEFF6',
  borderSubtle: '#E8E8F0',
  borderStrong: '#D4D4E0',
  textPrimary: '#17171F',
  textSecondary: '#5C5C6E',
  textTertiary: '#8E8EA0',
  textInverse: '#FFFFFF',

  primary: palette.primary500,
  primaryPressed: palette.primary600,
  primaryTint: palette.primary50,
  primaryTintBorder: palette.primary100,
  /** Small text on light surfaces needs the darker step for AA contrast. */
  primaryText: palette.primary700,

  success: palette.successLight,
  warning: palette.warningLight,
  danger: palette.dangerLight,
  info: palette.infoLight,
  streak: palette.streakLight,
  xp: palette.xpLight,

  overlay: 'rgba(23, 23, 31, 0.45)',
  glassSurface: 'rgba(255, 255, 255, 0.72)',
  glassBorder: 'rgba(255, 255, 255, 0.35)',
  skeleton: '#EAEAF2',
  skeletonHighlight: '#F5F5FA',
};

const dark: Record<ColorTokenName, string> = {
  bgCanvas: '#0D0D14',
  bgSurface: '#16161F',
  bgRaised: '#1D1D29',
  bgSunken: '#10101A',
  borderSubtle: '#262633',
  borderStrong: '#33334A',
  textPrimary: '#F2F2F7',
  textSecondary: '#A0A0B2',
  textTertiary: '#6E6E80',
  textInverse: '#17171F',

  primary: palette.primary500,
  primaryPressed: palette.primary600,
  primaryTint: 'rgba(108, 99, 255, 0.14)',
  primaryTintBorder: 'rgba(108, 99, 255, 0.28)',
  primaryText: palette.primary300,

  success: palette.successDark,
  warning: palette.warningDark,
  danger: palette.dangerDark,
  info: palette.infoDark,
  streak: palette.streakDark,
  xp: palette.xpDark,

  overlay: 'rgba(0, 0, 0, 0.6)',
  glassSurface: 'rgba(22, 22, 31, 0.72)',
  glassBorder: 'rgba(255, 255, 255, 0.12)',
  skeleton: '#1F1F2B',
  skeletonHighlight: '#282836',
};

export const colorSchemes = { light, dark } as const;
export type ColorScheme = keyof typeof colorSchemes;
export type ThemeColors = typeof light;

/** Signature brand gradient — heroes, streak card, level-up, FAB. */
export const brandGradient = ['#6C63FF', '#8B7CF8', '#A78BFA'] as const;

/** 4pt spacing scale. Screen gutter = 20, card padding = 16, section gap = 28. */
export const spacing = {
  xxs: 4,
  xs: 8,
  sm: 12,
  md: 16,
  gutter: 20,
  lg: 24,
  section: 28,
  xl: 32,
  xxl: 40,
  xxxl: 48,
  huge: 64,
} as const;

export const radius = {
  xs: 8,
  sm: 12,
  md: 16,
  lg: 20,
  xl: 28,
  full: 9999,
} as const;

export type TypeVariant =
  | 'display'
  | 'title1'
  | 'title2'
  | 'title3'
  | 'headline'
  | 'body'
  | 'callout'
  | 'subhead'
  | 'footnote'
  | 'caption'
  | 'mono';

export const typography: Record<
  TypeVariant,
  { fontSize: number; lineHeight: number; fontWeight: '400' | '500' | '600' | '700' | '800'; letterSpacing?: number }
> = {
  display: { fontSize: 34, lineHeight: 41, fontWeight: '800', letterSpacing: -0.4 },
  title1: { fontSize: 28, lineHeight: 34, fontWeight: '700', letterSpacing: -0.4 },
  title2: { fontSize: 22, lineHeight: 28, fontWeight: '700', letterSpacing: -0.4 },
  title3: { fontSize: 18, lineHeight: 24, fontWeight: '600' },
  headline: { fontSize: 16, lineHeight: 22, fontWeight: '600' },
  body: { fontSize: 16, lineHeight: 24, fontWeight: '400' },
  callout: { fontSize: 15, lineHeight: 20, fontWeight: '400' },
  subhead: { fontSize: 14, lineHeight: 20, fontWeight: '500' },
  footnote: { fontSize: 13, lineHeight: 18, fontWeight: '400' },
  caption: { fontSize: 11, lineHeight: 14, fontWeight: '500' },
  mono: { fontSize: 14, lineHeight: 20, fontWeight: '400' },
};

/** Motion tokens — every animation in the app derives from these. */
export const motion = {
  duration: { fast: 150, base: 250, slow: 400 },
  spring: {
    standard: { damping: 18, stiffness: 220 },
    playful: { damping: 12, stiffness: 180 },
  },
  pressScale: 0.97,
} as const;

/** Elevation — soft tinted shadows on light; dark mode uses surface + border instead. */
export const elevation = {
  e1: {
    shadowColor: '#17171F',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.06,
    shadowRadius: 8,
    elevation: 2,
  },
  e2: {
    shadowColor: '#17171F',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.08,
    shadowRadius: 16,
    elevation: 5,
  },
  e3: {
    shadowColor: palette.primary500,
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.24,
    shadowRadius: 28,
    elevation: 9,
  },
} as const;

export const hitSlop = { top: 8, bottom: 8, left: 8, right: 8 } as const;
export const minTouchTarget = 44;
