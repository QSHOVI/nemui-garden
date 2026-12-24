// 정원에 놓이는 모든 물체는 (u, v) 격자 한 장을 구부려 만든다. 격자 한 장이 '조각', 물체 하나가 '묶음'이고
// 먹선은 묶음 사이에 굵게, 조각 사이에 가늘게 들어간다(print.js).
import * as THREE from './vendor/three.min.js';

THREE.ColorManagement.enabled = false; // 정해 둔 물감 색을 그대로 찍는다

const { PI, sin, cos, min, max } = Math;
export const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
export const UP = V(0, 1, 0);
export const mix = (a, b, t) => a + (b - a) * t;
export const clamp = (x, a = 0, b = 1) => min(b, max(a, x));
export const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
export const tint = (a, b, t = 0) => { const c = new THREE.Color(a); return b === undefined ? c : c.lerp(new THREE.Color(b), t); };
export const ring = (n, f) => { for (let k = 0; k < n; k++) f(k / n * 2 * PI, k); };

export const PLAIN = 255; // 먹선을 두르지 않는 묶음
export const CROWN = 252; // 잎끼리는 선이 없고 바깥 테두리에만 선이 있는 묶음
let last = 0;
export const fresh = (n = 1) => { if (last + n > 245) last = 0; last += n; return last - n + 1; };

export class Shape {
  p = []; c = []; ink = []; i = []; seams = []; part = 0; lamp = 0;
  constructor(group = fresh()) { this.group = group; }
  grid(rows, cols, at, paint, closed) {
    const start = this.p.length / 3, w = cols + 1;
    this.part = this.part % 90 + 1;
    for (let r = 0; r <= rows; r++) for (let k = 0; k <= cols; k++) {
      const q = at(k / cols, r / rows), color = paint(k / cols, r / rows), a = start + r * w + k;
      this.p.push(q.x, q.y, q.z);
      this.c.push(color.r, color.g, color.b, this.lamp);
      this.ink.push(this.group, this.part);
      if (r < rows && k < cols) this.i.push(a, a + 1, a + w, a + 1, a + w + 1, a + w);
    }
    if (closed) this.seams.push([start, rows, cols]);
  }
  build() {
    const g = new THREE.BufferGeometry(), a = V(), b = V();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 4));
    g.setAttribute('ink', new THREE.Float32BufferAttribute(this.ink, 2));
    g.setIndex(this.i);
    g.computeVertexNormals();
    const n = g.attributes.normal; // 한 바퀴 돌아 만나는 자리의 이음매를 없앤다
    for (const [s, rows, cols] of this.seams) for (let r = 0; r <= rows; r++) {
      const x = s + r * (cols + 1), y = x + cols;
      a.fromBufferAttribute(n, x).add(b.fromBufferAttribute(n, y)).normalize();
      n.setXYZ(x, a.x, a.y, a.z); n.setXYZ(y, a.x, a.y, a.z);
    }
    return g;
  }
}

// 한 평면 안에서 휘는 선. turn(t)는 up에서 out 쪽으로 기운 각도
export function curve(from, up, out, length, turn, steps) {
  const side = V().crossVectors(up, out), p = from.clone(), line = [];
  for (let i = 0; i <= steps; i++) {
    const a = turn(i / steps, i), t = up.clone().multiplyScalar(cos(a)).addScaledVector(out, sin(a)), n = out.clone().multiplyScalar(cos(a)).addScaledVector(up, -sin(a));
    line.push({ p: p.clone(), t, n, side });
    p.addScaledVector(t, length / steps);
  }
  return line;
}
export const around = (c, a) => c.n.clone().multiplyScalar(cos(a)).addScaledVector(c.side, sin(a));
export const across = (dir, a) => {
  const x = V().crossVectors(dir, Math.abs(dir.y) < .9 ? UP : V(1, 0, 0)).normalize(), y = V().crossVectors(dir, x);
  return x.multiplyScalar(cos(a)).addScaledVector(y, sin(a));
};
export const upright = (x, y, z, turn = 0) => curve(V(x, y, z), UP, V(sin(turn), 0, cos(turn)), 1, () => 0, 1)[0];

