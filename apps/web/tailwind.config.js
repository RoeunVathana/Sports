/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,jsx,ts,tsx}'],
  theme: {
    extend: {
      colors: {
        stadium: {
          bg: '#060b14',
          surface: '#0f192d',
          card: '#13213b',
          emerald: '#10b981',
          neon: '#34d399',
          orange: '#ff6b2c'
        }
      },
      boxShadow: {
        glow: '0 12px 36px rgba(16, 185, 129, 0.28)',
        card: '0 18px 44px rgba(2, 6, 23, 0.55)'
      }
    }
  },
  plugins: []
};
