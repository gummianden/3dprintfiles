// The holder and its screw, worked out from the same numbers and formulas as the SolidCraft file.
// x goes in over the desk, y is up, z runs along the desk edge with the middle of the holder at 0. The desk edge is at x = 0 and the desk top at y = 0. Millimetres.
import { ShapeUtils, Vector2 } from 'three';

export const DEF = { desk_max: 32, desk_min: 17, width: 50, wall: 15, edge_round: 2, top_length: 55, top_thick: 12, top_end_round: 2, screw_reach: 42, jaw_thick: 15, jaw_end_round: 2, corner_top: 3, corner_under: 10, hook_length: 66, hook_thick: 18, seat_round: 0, lip_height: 10, cable_depth: 25, cable_lip: 4 };
const { max, min, sqrt, sin, cos, abs, hypot, atan2, PI } = Math;

export function derive(p) {
  const c = { ...p }; c.topL = max(p.top_length, p.screw_reach + 5); c.topT = p.top_thick * sqrt(max(1, c.topL / 55)); c.topR = max(p.edge_round, min(p.top_end_round, p.width / 2 - .1));
  c.jawL = p.screw_reach + 20; c.jawR = max(p.edge_round, min(p.jaw_end_round, p.width / 2 - .1));
  c.crown = max(p.width ** 2 / 24000, min(p.seat_round, p.width / 2 - 2)); c.crownR = (p.width ** 2 / 4 + c.crown ** 2) / (2 * c.crown);
  c.hookT = max(p.hook_thick, c.crown + 6); c.seatY = min(c.topT - 5, -3 + .75 * max(0, c.hookT - 18)); c.underY = c.seatY - c.hookT;
  c.jawT = max(p.jaw_thick * sqrt(max(1, p.screw_reach / 42)), 23 - c.underY - p.desk_max); c.bottomY = -(p.desk_max + c.jawT); c.gap = c.underY - c.bottomY - 8;
  c.gusset = min(c.gap - 1.5, min(30, p.hook_length - 16)); c.footR = min(4, c.topT - c.seatY - 3.25); c.hookR = min(12, c.hookT + p.lip_height - c.crown - 5); c.screwL = c.jawT + p.desk_max - p.desk_min; c.back = -(p.wall + p.hook_length); return c;
}

// one growing list of points and triangles; every triangle is turned to face the way its points do
class Mesh {
  constructor() { this.p = []; this.n = []; this.i = []; }
  v(x, y, z, a, b, c) { this.p.push(x, y, z); this.n.push(a, b, c); return this.p.length / 3 - 1; }
  t(a, b, c) {
    const p = this.p, n = this.n, A = a * 3, B = b * 3, C = c * 3, ux = p[B] - p[A], uy = p[B + 1] - p[A + 1], uz = p[B + 2] - p[A + 2], vx = p[C] - p[A], vy = p[C + 1] - p[A + 1], vz = p[C + 2] - p[A + 2];
    const s = (uy * vz - uz * vy) * (n[A] + n[B] + n[C]) + (uz * vx - ux * vz) * (n[A + 1] + n[B + 1] + n[C + 1]) + (ux * vy - uy * vx) * (n[A + 2] + n[B + 2] + n[C + 2]); s < 0 ? this.i.push(a, c, b) : this.i.push(a, b, c);
  }
  // rows of points, all equally long
  grid(rows) { for (let r = 1; r < rows.length; r++) for (let k = 1; k < rows[r].length; k++) { const a = rows[r - 1][k - 1], b = rows[r - 1][k], c = rows[r][k], d = rows[r][k - 1]; this.t(a, b, c); this.t(a, c, d); } }
  // a flat face: outline and holes in two directions, put in place by f
  flat(outline, holes, f) { const all = [outline, ...holes].flat().map(f), V = l => l.map(q => new Vector2(q[0], q[1])); for (const t of ShapeUtils.triangulateShape(V(outline), holes.map(V))) this.t(all[t[0]], all[t[1]], all[t[2]]); }
}

