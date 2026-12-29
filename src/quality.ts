export const QUALITY: Record<string, string> = {
  auto: "Automatic",
  fast: "Fast",
  balanced: "Balanced",
  sharp: "Sharp",
  full: "Full screen resolution",
};
// Pixels drawn per frame at most; 0 is no limit.
export const PIXELS: Record<string, (mobile: boolean) => number> = {
  auto: (mobile) => (mobile ? 2.4e6 : 0),
  fast: () => 1.6e6,
  balanced: () => 2.4e6,
  sharp: () => 3.4e6,
  full: () => 0,
};
