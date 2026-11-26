/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        obsidian: '#12100E',
        ivory: '#F4EFEA',
        taupe: '#9E9389',
        champagne: '#E8DDD0',
        sand: '#D6C7B6',
        amber: '#C88A55',
      },
      fontFamily: {
        sans: ['Inter', 'sans-serif'],
        display: ['Instrument Serif', 'serif'],
      },
    },
  },
  plugins: [],
};
