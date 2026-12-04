/** @type {import('tailwindcss').Config} */
module.exports = {
  theme: {
    screens: { sm: '99999px', md: '99999px', lg: '99999px' },
    extend: { fontFamily: { display: ['var(--font-outfit)', 'system-ui', 'sans-serif'] } },
  },
  presets: [require('@plateforme/ui/tailwind-preset')],
  content: [
    './app/**/*.{ts,tsx}',
    './components/**/*.{ts,tsx}',
    '../../packages/ui/src/**/*.{ts,tsx}',
  ],
};
