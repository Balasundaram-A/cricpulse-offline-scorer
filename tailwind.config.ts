import type { Config } from 'tailwindcss';

const config: Config = {
  darkMode: 'class',
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        emeraldDeep: {
          50: '#ecfbf3',
          100: '#d1f5e1',
          500: '#0d8a55',
          600: '#0a6f45',
          700: '#085938',
          800: '#06472d',
          900: '#043320',
        },
        navyDark: {
          700: '#1b263b',
          800: '#131c2e',
          900: '#0b1220',
          950: '#070b14',
        },
        limeAccent: {
          400: '#a3e635',
          500: '#84cc16',
        },
        surface: {
          light: '#f6f8f7',
          card: '#ffffff',
          dark: '#0f1419',
          darkCard: '#171f26',
        },
      },
      fontFamily: {
        sans: ['"Plus Jakarta Sans"', 'Inter', 'system-ui', '-apple-system', 'sans-serif'],
        display: ['"Outfit"', 'Inter', 'system-ui', 'sans-serif'],
        mono: ['"JetBrains Mono"', 'ui-monospace', 'SFMono-Regular', 'monospace'],
      },
      boxShadow: {
        card: '0 2px 12px -2px rgba(11, 18, 32, 0.06), 0 1px 3px 0 rgba(11, 18, 32, 0.04)',
        elevated: '0 10px 30px -6px rgba(6, 71, 45, 0.16)',
      },
    },
  },
  plugins: [],
};

export default config;

