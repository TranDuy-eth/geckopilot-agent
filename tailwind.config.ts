import type { Config } from "tailwindcss";

const config: Config = {
  content: [
    "./pages/**/*.{js,ts,jsx,tsx,mdx}",
    "./components/**/*.{js,ts,jsx,tsx,mdx}",
    "./app/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {
      colors: {
        obsidian: "#070B10",
        surface: "#0D131B",
        card: "#121A24",
        borderSubtle: "#1E293B",
        gecko: "#8DC63F",
        solana: "#14F195",
        violetAccent: "#9945FF",
      },
    },
  },
  plugins: [],
};
export default config;
