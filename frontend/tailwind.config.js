/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      colors: {
        saffron: {
          DEFAULT: '#FF9933',
          hover: '#E6821E',
          soft: '#FFF4E8',
          border: '#FFD8B0',
          deep: '#B85D00',
        },
        indiaGreen: {
          DEFAULT: '#138808',
          hover: '#0E6A05',
          soft: '#EDF7EC',
          border: '#BEE3BA',
          deep: '#0A4F04',
        },
        chakraBlue: {
          DEFAULT: '#0A2472',
          hover: '#071A54',
          soft: '#EEF2FA',
          border: '#C5D4F0',
        },
        cream: '#F9FAF7',
        ink: '#252525',
        muted: '#737373',
        line: '#E8E8E8',
        warmEarth: '#8D5B2C',
        danger: {
          DEFAULT: '#C2410C',
          soft: '#FFF1EB',
          border: '#F7C9B6',
        },
      },
      boxShadow: {
        card: '0 2px 10px rgba(37, 37, 37, 0.04)',
        cardHover: '0 8px 24px rgba(37, 37, 37, 0.07)',
        soft: '0 1px 4px rgba(37, 37, 37, 0.05)',
      },
      fontFamily: {
        sans: ['"Plus Jakarta Sans"', '"Segoe UI"', 'system-ui', '-apple-system', 'sans-serif'],
      },
    },
  },
  plugins: [],
};
