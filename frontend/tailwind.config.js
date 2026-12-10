/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        navy: {
          950: '#09192B',
          900: '#0F2942',
          800: '#173A5E',
          700: '#1E4D7B',
        },
        teal: {
          50: '#F0FDFA',
          100: '#CCFBF1',
          200: '#99F6E4',
          500: '#14B8A6',
          600: '#0D9488',
          700: '#0F766E',
          800: '#115E59',
        },
      },
      fontFamily: {
        sans: ['"Plus Jakarta Sans"', 'Inter', 'system-ui', '-apple-system', 'sans-serif'],
      },
      boxShadow: {
        soft: '0 2px 12px -2px rgba(15, 41, 66, 0.06), 0 1px 4px -1px rgba(15, 41, 66, 0.04)',
        card: '0 4px 20px -4px rgba(15, 41, 66, 0.08)',
      },
    },
  },
  plugins: [],
};
