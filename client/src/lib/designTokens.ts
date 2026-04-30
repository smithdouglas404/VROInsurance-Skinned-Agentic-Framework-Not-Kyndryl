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

// ─────────────────────────────────────────────────────────────────────────────
// Agent-First Design Tokens (task #87)
// Extends the existing tokens with the vocabulary the new dashboard primitives
// (`<DashboardShell>`, `<AgentCommentary>`, `<GenerativeWidget>`,
// `<ToolCallIntervention>`) consume. White-label safe — every value falls back
// to a CSS var or a neutral utility color, never a hardcoded brand color.
// ─────────────────────────────────────────────────────────────────────────────

export const agentColors = {
  primary: cssVar.brandPrimary,
  surface: 'rgba(99, 102, 241, 0.06)',
  surfaceStrong: 'rgba(99, 102, 241, 0.12)',
  border: 'rgba(99, 102, 241, 0.22)',
  accent: '#6366F1',
  accentMuted: '#A5B4FC',
  text: '#312E81',
  textMuted: '#4338CA',
};

export const commentaryColors = {
  bg: 'linear-gradient(135deg, rgba(99,102,241,0.05) 0%, rgba(168,85,247,0.05) 100%)',
  bgSolid: '#FAFAFF',
  border: 'rgba(99, 102, 241, 0.18)',
  borderHover: 'rgba(99, 102, 241, 0.35)',
  reasoning: '#6366F1',
  source: '#7C3AED',
  confidence: {
    high: '#10B981',
    medium: '#F59E0B',
    low: '#EF4444',
  },
};

export const widgetTokens = {
  radius: '12px',
  padding: '20px',
  paddingCompact: '14px',
  borderColor: cssVar.neutralGrey300,
  borderColorHover: 'rgba(99, 102, 241, 0.3)',
  shadow: '0 1px 2px rgba(15, 23, 42, 0.04), 0 1px 3px rgba(15, 23, 42, 0.06)',
  shadowHover: '0 4px 12px rgba(15, 23, 42, 0.06), 0 2px 4px rgba(15, 23, 42, 0.04)',
  background: cssVar.neutralWhite,
  headerHeight: '52px',
};

export const interventionTokens = {
  pending: { bg: '#FEF3C7', border: '#FCD34D', fg: '#92400E', accent: '#F59E0B' },
  approved: { bg: '#DCFCE7', border: '#86EFAC', fg: '#166534', accent: '#10B981' },
  executing: { bg: '#DBEAFE', border: '#93C5FD', fg: '#1E40AF', accent: '#3B82F6' },
  dismissed: { bg: '#F1F5F9', border: '#CBD5E1', fg: '#475569', accent: '#64748B' },
  failed: { bg: '#FEE2E2', border: '#FCA5A5', fg: '#991B1B', accent: '#EF4444' },
};

export const motionTokens = {
  // Lightdash/Linear-style restrained motion: short fade + 4-6px slide.
  fadeIn: { duration: 0.18, ease: [0.16, 1, 0.3, 1] as [number, number, number, number] },
  slideIn: { duration: 0.22, ease: [0.16, 1, 0.3, 1] as [number, number, number, number] },
  stream: { duration: 0.12, ease: 'easeOut' as const },
  reducedMotion: { duration: 0.01, ease: 'linear' as const },
};

export const agentFirstTokens = {
  agent: agentColors,
  commentary: commentaryColors,
  widget: widgetTokens,
  intervention: interventionTokens,
  motion: motionTokens,
};
