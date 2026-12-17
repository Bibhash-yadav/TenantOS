export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  // classes built at runtime (badge-${color}, tint-${tint}) must survive Tailwind v3's purge
  safelist: [{ pattern: /^(badge|tint)-(green|blue|amber|red|slate|violet|indigo|emerald|rose|sky)$/ }, 'btn', 'hero'],
  theme: {
    extend: {
      fontFamily: { sans: ['Inter', 'ui-sans-serif', 'system-ui', '-apple-system', 'Segoe UI', 'Roboto', 'Helvetica Neue', 'Arial', 'sans-serif'] },
      colors: { brand: { 50: '#eef2ff', 100: '#e0e7ff', 200: '#c7d2fe', 300: '#a5b4fc', 400: '#818cf8', 500: '#6366f1', 600: '#4f46e5', 700: '#4338ca', 800: '#3730a3', 900: '#1e1b4b' } },
      boxShadow: { glass: '0 8px 32px rgba(49,46,129,.10)', 'glass-lg': '0 24px 64px rgba(49,46,129,.20)' },
    },
  },
  plugins: [],
};
