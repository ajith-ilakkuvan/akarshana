import type { Config } from "tailwindcss";

const config: Config = {
  content: ["./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        paper: { DEFAULT: "#F6F2EC", deep: "#EDE7DE", card: "#FBF9F5" },
        ink: { DEFAULT: "#1B1A18", soft: "#4A4741", mute: "#8A857C" },
        line: "#E2DBD0",
        accent: { DEFAULT: "#A4472A", deep: "#863820", soft: "#F2E3DA" },
      },
      fontFamily: {
        serif: ["var(--font-serif)", "Georgia", "serif"],
        sans: ["var(--font-sans)", "system-ui", "sans-serif"],
      },
      letterSpacing: { eyebrow: "0.18em" },
    },
  },
  plugins: [],
};
export default config;
