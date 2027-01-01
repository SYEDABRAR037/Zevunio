import type { Config } from "tailwindcss";

const config: Config = {
  content: ["./src/**/*.{js,ts,jsx,tsx,mdx}"],
  theme: {
    extend: {
      colors: {
        brand: {
          deep: "#05261F",
          forest: "#08453A",
          rich: "#0C6B5B",
          emerald: "#12987F",
          mint: "#3FC0A6",
          aqua: "#8CDCC9",
          pale: "#DDF4ED",
          primary: "#0C6B5B",
          "primary-contrast": "#08453A",
          ink: "#05261F",
          background: "#F5FAF8",
          surface: "#FFFFFF",
          border: "#D7E8E2",
          focus: "#0C6B5B",
          success: "#21B889",
          warning: "#A15C07",
          danger: "#B42318",
          info: "#175CD3",
        },
      },
      fontFamily: {
        sans: ["Inter", "ui-sans-serif", "system-ui", "-apple-system", "BlinkMacSystemFont", "Segoe UI", "sans-serif"],
      },
      borderRadius: { card: "1.5rem" },
      boxShadow: { brand: "0 12px 36px rgb(5 38 31 / 7%)" },
    },
  },
  plugins: [],
};

export default config;
