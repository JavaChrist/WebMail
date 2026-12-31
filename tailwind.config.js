/** @type {import('tailwindcss').Config} */
export default {
  // Le thème choisi dans l'application, pas celui du système.
  darkMode: "class",
  content: ["./src/**/*.{js,ts,jsx,tsx}"],
  theme: {
    extend: {
      fontFamily: {
        sans: ["var(--font-inter)", "Arial", "sans-serif"],
        title: ["var(--font-title)", "var(--font-inter)", "sans-serif"],
      },
      borderColor: { DEFAULT: "var(--l)" },
      // Valeurs posées par lib/theme.ts selon les réglages.
      colors: {
        canvas: "var(--bg)",
        surface: "var(--s)",
        subtle: "var(--s2)",
        ink: "var(--t)",
        muted: "var(--m)",
        line: "var(--l)",
        accent: {
          DEFAULT: "var(--a)",
          strong: "var(--ah)",
          text: "var(--at)",
          soft: "var(--as)",
        },
        // Barre des applications, identique dans tous les thèmes.
        rail: { DEFAULT: "#1D2024", active: "#353A41", text: "#C9CED5" },
      },
    },
  },
  plugins: [],
};
