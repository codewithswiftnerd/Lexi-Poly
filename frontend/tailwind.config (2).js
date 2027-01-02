/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      colors: {
        paper: { DEFAULT: '#FAF7F2', deep: '#F2EDE4' },
        ink: { DEFAULT: '#1F2421', soft: '#3A403C', muted: '#5C635E', faint: '#8A908B' },
        line: { DEFAULT: '#E4DED3', strong: '#D2CABC' },
        forest: { 50: '#EEF4F1', 100: '#D6E5DE', 500: '#3D7565', 600: '#2F5D50', 700: '#244A40', 800: '#1B3730' },
        clay: { 50: '#FBF1E8', 100: '#F5DFCB', 500: '#B5651D', 600: '#96521A' },
      },
      fontFamily: {
        serif: ['"Source Serif 4"', 'Georgia', 'serif'],
        sans: ['Inter', 'system-ui', '-apple-system', 'Segoe UI', 'sans-serif'],
        ipa: ['"Noto Sans"', '"Doulos SIL"', '"Charis SIL"', '"Segoe UI"', 'sans-serif'],
      },
      boxShadow: {
        soft: '0 1px 2px rgba(31,36,33,0.04), 0 4px 16px rgba(31,36,33,0.06)',
        lift: '0 8px 30px rgba(31,36,33,0.12)',
      },
      keyframes: {
        'fade-in': { from: { opacity: 0 }, to: { opacity: 1 } },
        'rise-in': { from: { opacity: 0, transform: 'translateY(6px)' }, to: { opacity: 1, transform: 'translateY(0)' } },
      },
      animation: {
        'fade-in': 'fade-in 180ms ease-out',
        'rise-in': 'rise-in 220ms ease-out',
      },
    },
  },
  plugins: [],
}
