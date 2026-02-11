export const colors = {
  brand: {
    blue: "#183A56",
    teal: "#2E7D32",
    red: "#C8102E",
    yellow: "#F5A623",
  },
  
  neutral: {
    white: "#FFFFFF",
    black: "#000000",
    grey100: "#F5F5F5",
    grey300: "#E0E0E0",
    grey500: "#757575",
    grey700: "#424242",
  },
  
  semantic: {
    success: "#2E7D32",
    warning: "#FFC107",
    error: "#C8102E",
    info: "#183A56",
  },
  
  mobile: {
    primary: "#C8102E",
    secondary: "#183A56",
    background: "#F6F6F6",
  }
};

export const typography = {
  fontFamily: "Helvetica Neue, Arial, system-ui, sans-serif",
  h1: { size: "48px", weight: "700", lineHeight: "1.2" },
  h2: { size: "32px", weight: "700", lineHeight: "1.3" },
  h3: { size: "24px", weight: "700", lineHeight: "1.4" },
  body: { size: "16px", weight: "400", lineHeight: "1.5" },
  caption: { size: "12px", weight: "400", lineHeight: "1.4" },
};

export const spacing = {
  xs: "4px",
  s: "8px",
  m: "16px",
  l: "24px",
  xl: "32px",
  xxl: "48px",
  xxxl: "64px",
};

export const motion = {
  fast: { duration: "150ms", easing: "ease-in-out" },
  medium: { duration: "300ms", easing: "ease-in-out" },
  slow: { duration: "500ms", easing: "ease-in-out" },
};

export const components = {
  button: {
    borderRadius: "4px",
    minHeight: "48px",
  },
  card: {
    padding: "24px",
    shadow: "0 4px 8px rgba(0,0,0,0.1)",
  },
  navbar: {
    height: "64px",
  },
};

export const divisionColors = {
  institutionalRetirement: colors.brand.blue,
  assetManagement: colors.brand.teal,
  retail: colors.brand.blue,
  corporate: colors.neutral.grey700,
};