export const tube = (s, line, radius, paint, sides = 6) => s.grid(line.length - 1, sides, (u, v) => {
  const c = line[Math.round(v * (line.length - 1))];
  return c.p.clone().addScaledVector(around(c, u * 2 * PI), radius(v));
}, paint, true);
export const blade = (s, line, width, cup, paint, cols = 2) => s.grid(line.length - 1, cols, (u, v) => { // 꽃잎과 잎
  const c = line[Math.round(v * (line.length - 1))], k = u * 2 - 1, w = width(v);
  return c.p.clone().addScaledVector(c.side, k * w).addScaledVector(c.n, -cup * k * k * w);
}, paint);
export function lathe(s, c, profile, rows, sides, paint) { // 돌려 깎은 모양
  const way = profile(1, 0)[1] < profile(0, 0)[1] ? -1 : 1; // 위에서 아래로 깎아도 겉면이 밖을 보게 한다
  s.grid(rows, sides, (u, v) => {
    const a = way * u * 2 * PI, [r, y] = profile(v, a);
    return c.p.clone().addScaledVector(c.t, y).addScaledVector(around(c, a), r);
  }, paint, true);
}
export const prism = (s, c, sides, profile, paint) => ring(sides, a => s.grid(profile.length - 1, 1, (u, v) => { // 각진 모양. 면마다 다른 조각이다
  const [r, y] = profile[Math.round(v * (profile.length - 1))];
  return c.p.clone().addScaledVector(c.t, y).addScaledVector(around(c, a + u * 2 * PI / sides), r);
}, paint));

const IVORY = tint('#f3eee1'), GOLD = tint('#eab13c'), LEAF = [tint('#3f7a62'), tint('#8fbd86')], NO_LANGUAGE = ['#c9483f', '#d1953a', '#5b7da0'];
const SHAPE = { // 키, 고개 각도(잠듦 → 깸), 꽃 크기
  daisy: { tall: 1.85, face: [2.25, .92], big: 1 }, tulip: { tall: 1.7, face: [.95, .16], big: 1.02 },
  bell: { tall: 2.35, face: [2.5, 1.55], big: .95 }, lily: { tall: 2, face: [2.2, 1.05], big: .95 },
};
const leaf = (s, c, a, length, o, wide = .15) => blade(s, curve(c.p, c.t, around(c, a), length, t => mix(.75, 2.35 - .55 * o, t ** .8), 7), v => length * wide * sin(PI * v ** .72) ** .85, .5, (u, v) => LEAF[0].clone().lerp(LEAF[1], .7 * smooth(.1, .9, v)));

// 꽃머리. line = 줄기, o = 핀 정도(0 잠듦 ~ 1 깨어 있음). 두 상태의 점 개수가 같아야 부드럽게 피고 진다.
const HEAD = {
  daisy(s, line, o, r, own, size) {
    const c = line.at(-1);
    ring(15, (a, k) => blade(s, curve(c.p, c.t, around(c, a), size * (k % 2 ? .68 : .6) * (.94 + r() * .12), t => mix(mix(.62, -.34, t), mix(1.1, 1.6, t) + k % 2 * .13, o), 6), v => size * .13 * sin(PI * v ** .58) ** .5, .4, (u, v) => IVORY.clone().lerp(own, .75 * smooth(.5, .05, v)), 3));
    lathe(s, c, v => [size * .2 * sin(v * PI / 2), size * .12 * cos(v * PI / 2)], 5, 14, () => GOLD);
  },
  tulip(s, line, o, r, own, size) {
    const c = line.at(-1), pale = own.clone().lerp(IVORY, .45);
    ring(6, (a, k) => blade(s, curve(c.p, c.t, around(c, a), size * (k % 2 ? .86 : .94), t => mix(1.35, -.3, smooth(0, .42, t)) + o * (.16 + .5 * smooth(.5, 1, t)), 9), v => size * .285 * sin(PI * v ** .82) ** .6, .8, (u, v) => own.clone().lerp(pale, smooth(.45, 1, v)), 6));
  },
  bell(s, line, o, r, own, size, n) {
    const many = 4 + min(4, n), pale = own.clone().lerp(IVORY, .5);
    for (let k = 0; k < many; k++) {
      const c = line[Math.round(mix(line.length * .42, line.length - 1, k / (many - 1)))], big = size * mix(1.15, .65, k / (many - 1));
      const arm = curve(c.p, c.t, around(c, (k % 2 ? 1 : -1) * 1.25), big * .3, t => mix(.7, 2.5, t), 4), tip = arm.at(-1).p;
      tube(s, arm, () => .02, () => LEAF[0], 4);
      const down = curve(tip, V(0, -1, 0).addScaledVector(arm.at(-1).n, .22 * o).normalize(), V(sin(k), 0, cos(k)).cross(UP).normalize(), 1, () => 0, 1)[0];
      down.side = V().crossVectors(down.t, down.n).normalize(); down.n = V().crossVectors(down.side, down.t);
      lathe(s, down, (v, a) => { const flare = smooth(.62, 1, v); return [big * (.05 + (.15 + .05 * o) * sin(min(1, v * 1.7) * PI / 2) + (.02 + .12 * o) * flare * (1 + .28 * cos(5 * a))), big * (.52 * v + .05 * flare * cos(5 * a))]; }, 9, 20, (u, v) => own.clone().lerp(pale, smooth(.55, 1, v)));
      tube(s, curve(tip, down.t, down.n, big * .5, () => 0, 2), () => big * .03, () => GOLD, 4);
    }
  },
  lily(s, line, o, r, own, size) {
    const c = line.at(-1);
    ring(6, (a, k) => blade(s, curve(c.p, c.t, around(c, a), size * 1.05, t => mix(mix(.34, -.14, t), mix(.3, 2.15, t ** 1.5), o), 10), v => size * (k % 2 ? .15 : .19) * sin(PI * v ** .85) ** .75, .5, (u, v) => IVORY.clone().lerp(own, 1 - .75 * smooth(.3, 1, v)), 4));
    ring(6, a => tube(s, curve(c.p, c.t, around(c, a), size * .72, t => .12 + .4 * t * o, 4), v => size * (.014 + .03 * smooth(.85, 1, v)), () => GOLD, 4));
  },
};

