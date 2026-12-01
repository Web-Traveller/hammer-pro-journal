/**
 * Centralized JS Design Tokens (mirrors src/theme/colors.css & typography.css)
 * Use these constants in Chart.js configs and JS components so theme swaps
 * happen in one place.
 */

export const THEME_COLORS = {
  bgCanvas: '#f8fafc',
  panelBg: '#ffffff',
  panelSubtle: '#f1f5f9',
  borderLight: '#e2e8f0',
  textMain: '#0f172a',
  textMuted: '#64748b',
  textLight: '#94a3b8',

  heroGreen: '#064e3b',
  emerald: '#10b981',
  emeraldDark: '#059669',
  roseAccent: '#e11d48',
  roseText: '#be123c',
  roseSoft: '#f43f5e',
  blueText: '#1d4ed8',
  purpleText: '#7e22ce',
};

export const THEME_TYPOGRAPHY = {
  fontSans: "'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif",
  fontMono: "'JetBrains Mono', ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace",
};
