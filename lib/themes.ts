export const THEMES = {
  CORE: {
    name: "CORE",
    background: "#000000",
    stars: "#f5f5f5",
    starsSecondary: "#e0e0e0",
  },
  SKYLIGHT: {
    name: "SKYLIGHT",
    background: "#2d2d2d",
    stars: "#87ceeb",
    starsSecondary: "#b0e0e6",
  },
  DOTMATRIX: {
    name: "DOTMATRIX",
    background: "#7d8664",
    stars: "#1a1a1a",
    starsSecondary: "#3a3a3a",
  },
  TERMINAL: {
    name: "TERMINAL",
    background: "#2e2e2e",
    stars: "#99ff99",
    starsSecondary: "#66ff66",
  },
  SILT: {
    name: "SILT",
    background: "#3c3a37",
    stars: "#c2b9a4",
    starsSecondary: "#857f75",
  },
  REDLINE: {
    name: "REDLINE",
    background: "#0f0f0f",
    stars: "#ff4d4d",
    starsSecondary: "#990000",
  },
}

export type ThemeKey = keyof typeof THEMES
export type Theme = (typeof THEMES)[ThemeKey]

export function hexToRgb(hex: string): string {
  const result = /^#?([a-f\d]{2})([a-f\d]{2})([a-f\d]{2})$/i.exec(hex)
  if (result) {
    return `${parseInt(result[1], 16)}, ${parseInt(result[2], 16)}, ${parseInt(result[3], 16)}`
  }
  return "255, 255, 255"
}
