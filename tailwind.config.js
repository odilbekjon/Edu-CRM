/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  // `dark:` variantlari ham ilovaning o'z dark rejimiga (<html data-theme="dark">) bog'lanadi
  darkMode: ["selector", '[data-theme="dark"]'],
  theme: {
    extend: {
      // Dark/light rejimga moslashuvchi ranglar (qiymatlari src/index.css dagi CSS o'zgaruvchilarda)
      colors: {
        surface: "var(--surface)",
        surface2: "var(--surface-2)",
        line: "var(--border)",
        ink: "var(--ink)",
        body: "var(--text)",
        muted: "var(--muted)",
        primary: "var(--primary)",
        page: "var(--bg)",
        danger: "var(--danger)",
        success: "var(--success)",
      },
      // `border`, `divide-*` kabi sinflar rangsiz ishlatilsa Tailwind'ning qattiq #e5e7eb rangi dark rejimda "yorib" ketadi
      borderColor: {
        DEFAULT: "var(--border)",
      },
    },
  },
  plugins: [],
}
