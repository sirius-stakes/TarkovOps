/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        base: '#0B0D10',
        panel: '#14181F',
        panel2: '#1B212B',
        line: '#262E3D',
        ink: '#E6EDF3',
        muted: '#9BA7B4',
        amber: {
          DEFAULT: '#D97706',
          soft: '#F59E0B',
        },
        danger: '#DC2626',
        info: '#2563EB',
        ok: '#16A34A',
      },
      fontFamily: {
        display: ['Bahnschrift', '"DIN Alternate"', '"Arial Narrow"', 'system-ui', 'sans-serif'],
        sans: ['Inter', '"Segoe UI"', '"Hiragino Kaku Gothic ProN"', '"Yu Gothic"', 'sans-serif'],
        mono: ['"JetBrains Mono"', '"Cascadia Mono"', 'Consolas', 'monospace'],
      },
      boxShadow: {
        panel: '0 1px 0 rgba(255,255,255,0.03) inset, 0 12px 32px rgba(0,0,0,0.35)',
      },
      letterSpacing: {
        widest2: '0.18em',
      },
    },
  },
  plugins: [],
};
