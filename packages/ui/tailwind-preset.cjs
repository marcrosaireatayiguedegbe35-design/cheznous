/** Preset Tailwind : les couleurs viennent des variables CSS de tokens.css. */
const c = (v) => `rgb(var(${v}) / <alpha-value>)`;
module.exports = {
  theme: {
    extend: {
      colors: {
        brand: {
          DEFAULT: c('--color-brand'),
          fg: c('--color-brand-fg'),
          soft: c('--color-brand-soft'),
        },
        accent: { DEFAULT: c('--color-accent'), fg: c('--color-accent-fg') },
        page: c('--color-page'),
        surface: c('--color-surface'),
        ink: c('--color-ink'),
        muted: c('--color-muted'),
        line: c('--color-line'),
        warn: c('--color-warn'),
        'warn-bg': c('--color-warn-bg'),
        night: c('--color-night'),
        chip: c('--color-chip'),
        peach: c('--color-peach'),
        mint: c('--color-mint'),
        lav: c('--color-lav'),
        leaf: c('--color-leaf'),
      },
      borderRadius: { '2xl': '1rem', '3xl': '1.75rem' },
      boxShadow: {
        card: '0 2px 14px rgb(11 40 32 / 0.08)',
        bar: '0 -4px 20px rgb(11 40 32 / 0.08)',
      },
      minHeight: { touch: '44px' },
      minWidth: { touch: '44px' },
    },
  },
};