const BALL = 5; // steps over a rounded edge
// corners with a radius become arcs; every point keeps the direction the surface faces
function rounded(corners, steps = 8) {
  const out = [], n = corners.length;
  corners.forEach((c, i) => {
    const a = corners[(i + n - 1) % n], b = corners[(i + 1) % n], la = hypot(a.x - c.x, a.y - c.y), lb = hypot(b.x - c.x, b.y - c.y), u = [(a.x - c.x) / la, (a.y - c.y) / la], w = [(b.x - c.x) / lb, (b.y - c.y) / lb];
    const turn = u[1] * w[0] - u[0] * w[1] < 0 ? -1 : 1, half = Math.acos(max(-1, min(1, u[0] * w[0] + u[1] * w[1]))) / 2, d = c.r / Math.tan(half), h = c.r / sin(half), m = hypot(u[0] + w[0], u[1] + w[1]), o = [c.x + (u[0] + w[0]) / m * h, c.y + (u[1] + w[1]) / m * h];
    const s = atan2(c.y + u[1] * d - o[1], c.x + u[0] * d - o[0]); let e = atan2(c.y + w[1] * d - o[1], c.x + w[0] * d - o[0]) - s; e = atan2(sin(e), cos(e));
    for (let k = 0; k <= steps; k++) { const g = s + e * k / steps; out.push({ x: o[0] + cos(g) * c.r, y: o[1] + sin(g) * c.r, nx: cos(g) * turn, ny: sin(g) * turn, rev: c.rev, id: i }); }
  });
  return out;
}

const HOLE = 12.54, RIM = 9.3, PITCH = 4;
// the thread as a stack of bands: height in one turn, radius and the direction the band faces
const thread = (deep, top) => { const o = [], R = (a, b, ra, rb, k, nr, ny) => { for (let i = 0; i < k; i++) o.push([a + (b - a) * i / k, ra + (rb - ra) * i / k, a + (b - a) * (i + 1) / k, ra + (rb - ra) * (i + 1) / k, nr, ny]); }; R(0, .5, top, top, 1, 1, 0); R(.5, 1.75, top, deep, 3, .5, .866); R(1.75, 2.75, deep, deep, 1, 1, 0); R(2.75, 4, deep, top, 3, .5, -.866); return o; };
function helix(m, bands, x0, y0, y1, phase, limit, sign, seg) {
  const first = Math.floor((y0 - phase) / PITCH) - 2, last = Math.ceil((y1 - phase) / PITCH) + 1;
  for (let k = first; k <= last; k++) for (const [a, ra, b, rb, nr, ny] of bands) {
    if (phase + k * PITCH + b + PITCH < y0 || phase + k * PITCH + a > y1) continue; const A = [], B = [];
    for (let s = 0; s <= seg; s++) { const g = s / seg * 2 * PI, up = phase + k * PITCH + s / seg * PITCH, c = cos(g), d = sin(g); for (const [row, h, r] of [[A, a, ra], [B, b, rb]]) { const y = min(y1, max(y0, up + h)), q = limit(r, y), cut = abs(q - r) > .001, e = cut ? (y > (y0 + y1) / 2 ? .707 : -.707) : ny, f = cut ? .707 : nr; row.push(m.v(x0 + c * q, y, -d * q, c * f * sign, e, -d * f * sign)); } }
    m.grid([A, B]);
  }
}
const ring = (x, r, n = 48) => Array.from({ length: n }, (_, i) => [x + cos(i / n * 2 * PI) * r, sin(i / n * 2 * PI) * r]);

