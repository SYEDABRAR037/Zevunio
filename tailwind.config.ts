import type { Config } from "tailwindcss";

const config: Config = {
  content: ["./src/**/*.{js,ts,jsx,tsx,mdx}"],
  theme: {
    extend: {
      colors: {
        brand: {
          primary: "#7165E8",
          ink: "#111322",
        },
      },
    },
  },
  plugins: [],
};

export default config;
