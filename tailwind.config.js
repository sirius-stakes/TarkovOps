/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        base: 'rgb(var(--tw-base) / <alpha-value>)',
        panel: 'rgb(var(--tw-panel) / <alpha-value>)',
        panel2: 'rgb(var(--tw-panel2) / <alpha-value>)',
        panel3: 'rgb(var(--tw-panel3) / <alpha-value>)',
        'panel-active': 'rgb(var(--tw-panel-active) / <alpha-value>)',
        line: 'rgb(var(--tw-line) / <alpha-value>)',
        ink: 'rgb(var(--tw-ink) / <alpha-value>)',
        muted: 'rgb(var(--tw-muted) / <alpha-value>)',
        amber: {
          DEFAULT: 'rgb(var(--tw-amber) / <alpha-value>)',
          soft: 'rgb(var(--tw-amber-soft) / <alpha-value>)',
        },
        danger: 'rgb(var(--tw-danger) / <alpha-value>)',
        info: 'rgb(var(--tw-info) / <alpha-value>)',
        ok: 'rgb(var(--tw-ok) / <alpha-value>)',
        locked: 'rgb(var(--tw-locked) / <alpha-value>)',
        slot: 'rgb(var(--tw-slot) / <alpha-value>)',
      },
      fontFamily: {
        display: ['Bahnschrift', '"DIN Alternate"', '"Yu Gothic UI"', '"Hiragino Kaku Gothic ProN"', 'system-ui', 'sans-serif'],
        sans: ['Inter', '"Segoe UI"', '"Hiragino Kaku Gothic ProN"', '"Yu Gothic UI"', '"Yu Gothic"', 'system-ui', 'sans-serif'],
        mono: ['"Cascadia Mono"', '"JetBrains Mono"', 'Consolas', 'monospace'],
      },
      boxShadow: {
        panel: 'var(--tw-panel-shadow)',
        slot: 'var(--tw-slot-shadow)',
      },
      letterSpacing: {
        widest2: '0.18em',
      },
    },
  },
  plugins: [],
};