export function holder(params, seg = 48) {
  const c = derive(params), m = new Mesh(), r = c.edge_round, W = c.width / 2, zc = W - r, X = -(c.wall + 2), si = X - c.cable_depth, so = si - 5, sh = c.bottomY + 8, axis = c.seatY - c.crownR;
  const P = rounded([
    { x: c.topL - c.topR, y: c.topT, r: .0001 }, { x: -c.wall, y: c.topT, r: 3 }, { x: -c.wall, y: c.seatY, r: c.footR, rev: 1 }, { x: c.back + 8 + .9 * c.lip_height, y: c.seatY, r: 8, rev: 1 }, { x: c.back + 8, y: c.seatY + c.lip_height, r: 3, rev: 1 }, { x: c.back, y: c.seatY + c.lip_height, r: 4, rev: 1 },
    { x: c.back, y: c.underY, r: c.hookR }, { x: X, y: c.underY, r: c.gusset }, { x: X, y: sh, r: 1 }, { x: si, y: sh, r: 1 }, { x: si, y: sh + c.cable_lip, r: 2.4 }, { x: so, y: sh + c.cable_lip, r: 2.4 }, { x: so, y: c.bottomY, r: 4 }, { x: c.jawL - c.jawR, y: c.bottomY, r: .0001 },
    { x: c.jawL - c.jawR, y: -c.desk_max, r: .0001 }, { x: 0, y: -c.desk_max, r: c.corner_under }, { x: 0, y: 0, r: c.corner_top }, { x: c.topL - c.topR, y: 0, r: .0001 },
  ]).filter(q => !(q.id === 0 && q.ny < .999) && !(q.id === 13 && q.ny > -.999) && !(q.id === 14 && q.ny < .999) && !(q.id === 17 && q.ny > -.999));
  // the ball that rolls along the outline and rounds its edge: middle of the ball, and which way the surface faces where it touches
  const ball = P.map(q => { const x = q.x - q.nx * r; if (!q.rev) return { x, y: q.y - q.ny * r, n: [q.nx, q.ny, 0], z: zc, rho: 0 }; const R = q.y - axis, k = R - q.ny * r, y = sqrt(max(.01, k * k - zc * zc)); return { x, y: axis + y, n: [q.nx, q.ny * y / k, q.ny * zc / k], z: zc + r * q.ny * zc / k, rho: R }; });
  const runs = []; { let run = []; P.forEach((q, i) => { run.push(i); if (q.id === 13 || q.id === 17) { runs.push(run); run = []; } }); }
  for (const s of [-1, 1]) {
    for (const run of runs) m.grid(run.map(i => { const b = ball[i], a = Math.acos(max(-1, min(1, b.n[2]))), row = []; for (let k = 0; k <= BALL; k++) { const g = k / BALL * a, f = sin(g) / (sin(a) || 1), nx = b.n[0] * f, ny = b.n[1] * f, nz = cos(g); row.push(m.v(b.x + nx * r, b.y + ny * r, s * (zc + nz * r), nx, ny, s * nz)); } return row; }));
    m.flat(ball.map(b => [b.x, b.y]), [], q => m.v(q[0], q[1], s * W, 0, 0, s));
  }
  // the surface between the two rounded edges
  const N = 24; for (const run of runs) for (let j = 1; j < run.length; j++) {
    const a = P[run[j - 1]], b = P[run[j]]; if (a.id === b.id && (a.x - b.x) ** 2 + (a.y - b.y) ** 2 < 1e-6 || [0, 12, 14, 16].includes(a.id) && b.id === a.id + 1) continue; const n = a.rev || b.rev ? N : 1;
    m.grid([run[j - 1], run[j]].map(i => { const q = P[i], o = ball[i], row = []; for (let k = 0; k <= n; k++) { const z = (k / n * 2 - 1) * o.z; if (o.rho) { const y = sqrt(max(0, o.rho ** 2 - z * z)); row.push(m.v(q.x, axis + y, z, q.nx, q.ny * y / o.rho, q.ny * z / o.rho)); } else row.push(m.v(q.x, q.y, z, q.nx, q.ny, 0)); } return row; }));
  }
  // the two arms that hold the desk: flat faces, and an end that goes from square to half round
  const first = id => P.find(q => q.id === id).x, last = id => P.filter(q => q.id === id).at(-1).x, hole = [ring(c.screw_reach, HOLE)];
  for (const [L, R, lo, hi, xlo, xhi, h] of [[c.topL, c.topR, 0, c.topT, last(16), first(1), []], [c.jawL, c.jawR, c.bottomY, -c.desk_max, last(12), first(15), hole]]) {
    const steps = 14, side = []; for (const s of [-1, 1]) for (let k = 0; k <= steps; k++) side.push([s, (s < 0 ? 1 - k / steps : k / steps) * PI / 2]);
    for (const [y, x0, ny] of [[lo, xlo, -1], [hi, xhi, 1]]) m.flat([[x0, -zc], ...side.map(([s, g]) => [L - R + (R - r) * cos(g), s * (W - R + (R - r) * sin(g))]), [x0, zc]].filter((q, i, a) => !i || hypot(q[0] - a[i - 1][0], q[1] - a[i - 1][1]) > 1e-5), h, q => m.v(q[0], y, q[1], 0, ny, 0));
    const col = []; for (let k = 0; k <= BALL; k++) { const g = k / BALL * PI / 2; col.push([r * (1 - sin(g)), lo + r * (1 - cos(g)), sin(g), -cos(g)]); } for (let k = 0; k <= BALL; k++) { const g = k / BALL * PI / 2; col.push([r * (1 - cos(g)), hi - r * (1 - sin(g)), cos(g), sin(g)]); }
    m.grid(col.map(([d, y, nr, ny]) => side.map(([s, g]) => m.v(L - R + (R - d) * cos(g), y, s * (W - R + (R - d) * sin(g)), nr * cos(g), ny, nr * s * sin(g)))));
  }
  helix(m, thread(10.08, 12.25), c.screw_reach, c.bottomY, -c.desk_max, c.bottomY + 2.75, (q, y) => max(q, HOLE - min(y - c.bottomY, -c.desk_max - y)), -1, seg);
  return m;
}

