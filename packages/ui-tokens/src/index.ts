/** Design tokens shared by web (CSS variables in apps/web/app/globals.css) and mobile (React Native styles). Keep both in step. */
export const colors = {
  bg: "#ffffff",
  ink: "#1a1a1a",
  muted: "#5e5e5e",
  line: "#ebebeb",
  orange: "#bf4f28",
  orangeInk: "#a8441f",
  orangeSoft: "#fdeee7",
  graySoft: "#f3f3f3",
} as const;

export const radius = { sm: 8, md: 12, lg: 18, xl: 24, pill: 999 } as const;
export const space = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24, xxl: 32 } as const;
export const type = { body: 16, small: 14, caption: 12, h3: 20, h2: 26, h1: 34 } as const;
