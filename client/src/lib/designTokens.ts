export const cssVar = {
  brandPrimary: 'var(--color-brand-primary)',
  brandPrimaryLight: 'var(--color-brand-primary-light)',
  brandPrimaryHover: 'var(--color-brand-primary-hover)',
  brandSecondary: 'var(--color-brand-secondary)',
  brandAccent: 'var(--color-brand-accent)',
  brandYellow: 'var(--color-brand-yellow)',
  neutralWhite: 'var(--color-neutral-white)',
  neutralBlack: 'var(--color-neutral-black)',
  neutralGrey100: 'var(--color-neutral-grey100)',
  neutralGrey300: 'var(--color-neutral-grey300)',
  neutralGrey500: 'var(--color-neutral-grey500)',
  neutralGrey700: 'var(--color-neutral-grey700)',
  semanticSuccess: 'var(--color-semantic-success)',
  semanticWarning: 'var(--color-semantic-warning)',
  semanticError: 'var(--color-semantic-error)',
  semanticInfo: 'var(--color-semantic-info)',
};

export const colors = {
  brand: {
    blue: "var(--color-brand-primary)",
    teal: "var(--color-brand-secondary)",
    red: "var(--color-brand-accent)",
    yellow: "var(--color-brand-yellow)",
  },
  
  neutral: {
    white: "var(--color-neutral-white)",
    black: "var(--color-neutral-black)",
    grey100: "var(--color-neutral-grey100)",
    grey300: "var(--color-neutral-grey300)",
    grey500: "var(--color-neutral-grey500)",
    grey700: "var(--color-neutral-grey700)",
  },
  
  semantic: {
    success: "var(--color-semantic-success)",
    warning: "var(--color-semantic-warning)",
    error: "var(--color-semantic-error)",
    info: "var(--color-semantic-info)",
  },
  
  mobile: {
    primary: "var(--color-brand-accent)",
    secondary: "var(--color-brand-primary)",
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
