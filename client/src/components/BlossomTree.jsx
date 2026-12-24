import { useMemo } from 'react';

// Decorative cherry blossom tree for the sign-in page. Pure SVG + CSS animation (see "blossom" in styles.css).
// Colours come from the theme (--purple / --accent), so each white-labelled institute gets its own palette.

// Small seeded random so the tree looks the same on every visit
function seeded(seed) {
  let s = seed;
  return () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646;
}

// Branches: [path, stroke width]. Trunk first, thinner twigs last. viewBox is 600 x 520.
const BRANCHES = [
  ['M300 510 C 306 462, 286 420, 296 372 C 304 334, 300 300, 296 270', 30],
  ['M297 392 C 250 380, 205 362, 160 334', 14],
  ['M160 334 C 128 318, 100 296, 74 268', 8],
  ['M205 362 C 192 330, 186 300, 172 266', 7],
  ['M298 338 C 344 316, 392 300, 446 290', 15],
  ['M446 290 C 480 282, 508 266, 532 242', 8],
  ['M392 302 C 404 272, 410 246, 408 212', 7],
  ['M296 280 C 250 252, 214 222, 176 196', 13],
  ['M176 196 C 150 178, 128 160, 110 134', 7],
  ['M296 276 C 340 244, 378 214, 420 190', 12],
  ['M420 190 C 446 176, 466 156, 480 132', 6],
  ['M296 272 C 292 232, 296 190, 306 140', 12],
  ['M302 176 C 276 150, 260 122, 250 92', 6],
  ['M304 160 C 330 132, 350 110, 366 84', 6],
  ['M234 240 C 226 214, 228 190, 238 160', 5],
  ['M356 232 C 368 208, 372 186, 368 160', 5],
];

// Blossom clusters (x, y, spread), placed along the branch tips so the crown reads as one wide canopy
const CLUSTERS = [
  [74, 262, 44], [118, 300, 40], [172, 258, 42], [110, 132, 42], [176, 190, 48], [238, 152, 44],
  [250, 92, 42], [306, 134, 50], [366, 82, 42], [368, 154, 44], [420, 186, 50], [480, 128, 42],
  [408, 208, 42], [446, 286, 46], [532, 238, 44], [494, 196, 36], [300, 214, 46], [236, 222, 40],
  [360, 248, 38], [208, 320, 34], [392, 296, 34], [146, 216, 34], [452, 236, 34], [300, 72, 34],
];

export default function BlossomTree() {
  const { clouds, flowers, buds } = useMemo(() => {
    const rand = seeded(11);
    const clouds = [];
    const flowers = [];
    const buds = [];
    CLUSTERS.forEach(([cx, cy, r]) => {
      // soft blossom "clouds" give the canopy volume
      for (let i = 0; i < 5; i += 1) {
        clouds.push({ x: cx + (rand() - 0.5) * r * 1.1, y: cy + (rand() - 0.5) * r * 0.8, r: r * (0.42 + rand() * 0.38), tone: 1 + Math.floor(rand() * 3) });
      }
      const count = Math.round(r / 2.6);
      for (let i = 0; i < count; i += 1) {
        const a = rand() * Math.PI * 2;
        const d = Math.sqrt(rand()) * r;
        flowers.push({
          x: cx + Math.cos(a) * d, y: cy + Math.sin(a) * d * 0.8,
          s: 0.6 + rand() * 0.7, rot: rand() * 72, tone: 1 + Math.floor(rand() * 3),
          twinkle: rand() < 0.22, delay: rand() * 4,
        });
      }
      for (let i = 0; i < 2; i += 1) buds.push({ x: cx + (rand() - 0.5) * r * 1.8, y: cy + (rand() - 0.5) * r * 1.3, r: 1.8 + rand() * 1.8 });
    });
    // big soft shapes first, then flowers (so the crown has depth)
    clouds.sort((a, b) => b.r - a.r);
    return { clouds, flowers, buds };
  }, []);

  return (
    <svg className="blossom-tree" viewBox="0 0 600 520" role="img" aria-label="Cherry blossom tree">
      <defs>
        {/* one five-petal flower with notched petals, reused for every blossom */}
        <symbol id="blossom-flower" viewBox="-12 -12 24 24" overflow="visible">
          {[0, 72, 144, 216, 288].map((deg) => (
            <path key={deg} transform={`rotate(${deg})`} fill="currentColor"
              d="M0 -1 C -4.8 -3.5, -5.2 -9, -2.2 -11.4 L 0 -9.6 L 2.2 -11.4 C 5.2 -9, 4.8 -3.5, 0 -1 Z" />
          ))}
          <circle r="2.6" className="blossom-heart" />
        </symbol>
        <radialGradient id="blossom-ground" cx="50%" cy="50%" r="50%">
          <stop offset="0%" className="blossom-ground-in" />
          <stop offset="100%" className="blossom-ground-out" />
        </radialGradient>
      </defs>

      <ellipse cx="300" cy="508" rx="250" ry="20" fill="url(#blossom-ground)" />
      {[[210, 504], [250, 510], [360, 506], [400, 511], [330, 512], [180, 509]].map(([x, y], i) => (
        <ellipse key={i} cx={x} cy={y} rx="5" ry="2.6" className={`blossom-fallen t${(i % 3) + 1}`} transform={`rotate(${i * 37} ${x} ${y})`} />
      ))}

      <g className="blossom-sway">
        {BRANCHES.map(([d, w], i) => (
          <path key={i} d={d} className="blossom-branch" strokeWidth={w} />
        ))}
        <g className="blossom-crown">
          {clouds.map((c, i) => <circle key={`c${i}`} cx={c.x} cy={c.y} r={c.r} className={`blossom-cloud t${c.tone}`} />)}
          {flowers.map((f, i) => (
            <use
              key={`f${i}`} href="#blossom-flower" width="24" height="24"
              x={-12} y={-12}
              transform={`translate(${f.x.toFixed(1)} ${f.y.toFixed(1)}) rotate(${f.rot.toFixed(0)}) scale(${f.s.toFixed(2)})`}
              className={`blossom-flower t${f.tone}${f.twinkle ? ' twinkle' : ''}`}
              style={f.twinkle ? { animationDelay: `${f.delay.toFixed(1)}s` } : undefined}
            />
          ))}
          {buds.map((b, i) => <circle key={`b${i}`} cx={b.x} cy={b.y} r={b.r} className="blossom-bud" />)}
        </g>
      </g>
    </svg>
  );
}

// Petals drifting down across the page. Positions/timings are fixed per petal so it never "jumps".
export function FallingPetals({ count = 22 }) {
  const petals = useMemo(() => {
    const rand = seeded(42);
    return Array.from({ length: count }, () => ({
      left: rand() * 100,
      size: 8 + rand() * 9,
      duration: 9 + rand() * 9,
      delay: -rand() * 18,
      drift: (rand() - 0.3) * 220,
      spin: 180 + rand() * 540,
      sway: 2.5 + rand() * 2.5,
      tone: 1 + Math.floor(rand() * 3),
    }));
  }, [count]);

  return (
    <div className="petal-field" aria-hidden="true">
      {petals.map((p, i) => (
        <span key={i} className="petal-fall" style={{
          left: `${p.left}%`, animationDuration: `${p.duration}s`, animationDelay: `${p.delay}s`,
          '--drift': `${p.drift}px`, '--spin': `${p.spin}deg`,
        }}>
          <span className={`petal t${p.tone}`} style={{ width: p.size, height: p.size * 1.25, animationDuration: `${p.sway}s` }} />
        </span>
      ))}
    </div>
  );
}
