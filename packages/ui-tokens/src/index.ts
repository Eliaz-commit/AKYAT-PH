// Design tokens from the "Cordillera Canopy" design system in Stitch
// (project: Philippine Hiking App & Dashboard). Keep theme.css in sync.

export const colors = {
  primary: "#1B4332",
  primaryHover: "#2D6A4F",
  primaryActive: "#143326",
  primarySoft: "#C1ECD4",

  terracotta: "#C2410C",
  terracottaHover: "#B45309",

  amber: "#D97706",
  amberText: "#B45309",
  amberSoft: "#FEF3C7",
  amberBorder: "#FDE68A",

  surfaceBase: "#F8F9FA",
  surfaceElevated: "#FFFFFF",
  surfaceSunken: "#F3F4F6",
  surfaceWarm: "#FEF3C7",

  textStrong: "#0F172A",
  textBody: "#1F2937",
  textMuted: "#64748B",

  border: "#E2E8F0",
  borderStrong: "#CBD5E1",
  inputBorder: "#D1D5DB",

  success: "#2D6A4F",
  danger: "#DC2626",
} as const;

export const fonts = {
  headline: "Plus Jakarta Sans",
  body: "Inter",
} as const;

type TypeStyle = {
  fontFamily: (typeof fonts)[keyof typeof fonts];
  fontSize: number;
  lineHeight: number;
  fontWeight: "400" | "600" | "700" | "800";
  letterSpacing?: number;
};

// Sizes in px. letterSpacing in em.
export const typography = {
  display: {
    fontFamily: fonts.headline,
    fontSize: 48,
    lineHeight: 56,
    fontWeight: "800",
    letterSpacing: -0.03,
  },
  displayMobile: {
    fontFamily: fonts.headline,
    fontSize: 36,
    lineHeight: 42,
    fontWeight: "800",
    letterSpacing: -0.02,
  },
  headlineXl: {
    fontFamily: fonts.headline,
    fontSize: 36,
    lineHeight: 44,
    fontWeight: "700",
    letterSpacing: -0.025,
  },
  headlineLg: {
    fontFamily: fonts.headline,
    fontSize: 28,
    lineHeight: 36,
    fontWeight: "700",
    letterSpacing: -0.02,
  },
  headlineMd: {
    fontFamily: fonts.headline,
    fontSize: 22,
    lineHeight: 28,
    fontWeight: "600",
    letterSpacing: -0.015,
  },
  headlineSm: {
    fontFamily: fonts.headline,
    fontSize: 18,
    lineHeight: 24,
    fontWeight: "600",
    letterSpacing: -0.01,
  },
  bodyLg: { fontFamily: fonts.body, fontSize: 18, lineHeight: 28, fontWeight: "400" },
  bodyMd: { fontFamily: fonts.body, fontSize: 15, lineHeight: 22, fontWeight: "400" },
  bodySm: { fontFamily: fonts.body, fontSize: 13, lineHeight: 18, fontWeight: "400" },
  labelLg: {
    fontFamily: fonts.body,
    fontSize: 14,
    lineHeight: 18,
    fontWeight: "600",
    letterSpacing: 0.01,
  },
  labelMd: {
    fontFamily: fonts.body,
    fontSize: 12,
    lineHeight: 16,
    fontWeight: "600",
    letterSpacing: 0.02,
  },
  labelSm: {
    fontFamily: fonts.body,
    fontSize: 10,
    lineHeight: 14,
    fontWeight: "700",
    letterSpacing: 0.06,
  },
  metric: {
    fontFamily: fonts.headline,
    fontSize: 32,
    lineHeight: 36,
    fontWeight: "700",
    letterSpacing: -0.02,
  },
} as const satisfies Record<string, TypeStyle>;

// px
export const radii = { sm: 4, md: 8, lg: 12, card: 16, sheet: 24, full: 9999 } as const;
export const spacing = { xs: 4, sm: 8, md: 16, lg: 24, xl: 40 } as const;

// Trail difficulty uses the 1–9 scale. Bands match the design system's badge colors.
export type DifficultyBand = "minor" | "moderate" | "major";

export function difficultyBand(level: number): DifficultyBand {
  if (level <= 3) return "minor";
  if (level <= 6) return "moderate";
  return "major";
}

export const difficultyColors: Record<DifficultyBand, string> = {
  minor: colors.success,
  moderate: colors.amber,
  major: colors.terracotta,
};
