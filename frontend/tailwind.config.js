/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      fontFamily: {
        general: ['General', 'sans-serif'],
        chillax: ['Chillax', 'sans-serif'],
      },
    },
  },
  plugins: [],
};