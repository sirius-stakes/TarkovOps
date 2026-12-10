/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        base: '#121411',
        panel: '#181B17',
        panel2: '#20241E',
        line: '#2E342C',
        ink: '#C7BBA4',
        muted: '#938A79',
        amber: {
          DEFAULT: '#D4963B',
          soft: '#E4B15F',
        },
        danger: '#B4543A',
        info: '#7F8F79',
        ok: '#5D8A4E',
        locked: '#61685E',
        slot: '#0E100D',
      },
      fontFamily: {
        display: ['Bahnschrift', '"DIN Alternate"', '"Arial Narrow"', '"Yu Gothic UI"', 'system-ui', 'sans-serif'],
        sans: ['Inter', '"Segoe UI"', '"Hiragino Kaku Gothic ProN"', '"Yu Gothic"', 'system-ui', 'sans-serif'],
        mono: ['"Cascadia Mono"', '"JetBrains Mono"', 'Consolas', 'monospace'],
      },
      boxShadow: {
        panel: '0 1px 0 rgba(199,187,164,0.035) inset, 0 14px 34px rgba(0,0,0,0.38)',
        slot: 'inset 0 0 0 1px rgba(0,0,0,0.65), inset 0 10px 22px rgba(0,0,0,0.45)',
      },
      letterSpacing: {
        widest2: '0.18em',
      },
    },
  },
  plugins: [],
};