function mushroom(s, from, out, k, o, r, own, size) {
  const tall = (k ? .5 + r() * .5 : 1.25) * size, big = (k ? .32 + r() * .12 : .54) * size;
  const line = curve(from, UP, out, tall, t => mix(.55, .2, o) * t * (k ? 1.3 : .5), 6), c = line.at(-1), wide = big * mix(.62, 1, o), high = big * mix(1.05, .7, o);
  tube(s, line, v => big * mix(.27, .16, v ** .6), () => IVORY, 10);
  const top = a => [wide * sin(a) ** .92, high * (cos(a) ** .9 - .28)];
  lathe(s, c, v => top(v * PI / 2), 9, 28, () => own);
  lathe(s, c, v => [wide * mix(1, .16, v), high * (-.28 + .3 * sin(v * PI / 2))], 4, 28, () => tint('#d9cfba')); // 갓 아래쪽
  ring(7, (a, j) => { // 갓의 흰 점
    const d = around(c, a + k), at = j % 2 ? .52 : .98, b = big * (.075 + r() * .05), [x, y] = top(at);
    const q = curve(c.p.clone().addScaledVector(d, x).addScaledVector(c.t, y), c.t.clone().multiplyScalar(cos(at)).addScaledVector(d, sin(at)), c.side.clone().cross(c.t).normalize(), 1, () => 0, 1)[0];
    q.n = across(q.t, 0); q.side = across(q.t, PI / 2);
    lathe(s, q, v => [b * sin(v * PI / 2), b * .45 * cos(v * PI / 2)], 3, 9, () => IVORY);
  });
}

export function ownColor(p, seed) {
  if (!p.color) return tint(NO_LANGUAGE[seed % 3]);
  const c = tint(p.color), h = c.getHSL({}); // 깃허브의 언어 색을 물감답게 가라앉힌다
  return c.setHSL(h.h, clamp(h.s * .8, .3, .6), clamp(h.l, .48, .62));
}

// k번째로 일한 날의 꽃 한 송이(버섯은 한 개)
export function sprout(p, seed, r, k, o, group) {
  const s = new Shape(group), n = p.stems[k].n, size = 1 + min(.5, .15 * Math.log2(n)), own = ownColor(p, seed);
  const turn = p.home.turn + (k % 2 ? 1 : -1) * Math.ceil(k / 2) * .66 + (r() - .5) * .3, out = V(sin(turn), 0, cos(turn));
  if (p.kind === 'mushroom') { mushroom(s, out.clone().multiplyScalar(k ? .3 + .13 * k * (.7 + r() * .6) : 0).add(V(0, -.05, 0)), out, k, o, r, own, size); return s.build(); }
  const { tall, face, big } = SHAPE[p.kind], lean = k ? .14 + .06 * Math.ceil(k / 2) + r() * .1 : .05;
  const line = curve(out.clone().multiplyScalar(k ? .12 + .02 * k : 0).add(V(0, -.05, 0)), UP, out, tall * (1 - .035 * k + r() * .14), t => lean + mix(face[0], face[1], o) * smooth(p.kind === 'bell' ? .25 : .5, 1, t), 16);
  tube(s, line, v => mix(.052, .034, v), () => LEAF[0], 7);
  for (let j = 0; j < min(n, 5); j++) leaf(s, line[2 + j * 2], 1.2 + j * 2.5 + r() * .5, .5 - j * .05 + r() * .12, o);
  if (!k) ring(p.kind === 'tulip' ? 4 : 5, a => leaf(s, line[0], a + r() * .5, (p.kind === 'tulip' ? 1.15 : .75) * (.85 + r() * .3), o));
  HEAD[p.kind](s, line, o, r, own, size * big, n);
  return s.build();
}