// The thumbscrew stands with its knob on y = 0; one turn of the outline has 18 notches
const NOTCH = [[0, 14.4], [1.29, 14.44], [2.34, 14.53], [3.4, 14.69], [4.49, 14.96], [5.3, 15.32], [5.66, 15.66], [5.95, 16], [10, 16], [14.05, 16], [14.34, 15.66], [14.7, 15.32], [15.51, 14.96], [16.6, 14.69], [17.66, 14.53], [18.71, 14.44]];
export const KNOB = 14;
export function screw(params, seg = 48) {
  const c = derive(params), m = new Mesh(), O = []; for (let i = 0; i < 18; i++) for (const [a, r] of NOTCH) { const g = (i * 20 + a) * PI / 180; O.push([cos(g) * r, sin(g) * r]); }
  O.forEach((a, i) => { const b = O[(i + 1) % O.length], l = hypot(b[0] - a[0], b[1] - a[1]), nx = (b[1] - a[1]) / l, nz = -(b[0] - a[0]) / l; m.grid([[m.v(a[0], 0, a[1], nx, 0, nz), m.v(b[0], 0, b[1], nx, 0, nz)], [m.v(a[0], KNOB, a[1], nx, 0, nz), m.v(b[0], KNOB, b[1], nx, 0, nz)]]); });
  const top = KNOB + c.screwL; for (const [y, ny, L] of [[0, -1, O], [KNOB, 1, O], [top, 1, ring(0, RIM)]]) { const o = m.v(0, y, 0, 0, ny, 0), k = L.map(q => m.v(q[0], y, q[1], 0, ny, 0)); k.forEach((a, i) => m.t(o, a, k[(i + 1) % k.length])); }
  helix(m, thread(9.58, 11.75), 0, KNOB, top, KNOB + 2.49, (q, y) => min(q, RIM + top - y), 1, seg); return m;
}
// how far the screw is turned when its tip is at height y, so that its thread lies in the thread of the hole
export const turnOf = (c, y) => ((y - (KNOB + c.screwL) + KNOB + 2.74) - (c.bottomY + 3)) / PITCH * 2 * PI;
