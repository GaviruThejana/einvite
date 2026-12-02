/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      fontFamily: {
        sans: ['DM Sans', 'sans-serif'],
        serif: ['Lora', 'Georgia', 'serif'],
      },
      colors: {
        gather: {
          ink: '#273b30',
          forest: '#365841',
          sage: '#71856a',
          canvas: '#f8f9f5',
          panel: '#edf0e3',
        },
      },
    },
  },
  plugins: [],
};
