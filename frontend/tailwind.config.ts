import type { Config } from "tailwindcss";

const config: Config = {
  content: [
    "./src/pages/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/components/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/features/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/app/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    screens: {
      xs: "360px",
      sm: "640px",
      md: "768px",
      lg: "1024px",
      xl: "1280px",
    },
    extend: {
      fontFamily: {
        sans: [
          "Inter",
          "-apple-system",
          "BlinkMacSystemFont",
          "Segoe UI",
          "Roboto",
          "Noto Sans Bengali",
          "SolaimanLipi",
          "sans-serif",
        ],
        bengali: [
          "Noto Sans Bengali",
          "SolaimanLipi",
          "-apple-system",
          "sans-serif",
        ],
      },
      borderRadius: {
        app: "1.25rem", // 20px - Soft modern EdTech mobile cards
      },
      boxShadow: {
        soft: "0 4px 20px -2px rgba(0, 0, 0, 0.05)", // Diffused premium card elevation
      },
      colors: {
        brand: {
          primary: {
            DEFAULT: "#4F46E5", // Indigo 600 - Main primary
            dark: "#3730A3",    // Indigo 800 - Hover states / Hero backgrounds
            light: "#E0E7FF",   // Indigo 100 - Soft backgrounds
          },
          accent: {
            DEFAULT: "#10B981", // Emerald 500 - Vivid CTA accent
            hover: "#059669",   // Emerald 600 - CTA hover
          },
          highlight: {
            DEFAULT: "#F59E0B", // Amber 500 - Streaks, badges, and warnings
          },
          surface: {
            base: "#F8FAFC",    // Slate 50 - Main viewport background
            card: "#FFFFFF",    // White - Elevated cards & modules
          },
        },
        primary: {
          50: "#f0fdf4",
          100: "#dcfce7",
          500: "#16a34a",
          600: "#15803d",
          700: "#166534",
          800: "#14532d",
        },
        surface: {
          light: "#ffffff",
          muted: "#f8fafc",
          subtle: "#f1f5f9",
          border: "#e2e8f0",
        },
        exam: {
          answered: "#16a34a",
          review: "#9333ea",
          unattempted: "#94a3b8",
          active: "#2563eb",
        },
      },
      minHeight: {
        touch: "44px",
      },
      minWidth: {
        touch: "44px",
      },
    },
  },
  plugins: [],
};

export default config;
