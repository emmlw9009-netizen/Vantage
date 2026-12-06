/**
 * Topographic contour generator for "The Climb" (docs/design/game-direction.md §7.6).
 *
 * Returns closed SVG path strings: 6 to 14 gently perturbed rings around 1 to 3 peaks, smoothed with
 * Catmull-Rom curves. Each ring's radius is a sum of low sines (the same idea as the brand's guilloché
 * generator), and every ring of a peak shares the same noise, so rings nest and never cross.
 *
 * Pure and deterministic: no imports, no Math.random, no Date. The same seed and size give the same
 * strings on the server and in every browser.
 */

export interface TopoOptions {
  /** Number of summits. Default: chosen from the seed (1 to 3). */
  peaks?: 1 | 2 | 3;
  /** Total number of rings across all peaks (clamped to 6–14). Default: chosen from the seed. */
  rings?: number;
}

/** FNV-1a 32-bit hash of the seed. */
function hash(seed: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < seed.length; i++) {
    h ^= seed.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

/** mulberry32: a small, fast, seedable PRNG returning [0, 1). */
function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const r1 = (n: number) => (Math.round(n * 10) / 10).toString();

/** Closed Catmull-Rom spline through the points, as cubic Béziers. */
function closedPath(pts: [number, number][]): string {
  const n = pts.length;
  let d = `M${r1(pts[0][0])} ${r1(pts[0][1])}`;
  for (let i = 0; i < n; i++) {
    const p0 = pts[(i - 1 + n) % n];
    const p1 = pts[i];
    const p2 = pts[(i + 1) % n];
    const p3 = pts[(i + 2) % n];
    const c1x = p1[0] + (p2[0] - p0[0]) / 6;
    const c1y = p1[1] + (p2[1] - p0[1]) / 6;
    const c2x = p2[0] - (p3[0] - p1[0]) / 6;
    const c2y = p2[1] - (p3[1] - p1[1]) / 6;
    d += `C${r1(c1x)} ${r1(c1y)} ${r1(c2x)} ${r1(c2y)} ${r1(p2[0])} ${r1(p2[1])}`;
  }
  return d + "Z";
}

interface Peak {
  x: number;
  y: number;
  /** Outermost ring radius. */
  reach: number;
  /** Ellipse stretch and rotation. */
  sx: number;
  sy: number;
  rot: number;
  /** Sum-of-sines radius noise: frequency, amplitude, phase. */
  waves: { f: number; a: number; p: number }[];
  /** Small drift of the noise phase per ring, so rings are not exact copies. */
  drift: number;
  rings: number;
}

/**
 * Contour rings for a `w` × `h` canvas.
 * @example topoPaths("risk", 390, 800) // → ["M…Z", "M…Z", …]
 */
export function topoPaths(seed: string, w: number, h: number, opts: TopoOptions = {}): string[] {
  const rand = rng(hash(`${seed}|${Math.round(w)}x${Math.round(h)}`));
  const peakCount = opts.peaks ?? ((1 + Math.floor(rand() * 3)) as 1 | 2 | 3);
  const total = Math.max(6, Math.min(14, Math.round(opts.rings ?? 6 + Math.floor(rand() * 9))));
  const tall = h >= w;
  const long = tall ? h : w;
  const short = tall ? w : h;
  const band = long / peakCount;

  // Peaks sit in their own bands along the long side, zig-zagging across the short side.
  const peaks: Peak[] = [];
  for (let i = 0; i < peakCount; i++) {
    const along = band * (i + 0.3 + rand() * 0.4);
    const side = i % 2 === 0 ? 0.2 + rand() * 0.25 : 0.55 + rand() * 0.25;
    const across = short * side;
    // Wide, short boxes (a unit banner) still get broad rings that run off the edges.
    const reach = Math.min(band * 0.62, Math.max(short * 0.78, band * 0.45)) * (0.85 + rand() * 0.25);
    peaks.push({
      x: tall ? across : along,
      y: tall ? along : across,
      reach,
      sx: 0.85 + rand() * 0.35,
      sy: 0.8 + rand() * 0.3,
      rot: rand() * Math.PI,
      waves: [
        { f: 2, a: 0.05 + rand() * 0.05, p: rand() * Math.PI * 2 },
        { f: 3, a: 0.03 + rand() * 0.04, p: rand() * Math.PI * 2 },
        { f: 5, a: 0.01 + rand() * 0.02, p: rand() * Math.PI * 2 },
      ],
      drift: (rand() - 0.5) * 0.18,
      rings: 0,
    });
  }
  // Share the rings out, at least 3 per peak, the rest to the biggest.
  let left = total;
  peaks.forEach((p) => { p.rings = Math.max(3, Math.floor(total / peakCount)); left -= p.rings; });
  peaks.sort((a, b) => b.reach - a.reach);
  for (let i = 0; left > 0; i = (i + 1) % peakCount, left--) peaks[i].rings++;
  for (let i = 0; left < 0 && i < peakCount; i++) if (peaks[i].rings > 3) { peaks[i].rings--; left++; }

  const STEPS = 48;
  const out: string[] = [];
  for (const pk of peaks) {
    const cos = Math.cos(pk.rot);
    const sin = Math.sin(pk.rot);
    for (let k = 1; k <= pk.rings; k++) {
      // Rings get a little closer together towards the summit, like a real slope.
      const base = pk.reach * Math.pow(k / pk.rings, 0.85);
      const pts: [number, number][] = [];
      for (let s = 0; s < STEPS; s++) {
        const t = (s / STEPS) * Math.PI * 2;
        let noise = 1;
        for (const wv of pk.waves) noise += wv.a * Math.sin(wv.f * t + wv.p + pk.drift * k);
        const ex = Math.cos(t) * base * noise * pk.sx;
        const ey = Math.sin(t) * base * noise * pk.sy;
        pts.push([pk.x + ex * cos - ey * sin, pk.y + ex * sin + ey * cos]);
      }
      out.push(closedPath(pts));
    }
  }
  return out;
}
