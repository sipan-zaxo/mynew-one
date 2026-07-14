/** @type {import('tailwindcss').Config} */
// Utility layer only — semantic/dynamic colors come from `useTheme()` (src/theme/tokens.ts).
// Values here mirror those tokens; if you change one, change both.
module.exports = {
  content: ['./src/**/*.{ts,tsx}'],
  presets: [require('nativewind/preset')],
  darkMode: 'class',
  theme: {
    extend: {
      colors: {
        primary: {
          50: '#F0EFFE',
          100: '#E2E0FD',
          300: '#A5A0F8',
          500: '#6C63FF',
          600: '#5A50E8',
          700: '#483FC4',
          900: '#2A2478',
        },
        canvas: { light: '#F7F7FB', dark: '#0D0D14' },
        surface: { light: '#FFFFFF', dark: '#16161F' },
        raised: { light: '#FFFFFF', dark: '#1D1D29' },
        sunken: { light: '#EFEFF6', dark: '#10101A' },
        success: '#10B981',
        warning: '#F59E0B',
        danger: '#EF4444',
        info: '#3B82F6',
        streak: '#FF6B35',
        xp: '#F5B301',
      },
      borderRadius: {
        xs: '8px',
        sm: '12px',
        md: '16px',
        lg: '20px',
        xl: '28px',
      },
      spacing: {
        gutter: '20px',
        section: '28px',
      },
    },
  },
  plugins: [],
};
