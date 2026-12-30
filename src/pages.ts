/** Page numbers as people write them, `1-3, 5, 8-`, as indices from 0; null when they make no sense. */
export function parsePages(text: string, count: number): number[] | null {
  const words = text
    .trim()
    .toLowerCase()
    .replace(/\s*[-–]\s*/g, "-");
  const all = Array.from({ length: count }, (_, i) => i);
  if (!words || words === "all") return all;
  const out: number[] = [];
  for (const part of words.split(/[,;\s]+/).filter(Boolean)) {
    const m = part.match(/^(\d*)(-?)(\d*)$/);
    if (!m || !(m[1] || m[3])) return null;
    const from = m[1] ? Number(m[1]) : 1,
      to = m[2] ? (m[3] ? Number(m[3]) : count) : from;
    if (from < 1 || to < 1 || from > count || to > count) return null;
    const step = from <= to ? 1 : -1;
    for (let p = from; p !== to + step; p += step) out.push(p - 1);
  }
  return out.length ? out : null;
}
