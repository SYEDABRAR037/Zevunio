import type { Config } from "tailwindcss";

const config: Config = {
  content: ["./src/**/*.{js,ts,jsx,tsx,mdx}"],
  theme: {
    extend: {
      colors: {
        brand: {
          primary: "#7165E8",
          "primary-contrast": "#6B5CDB",
          ink: "#111322",
          background: "#F7F8FC",
          success: "#21B889",
        },
      },
    },
  },
  plugins: [],
};

export default config;
