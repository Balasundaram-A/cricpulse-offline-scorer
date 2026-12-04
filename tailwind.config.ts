import type { Config } from 'tailwindcss';

const config: Config = {
  darkMode: 'class',
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        emeraldDeep: {
          50: '#eef4ff',
          100: '#dbeafe',
          500: '#2563eb',
          600: '#1d4ed8',
          700: '#1e3a8a',
          800: '#0f2557',
          900: '#091538',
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
          light: '#f4f7fb',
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
        elevated: '0 10px 30px -6px rgba(15, 37, 87, 0.24)',
      },
    },
  },
  plugins: [],
};

export default config;