// 나무의 매화·벚꽃과 풀밭의 들꽃. 흰색으로 만들고 심을 때 물을 들인다
export function blossom(group, { petals = 5, round = .42, open = 1.2, stem = 0, heart = '#d9952f' } = {}) {
  const s = new Shape(group), c = upright(0, stem, 0);
  if (stem) tube(s, curve(V(), UP, V(0, 0, 1), stem, () => 0, 1), () => .05, () => LEAF[0], 4);
  ring(petals, a => blade(s, curve(c.p, UP, around(c, a), 1, t => open + .35 * t, 4), v => round * sin(PI * v ** .6) ** .6, .3, () => tint('#fff'), 4));
  lathe(s, c, v => [.2 * sin(v * PI / 2), .12 * cos(v * PI / 2) + .03], 3, 8, () => tint(heart));
  return s.build();
}
export function foliage(group, wide = .3) {
  const s = new Shape(group);
  blade(s, curve(V(), UP, V(0, 0, 1), 1, t => .4 + 1.1 * t, 4), v => wide * sin(PI * v ** .7) ** .7, .3, () => tint('#fff'));
  return s.build();
}
export function tuft(blades, width) { // 땅과 같은 빛을 받아야 풀이 까맣게 뜨지 않는다
  const s = new Shape(PLAIN);
  ring(blades, (a, k) => blade(s, curve(V(sin(a) * .05, 0, cos(a) * .05), UP, V(sin(a + .5), 0, cos(a + .5)), .72 + .28 * (k % 3) / 2, t => .1 + .7 * t * t, 4), v => width * (1 - v ** 1.6) + .004, 0, () => tint('#fff'), 1));
  const g = s.build(), n = g.attributes.normal;
  for (let i = 0; i < n.count; i++) n.setXYZ(i, 0, 1, 0);
  return g;
}
export function stone(s, x, y, z, wide, tall, color, r) {
  const k = r() * 9, c = upright(x, y - tall * .35, z, r() * 6);
  s.group = fresh();
  lathe(s, c, (v, a) => [wide * sin(v * PI / 2) ** .7 * (1 + .13 * sin(a * 2 + k) + .08 * sin(a * 3 + k * 2)), tall * cos(v * PI / 2) ** .6 * (1 + .14 * sin(v * PI / 2) * sin(a + k))], 7, 16, () => color);
}
export function lantern(s, x, y, z, turn, color) { // 석등
  const c = upright(x, y, z, turn), is = () => color, box = 1.12;
  prism(s, c, 6, [[0, .14], [.3, .14], [.36, 0]].reverse(), is);
  lathe(s, c, v => [.13 + .03 * (2 * v - 1) ** 2, .12 + .74 * v], 5, 12, is);
  prism(s, c, 6, [[.13, .84], [.34, .98], [.34, 1.08], [0, 1.08]], is);
  s.lamp = 1; prism(s, c, 6, [[.2, box - .04], [.2, box + .34]], () => tint('#ffd571')); s.lamp = 0;
  ring(6, a => { const d = around(c, a).multiplyScalar(.215); tube(s, curve(c.p.clone().add(d).addScaledVector(UP, box - .04), UP, d.clone().normalize(), .38, () => 0, 1), () => .035, is, 4); });
  prism(s, c, 6, [[0, box + .32], [.44, box + .3], [.5, box + .38], [.3, box + .5], [.1, box + .66]], is);
  lathe(s, c, v => [.1 * sin(v * PI) ** .7, box + .64 + .2 * v], 5, 9, is);
  return V(x, y + box + .15, z);
}
