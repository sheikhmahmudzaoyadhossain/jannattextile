/** @type {import('tailwindcss').Config} */
module.exports = {
  content: [
    "./src/pages/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/components/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/app/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  darkMode: 'class',
  theme: {
    extend: {
      colors: {
        cad: {
          bg: '#0B0D12',
          surface: '#11141C',
          panel: '#161B26',
          border: '#1E293B',
          hover: '#242C3D',
          accent: '#06B6D4',
          accentHover: '#0891B2',
          amber: '#F59E0B',
          warn: '#F59E0B',
          success: '#10B981',
          danger: '#EF4444'
        }
      }
    },
  },
  plugins: [],
}
