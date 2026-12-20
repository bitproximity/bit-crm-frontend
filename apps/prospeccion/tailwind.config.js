/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      colors: {
        brand: { bg: '#080712', panel: '#100E1C', panel2: '#151227', border: '#211D34', violet: '#8500FF', magenta: '#E000FF', ice: '#D9F6FF', white: '#FBFAFF', muted: '#8B87A3' },
      },
      fontFamily: { sora: ['Sora', 'sans-serif'], manrope: ['Manrope', 'sans-serif'], mono: ['"Space Mono"', 'monospace'] },
      backgroundImage: { 'brand-gradient': 'linear-gradient(90deg, #8500FF 0%, #E000FF 100%)' },
    },
  },
  plugins: [],
};
