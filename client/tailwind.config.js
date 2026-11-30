/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}"
  ],
  theme: {
    extend: {
      colors: {
        academic: {
          navy: '#142B4A',     // Primary
          indigo: '#4F46E5',   // Accent / CTA
          blue: '#2563EB',     // Secondary
          bg: '#FFFFFF',       // Main background
          alt: '#F5F7FA',      // Alternate background
          text: '#1F2937',     // Primary text
          muted: '#64748B',    // Secondary text
          border: '#E2E8F0',   // Border
          success: '#15803D',  // Success
          error: '#DC2626',    // Error
          warning: '#B45309'   // Warning
        },
        brand: {
          50: '#f0f5fa',
          100: '#e1ecf6',
          500: '#2563eb',
          600: '#1d4ed8',
          700: '#142b4a',
          800: '#0f2038',
          900: '#0a1626'
        }
      },
      fontFamily: {
        sans: ['Inter', 'system-ui', '-apple-system', 'BlinkMacSystemFont', 'Segoe UI', 'Roboto', 'sans-serif']
      }
    }
  },
  plugins: []
};
