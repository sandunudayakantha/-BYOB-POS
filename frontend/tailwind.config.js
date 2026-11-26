/** @type {import('tailwindcss').Config} */
export default {
  darkMode: 'class',
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        primary: {
          DEFAULT: 'rgb(var(--theme-primary-rgb) / <alpha-value>)',
          main: 'rgb(var(--theme-primary-rgb) / <alpha-value>)',
          hover: 'rgb(var(--theme-primary-hover-rgb) / <alpha-value>)',
          light: 'rgb(var(--theme-primary-light-rgb) / <alpha-value>)',
          border: 'rgb(var(--theme-primary-border-rgb) / <alpha-value>)',
          subtle: 'var(--theme-primary-subtle)',
          contrast: 'var(--theme-primary-contrast)',
        },
        brand: {
          50: 'rgb(var(--theme-primary-light-rgb) / <alpha-value>)',
          100: 'rgb(var(--theme-primary-light-rgb) / <alpha-value>)',
          200: 'rgb(var(--theme-primary-border-rgb) / <alpha-value>)',
          500: 'rgb(var(--theme-primary-rgb) / <alpha-value>)',
          600: 'rgb(var(--theme-primary-hover-rgb) / <alpha-value>)',
        },
        success: {
          DEFAULT: 'rgb(var(--theme-success-rgb) / <alpha-value>)',
          hover: 'rgb(var(--theme-success-hover-rgb) / <alpha-value>)',
          bg: 'rgb(var(--theme-success-bg-rgb) / <alpha-value>)',
          border: 'rgb(var(--theme-success-border-rgb) / <alpha-value>)',
          text: 'rgb(var(--theme-success-text-rgb) / <alpha-value>)',
        },
        info: {
          DEFAULT: 'rgb(var(--theme-info-rgb) / <alpha-value>)',
          hover: 'rgb(var(--theme-info-hover-rgb) / <alpha-value>)',
          bg: 'rgb(var(--theme-info-bg-rgb) / <alpha-value>)',
          border: 'rgb(var(--theme-info-border-rgb) / <alpha-value>)',
          text: 'rgb(var(--theme-info-text-rgb) / <alpha-value>)',
        },
        warning: {
          DEFAULT: 'rgb(var(--theme-warning-rgb) / <alpha-value>)',
          hover: 'rgb(var(--theme-warning-hover-rgb) / <alpha-value>)',
          bg: 'rgb(var(--theme-warning-bg-rgb) / <alpha-value>)',
          border: 'rgb(var(--theme-warning-border-rgb) / <alpha-value>)',
          text: 'rgb(var(--theme-warning-text-rgb) / <alpha-value>)',
        },
        danger: {
          DEFAULT: 'rgb(var(--theme-danger-rgb) / <alpha-value>)',
          hover: 'rgb(var(--theme-danger-hover-rgb) / <alpha-value>)',
          bg: 'rgb(var(--theme-danger-bg-rgb) / <alpha-value>)',
          border: 'rgb(var(--theme-danger-border-rgb) / <alpha-value>)',
          text: 'rgb(var(--theme-danger-text-rgb) / <alpha-value>)',
        },
        canvas: 'rgb(var(--theme-canvas-rgb) / <alpha-value>)',
        surface: {
          DEFAULT: 'rgb(var(--theme-surface-rgb) / <alpha-value>)',
          muted: 'rgb(var(--theme-surface-muted-rgb) / <alpha-value>)',
          subtle: 'rgb(var(--theme-surface-subtle-rgb) / <alpha-value>)',
          hover: 'rgb(var(--theme-surface-hover-rgb) / <alpha-value>)',
        },
        theme: {
          DEFAULT: 'rgb(var(--theme-border-rgb) / <alpha-value>)',
          subtle: 'rgb(var(--theme-border-subtle-rgb) / <alpha-value>)',
        },
        ink: {
          DEFAULT: 'rgb(var(--theme-ink-rgb) / <alpha-value>)',
          secondary: 'rgb(var(--theme-ink-secondary-rgb) / <alpha-value>)',
          muted: 'rgb(var(--theme-ink-muted-rgb) / <alpha-value>)',
        },
        feedback: {
          success: 'rgb(var(--theme-success-rgb) / <alpha-value>)',
          info: 'rgb(var(--theme-info-rgb) / <alpha-value>)',
          warning: 'rgb(var(--theme-warning-rgb) / <alpha-value>)',
          error: 'rgb(var(--theme-danger-rgb) / <alpha-value>)',
        },
        customer: {
          bg: 'rgb(var(--theme-customer-bg-rgb) / <alpha-value>)',
          surface: 'rgb(var(--theme-customer-surface-rgb) / <alpha-value>)',
          elevated: 'rgb(var(--theme-customer-elevated-rgb) / <alpha-value>)',
          drawer: 'rgb(var(--theme-customer-drawer-rgb) / <alpha-value>)',
        },
      },
      spacing: {
        'form-field': '1.25rem',
        'form-section': '2rem',
      },
      width: {
        'modal-sm': '24rem',
        'modal-md': '32rem',
        'modal-lg': '48rem',
        'drawer-md': '28rem',
      },
      borderRadius: {
        token: 'var(--theme-radius-control)',
        card: 'var(--theme-radius-card)',
      },
      boxShadow: {
        card: 'var(--theme-shadow-sm)',
        modal: 'var(--theme-shadow)',
        'ap-sm': 'var(--theme-shadow-sm)',
        ap: 'var(--theme-shadow)',
      },
      fontFamily: {
        sans: ['"Nunito Sans"', 'system-ui', '-apple-system', 'sans-serif'],
      },
    },
  },
  plugins: [],
};
