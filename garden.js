import * as THREE from './vendor/three.min.js';
import { LAWN, awake, bed, cellAt, dateOf, dayOf, level, moon, plan, random, season, seed, spot } from './plan.mjs';
import { CROWN, PLAIN, Shape, UP, V, around, across, blade, blossom, clamp, curve, foliage, fresh, lantern, lathe, mix, smooth, sprout, stone, tint, tube, tuft, upright } from './shapes.js';
import { GROUND, LEVEL, MOON, pigment, press, shared } from './print.js';
import { chime, lullaby, on as soundOn, toggle } from './sound.js';
import { TEXT } from './words.js';

const { PI, sin, cos, min, max, hypot } = Math;
const $ = id => document.getElementById(id);
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const ask = new URLSearchParams(location.search); // ?day=2027-05-01 다른 날의 정원, ?still 다 자란 모습부터
const garden = plan(GARDEN);
const today = Math.floor(dayOf(ask.get('day'))) || max(garden.now, Math.floor((Date.now() - new Date().getTimezoneOffset() * 6e4) / 864e5));
const weather = season(today), winter = weather === 'winter';
let lang = /^(ko|ja)$/.exec(ask.get('lang'))?.[0] ?? (navigator.language.startsWith('ja') ? 'ja' : 'ko');
document.documentElement.lang = lang;

const LOOK = {
  winter: { ground: ['#e9eeea', '#d9e3e4'], dry: ['#a39a7c', '#7f8878'], grass: ['#7ea574', '#a5c287'], tree: ['#f3cdd3', '#f8e6e2', '#e58ba0'] },
  spring: { ground: ['#8aab78', '#7ba273'], dry: ['#6f9968', '#8fb07b'], grass: ['#a8c882', '#c2d78f'], tree: ['#f4bccb', '#f9dbe0', '#e69bb2'] },
  summer: { ground: ['#629468', '#568965'], dry: ['#4c7f5e', '#6a9c6c'], grass: ['#8dbb70', '#a9cb7b'], tree: ['#4f8f66', '#6aa873', '#3c7a5f'] },
  autumn: { ground: ['#b59e64', '#a78e59'], dry: ['#97814f', '#c0a86c'], grass: ['#c9b56a', '#d8c67c'], tree: ['#d2582f', '#e08a3a', '#b53a2e'] },
}[weather];
const BARK = tint('#6b5a56'), ROCK = [tint('#8497a2'), tint('#4a6277')], STONE = tint('#9fa9ad');
const pick = (list, r) => tint(list[Math.floor(r() * list.length)]);

const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(30, 1, .5, 400);
const canvas = $('view');
let ink;
try { ink = press(canvas, weather, moon(today)); }
catch (e) { // 3D를 못 그리는 브라우저에는 날마다 그려 두는 그림을 대신 건다
  $('print').replaceChildren(Object.assign(new Image(), { src: 'garden.svg', alt: TEXT[lang].of(garden.user) }));
  $('under').textContent = TEXT[lang].flat;
  document.body.classList.add('ready');
  throw e;
}
const world = new THREE.Group();
scene.add(world);
const moonlight = new THREE.DirectionalLight(0xffffff, PI);
moonlight.castShadow = true;
moonlight.shadow.mapSize.set(2048, 2048);
Object.assign(moonlight.shadow.camera, { left: -12, right: 12, top: 12, bottom: -12, near: 1, far: 50 });
Object.assign(moonlight.shadow, { bias: -.0008, normalBias: .04, radius: 1.5 });
scene.add(moonlight, moonlight.target);

const cover = winter ? ['snowy'] : [];
const plain = pigment(), covered = pigment(...cover), petal = pigment('thin'), floor = pigment('floor'), grassy = pigment('floor', 'thin');

function add(shape, material, parent = world, cast = true) {
  const m = new THREE.Mesh(shape.isBufferGeometry ? shape : shape.build(), material);
  m.castShadow = cast; m.receiveShadow = true;
  parent.add(m);
  return m;
}
function many(geometry, material, n, parent = world, cast = true) {
  const m = new THREE.InstancedMesh(geometry, material, max(1, n));
  m.count = n; m.castShadow = cast; m.receiveShadow = true; m.frustumCulled = false;
  parent.add(m);
  return m;
}
const holder = new THREE.Object3D(), spin = new THREE.Quaternion();
function put(m, i, p, turn, wide, tall = wide, deep = wide, up = UP) {
  holder.position.copy(p);
  holder.quaternion.setFromUnitVectors(UP, up).multiply(spin.setFromAxisAngle(UP, turn));
  holder.scale.set(max(1e-4, wide), max(1e-4, tall), max(1e-4, deep));
  holder.updateMatrix();
  m.setMatrixAt(i, holder.matrix);
  m.instanceMatrix.needsUpdate = true;
}
const STROKE = { // 손으로 그은 글자. 칸은 가로 10, 세로 16
  0: 'M5 0C1.5 0 0 4 0 8s1.5 8 5 8 5-4 5-8-1.5-8-5-8', 1: 'M2 3.5 6 0v16', 2: 'M.5 4C.5 1.5 2.5 0 5 0s4.5 1.5 4.5 4c0 4-6.5 7-9 12H10', 3: 'M.5 2C3-1 9-1 9 3.5 9 6 7 7.5 4 7.5c4 0 6 1.5 6 4.5 0 5-7 5-10 2',
  4: 'M7 16V0L0 11h10', 5: 'M9 0H2L1 7c4-2 9-1 9 4 0 6-7 6-10 3', 6: 'M8 0C3 2 0 7 0 11c0 3 2 5 5 5s5-2 5-5-2-5-5-5-5 2-5 5', 7: 'M0 0h10C7 5 4 10 4 16', 8: 'M5 7C2 7 1 5.5 1 3.5S2.5 0 5 0s4 1.5 4 3.5S8 7 5 7s-5 2-5 4.5S2 16 5 16s5-2 5-4.5S8 7 5 7',
  9: 'M10 5c0 3-2 5-5 5S0 8 0 5s2-5 5-5 5 2 5 5c0 5-2 9-6 11', z: 'M0 1C4 0 7 0 10 1 7 6 3 11 0 15c4-1 7-1 10 0',
};
function drawn(wide, tall, paint) { // 다 찍은 그림 위에 얹는 작은 그림
  const c = Object.assign(document.createElement('canvas'), { width: wide, height: tall }), g = c.getContext('2d');
  Object.assign(g, { lineJoin: 'round', lineCap: 'round' });
  const word = (text, x, y, size, width, color) => [...text].forEach((k, i, all) => { // 가운데가 (x, y)
    g.save(); g.translate(x + (i - (all.length - 1) / 2) * size * .82 - size * .3125, y - size / 2); g.scale(size / 16, size / 16);
    g.lineWidth = width * 16 / size; g.strokeStyle = color; g.stroke(new Path2D(STROKE[k])); g.restore();
  });
  paint(g, word);
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(c), transparent: true, depthWrite: false }));
  s.layers.set(1);
  return s;
}

// 자라는 순서. 첫 활동부터 오늘까지를 몇 초로 줄여서 보여 준다
const LONG = clamp(5 + garden.lawn.filter(d => d.n).length * .3, 8, 15);
const DONE = LONG + 1.7; // 마지막 꽃까지 다 핀 때
const when = day => (day - garden.first) / max(1, garden.now - garden.first) * LONG;
const growing = []; // { at, set(0~1) }
const pop = t => t <= 0 ? 0 : t >= 1 ? 1 : 1 + 2.2 * (t - 1) ** 3 + 1.2 * (t - 1) ** 2; // 살짝 넘쳤다가 제자리

// 섬
const RIM = 9.75, chance = random(seed(garden.user + ' island'));
const rim = a => RIM + .17 * sin(5 * a + 1) + .12 * sin(9 * a + 2) + .07 * sin(17 * a);
const ground = (x, z) => .42 * (1 - (x * x + z * z) / (RIM * RIM)) + .05 * sin(x * .9 + 1) * cos(z * .8);
const pathX = z => .32 * sin(z * .8);
const onGround = (a, r, lift = 0) => { const x = r * sin(a), z = r * cos(a); return V(x, ground(x, z) + lift, z); };
{
  const s = new Shape(GROUND), [near, far] = LOOK.ground.map(c => tint(c));
  s.grid(44, 288, (u, v) => { // 가장자리는 둥글게 말려 내려간다
    const a = -u * 2 * PI, lip = clamp((v - .7) / .3) * PI / 2, r = rim(a) * (v < .7 ? .95 * (v / .7) ** .8 : .95 + .05 * sin(lip));
    const drop = winter ? .42 + .2 * sin(a * 23 + 2 * sin(a * 7)) + .1 * sin(a * 41) : .3 + .16 * Math.abs(sin(a * 60 + 3 * sin(a * 11)));
    return onGround(a, r, -drop * (1 - cos(lip)));
  }, (u, v) => near.clone().lerp(far, smooth(-.2, .6, sin(u * 40 + v * 9) * sin(v * 17 - u * 23))), true);
  add(s, floor, world, false);

  const rock = new Shape();
  const lump = (a, v) => .5 * sin(a * 4 + v * 5) + .34 * sin(a * 9 - v * 11) + .26 * sin(a * 17 + v * 19) + .2 * sin(a * 31 - v * 23);
  rock.grid(20, 84, (u, v) => {
    const a = -u * 2 * PI, l = lump(a, v), r = rim(a) * (1 - v) ** .6 * (.96 + l * .13 * smooth(0, .15, v));
    return V(r * sin(a), -.22 - 5.2 * v ** .9 - l * .5 * smooth(.1, .5, v), r * cos(a));
  }, (u, v) => ROCK[0].clone().lerp(ROCK[1], smooth(.05, .9, v)), true);
  add(rock, pigment('facet', ...cover), world, false);

  const hang = new Shape(); // 겨울엔 고드름, 다른 철엔 늘어진 덩굴
  for (let k = 0; k < (winter ? 90 : 80); k++) {
    const a = chance() * 2 * PI, from = onGround(a, rim(a) * .982, -.3), out = V(sin(a), 0, cos(a)), long = .3 + chance() ** 2.5 * (winter ? .9 : 1.5);
    if (winter) tube(hang, curve(from, V(0, -1, 0), out, long, () => 0, 3), v => .06 * (1 - v) ** .8 + .004, () => tint('#dfe9ec'), 6);
    else {
      const vine = curve(from, V(0, -1, 0), out, long, t => .9 * (1 - t) - .35 * sin(t * 5 + k), 7);
      tube(hang, vine, () => .018, () => tint('#4d7a5d'), 4);
      for (const c of vine.slice(1)) blade(hang, curve(c.p, c.t, around(c, chance() * 6), .19, t => .9 - .5 * t, 3), v => .06 * sin(PI * v ** .8), .3, () => tint(LOOK.grass[0]));
    }
  }
  add(hang, petal, world, false);
}

// 징검돌과 바위
const months = garden.lawn.map(c => ({ month: dateOf(c.day).slice(5), turn: spot(6, c.week, garden.weeks).turn })).filter(m => m.month.endsWith('-01')); // 달이 시작되는 자리
{
  const steps = new Shape(), rocks = new Shape();
  for (let k = 0; k < 10; k++) { const z = 9.05 - k * .8; stone(steps, pathX(z), ground(pathX(z), z), z, .36 + chance() * .08, .24, STONE, chance); }
  for (let k = 0; k < 20; k++) {
    let a; do a = .5 + chance() * (2 * PI - 1); while (k < 11 && months.some(m => cos(a - m.turn) > .985));
    const p = onGround(a, k < 11 ? 9.15 + chance() * .2 : 1.3 + chance() * 3.6), big = .2 + chance() * .26;
    stone(rocks, p.x, p.y, p.z, big, big * 1.3, ROCK[0], chance);
  }
  add(steps, plain); add(rocks, covered);
}

// 바깥 밭: 지난 1년 달력
const patch = (() => { // 활동한 날의 작은 풀밭
  const s = new Shape(GROUND); // 땅과 같은 묶음이라 이웃한 칸끼리 한 풀밭으로 이어진다
  s.part = 1;
  lathe(s, upright(0, 0, 0), (v, a) => [.5 * sin(v * PI / 2) ** .8 * (1 + .07 * sin(a * 3) + .05 * sin(a * 5 + 1)), cos(v * PI / 2)], 6, 22, () => tint('#fff'));
  return s.build();
})();
{
  const cells = garden.lawn, blooms = n => n ? [0, 1, 2, 4, 7][level(n)] : 0, busy = cells.filter(c => c.n), quiet = cells.filter(c => !c.n);
  const patches = many(patch, floor, busy.length, world, false), grass = many(tuft(6, .07), grassy, busy.length * 4, world, false);
  const flowers = many(blossom(PLAIN, { stem: 2.1, open: 1.1 }), petal, busy.reduce((s, c) => s + blooms(c.n), 0));
  let f = 0;
  busy.forEach((cell, i) => {
    const c = spot(cell.row, cell.week, garden.weeks), l = level(cell.n), r = random(cell.day), at = V(c.x, ground(c.x, c.z) - .04, c.z);
    const near = (along, away) => onGround(c.turn + along * c.wide / c.r, c.r + away);
    const mine = Array.from({ length: blooms(cell.n) }, () => ({ id: f++, p: near((r() - .5) * .7, (r() - .5) * .34), big: .115 + r() * .045, tall: .12 + r() * .07, turn: r() * 6 }));
    const blades = Array.from({ length: 4 }, (_, k) => ({ id: i * 4 + k, p: near((k - 1.5 + r() - .5) * .22, (r() - .5) * .34), tall: (.16 + .05 * l) * (.8 + r() * .5), turn: r() * 6 }));
    patches.setColorAt(i, tint(LOOK.grass[0], LOOK.grass[1], r() * .5));
    for (const b of blades) grass.setColorAt(b.id, tint(LOOK.grass[0], LOOK.grass[1], .6 + r() * .4));
    for (const b of mine) flowers.setColorAt(b.id, pick(['#f6f0e2', '#f6f0e2', '#eda3b5', '#efc45c'], r));
    growing.push({ at: when(cell.day), set: t => {
      put(patches, i, at, c.turn, c.wide * .98 * t, (.07 + .03 * l) * t, LAWN.pitch * .98 * t);
      for (const b of blades) put(grass, b.id, b.p, b.turn, .7 * t, b.tall * t);
      for (const b of mine) put(flowers, b.id, b.p, b.turn, b.big * t, b.tall * t);
    } });
  });
  // 쉰 날에는 마른 풀 한 줌
  const inner = winter ? 60 : 170, beds = garden.plants.map((_, i) => bed(i)), stalks = many(tuft(4, .05), grassy, quiet.length + inner, world, false);
  quiet.forEach((cell, i) => {
    const c = spot(cell.row, cell.week, garden.weeks), r = random(cell.day);
    stalks.setColorAt(i, tint(LOOK.dry[0], LOOK.dry[1], r()));
    put(stalks, i, onGround(c.turn + (r() - .5) * .25 * c.wide / c.r, c.r + (r() - .5) * .14, -.01), r() * 6, .55, .13 + r() * .1);
  });
  for (let k = 0; k < inner; k++) {
    let p;
    do p = onGround(chance() * 2 * PI, .8 + chance() * 4, -.01); while (p.z > 0 && Math.abs(p.x - pathX(p.z)) < .6 || beds.some(b => hypot(b.x - p.x, b.z - p.z) < .5));
    stalks.setColorAt(quiet.length + k, tint(LOOK.dry[0], LOOK.dry[1], chance()));
    put(stalks, quiet.length + k, p, chance() * 6, .7, .2 + chance() * .2);
  }
  for (const { month, turn } of months) { // 달마다 팻말 하나
    const sign = drawn(96, 160, (g, word) => {
      g.strokeStyle = '#1b2733'; g.lineWidth = 15; g.beginPath(); g.moveTo(48, 90); g.lineTo(49, 156); g.stroke();
      g.strokeStyle = '#8a6a4c'; g.lineWidth = 6; g.stroke();
      g.beginPath(); g.moveTo(12, 14); g.lineTo(83, 11); g.lineTo(85, 92); g.lineTo(13, 95); g.closePath();
      g.fillStyle = '#ece5d3'; g.fill(); g.strokeStyle = '#1b2733'; g.lineWidth = 6; g.stroke();
      word(String(+month.slice(0, 2)), 48.5, 53, 50, 8.5, '#1b2733');
    });
    sign.center.set(.5, .06);
    sign.position.copy(onGround(turn, LAWN.inner + LAWN.pitch * 7 + .1));
    sign.scale.set(.54, .9, 1);
    world.add(sign);
  }
}

// 가운데 나무: 활동 한 번에 꽃이나 잎 하나
const TALL = 1.3, tree = new THREE.Group();
world.add(tree);
{
  const s = new Shape(), r = random(seed(garden.user)), perches = [];
  const limb = (from, up, length, radius, depth) => {
    const bend = (r() - .5) * 1.05, line = curve(from, up, across(up, r() * 2 * PI), length, t => bend * t + .16 * sin(t * 6 + depth * 2), depth ? 6 : 3), end = radius * (depth ? .64 : .35);
    tube(s, line, v => mix(radius, end, v) + (depth === 4 ? .3 * (1 - v) ** 7 : 0), () => BARK, depth > 2 ? 12 : depth ? 7 : 5);
    if (depth < 2) for (const c of line.slice(depth ? 2 : 1)) perches.push({ p: c.p, out: around(c, r() * 6).addScaledVector(c.t, .4 + r() * .6).normalize() });
    if (!depth) return;
    const kids = depth === 4 ? 5 : 3, twist = r() * 2 * PI;
    for (let k = 0; k < kids; k++) {
      const c = line[line.length - 1 - (k % 2)], open = depth === 4 ? .82 + r() * .22 : .5 + r() * .35;
      const dir = c.t.clone().multiplyScalar(cos(open)).addScaledVector(around(c, twist + k / kids * 2 * PI + r() * .5), sin(open));
      dir.y += depth > 2 ? .12 : .05;
      limb(c.p, dir.normalize(), length * (depth === 4 ? .78 : .7) * (.88 + r() * .26), end * .88, depth - 1);
    }
  };
  limb(V(0, ground(0, 0) - .15, 0), UP, 2.05, .42, 4);
  add(s, covered, tree);

  for (let i = perches.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [perches[i], perches[j]] = [perches[j], perches[i]]; }
  const born = garden.lawn.flatMap(d => Array.from({ length: d.n }, (_, k) => when(d.day + k / d.n))), few = min(born.length, perches.length, 420); // 활동이 자리보다 많으면 고르게 솎는다
  const flower = weather === 'winter' || weather === 'spring', each = weather === 'winter' ? 1 : flower ? 3 : 7;
  const leaves = many(flower ? blossom(PLAIN, { round: winter ? .46 : .4 }) : foliage(CROWN), petal, few * each, tree);
  for (let i = 0; i < few; i++) {
    const { p, out } = perches[i];
    const mine = Array.from({ length: each }, (_, k) => {
      const up = out.clone().add(V(r() - .5, r() - .3, r() - .5).multiplyScalar(each > 1 ? 1.6 : .5)).normalize();
      return { id: i * each + k, up, p: p.clone().addScaledVector(up, .05 + (k ? .16 * r() : 0)), turn: r() * 6, big: (winter ? .27 : flower ? .2 : .34) * (.85 + r() * .4) };
    });
    for (const m of mine) leaves.setColorAt(m.id, pick(LOOK.tree, r));
    growing.push({ at: born[Math.floor(i * born.length / few)], set: t => { for (const m of mine) put(leaves, m.id, m.p, m.turn, m.big * t, m.big * t, m.big * t, m.up); } });
  }
  let sum = 0;
  for (const d of garden.lawn.filter(d => d.n)) { // 활동이 쌓인 만큼 큰다
    const was = sum / garden.total, now = (sum += d.n) / garden.total;
    growing.push({ at: when(d.day), set: t => { if (t > 0) tree.scale.setScalar(TALL * (.55 + .45 * mix(was, now, t) ** .6)); } });
  }
}

// 식물: 공개 프로젝트마다 하나, 일한 날마다 한 송이
const grand = mix(1.45, 1, clamp((garden.plants.length - 6) / 10));
const plants = garden.plants.map((p, i) => {
  const home = bed(i), group = new THREE.Group(), id = seed(p.name);
  p = { ...p, home, group, awake: awake(p.last, today), i };
  p.open = p.awake;
  group.position.set(home.x, ground(home.x, home.z), home.z); group.scale.setScalar(grand);
  world.add(group);
  p.meshes = p.stems.map((day, k) => {
    const own = fresh(), [shut, open] = [0, 1].map(o => sprout(p, id, random(id + k), k, o, own));
    shut.morphAttributes.position = [open.attributes.position];
    shut.morphAttributes.normal = [open.attributes.normal];
    const m = add(shut, petal, group);
    m.frustumCulled = false;
    growing.push({ at: when(day.day), set: t => m.scale.setScalar(max(1e-4, t)) });
    return m;
  });
  p.hit = new THREE.Mesh(new THREE.CylinderGeometry(.95, .8, 2.7, 10), new THREE.MeshBasicMaterial({ visible: false }));
  p.hit.position.y = 1.25; p.hit.userData.plant = p;
  group.add(p.hit);
  if (p.home && /^https?:/.test(garden.plants[i].home ?? '') && i < 8) { // 석등: 바로 열어 볼 수 있는 프로젝트. shortcut: 불빛 자리가 8개라 9번째 식물부터는 석등이 없다
    const s = new Shape(), r = hypot(home.x, home.z) + .35, foot = onGround(home.turn - 1.35 / r, r, -.05), flame = lantern(s, 0, 0, 0, home.turn, STONE), pool = shared.lamps.value[i];
    const lamp = add(s, covered);
    lamp.position.copy(foot);
    pool.set(foot.x, foot.y + flame.y, foot.z, 1);
    growing.push({ at: when(p.born) + .5, set: t => { lamp.scale.setScalar(max(1e-4, t)); pool.w = t; } });
  }
  p.zs = [0, 1, 2].map(() => { const z = drawn(96, 96, (g, word) => { word('z', 48, 48, 58, 25, '#1b2733'); word('z', 48, 48, 58, 11, '#f6efdc'); }); group.add(z); return z; }); // 자는 식물 위로 떠오른다
  return p;
});

// 눈, 꽃잎, 단풍. 여름과 별을 받은 식물 둘레에는 반딧불
function specks(list, colors, { size, speed = 0, flat = 1, blink = 0 }) {
  const r = random(5), g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(list.flat(), 3));
  g.setAttribute('tone', new THREE.Float32BufferAttribute(list.flatMap(() => tint(colors[0], colors[1], r()).toArray()), 3));
  const m = new THREE.Points(g, new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, uniforms: { time: shared.time, dot: dotSize, size: { value: size }, speed: { value: calm ? 0 : speed }, flat_: { value: flat }, blink: { value: blink } },
    vertexShader: `uniform float time, dot, speed, size, blink; attribute vec3 tone; varying vec3 vTone; varying float vTurn, vShow;
      void main() {
        float id = fract(position.x * 3.1 + position.z * 5.7), sway = speed == 0. ? .12 : .5; vec3 p = position;
        if (speed != 0.) p.y = mod(position.y + 7. - time * speed * (.7 + .6 * id), 20.) - 7.;
        p.x += sway * sin(time * .5 + id * 9.) + .2 * sin(time * 1.3 + id * 40.); p.z += sway * cos(time * .4 + id * 17.);
        vTone = tone; vTurn = time * (.5 + id) + id * 40.;
        vShow = mix(1., smoothstep(.1, .5, sin(time * (.6 + id) + id * 40.)), blink) * (speed == 0. ? 1. : smoothstep(-7., -5.5, p.y) * smoothstep(13., 11.5, p.y));
        vec4 eye = modelViewMatrix * vec4(p, 1.); gl_Position = projectionMatrix * eye;
        gl_PointSize = size * (.55 + .9 * id * id) * vShow * dot / max(-eye.z, 17.); // 코앞의 눈송이가 공처럼 커지지 않게
      }`,
    fragmentShader: `uniform float flat_; varying vec3 vTone; varying float vTurn, vShow;
      void main() {
        vec2 q = gl_PointCoord * 2. - 1.; q = mat2(cos(vTurn), -sin(vTurn), sin(vTurn), cos(vTurn)) * q; q.x *= flat_ * (1. + .5 * (flat_ - 1.) * sin(vTurn * 1.7));
        float d = length(q), a = smoothstep(.98, .98 - 3. * fwidth(d), d); if (vShow < .05 || a < .02) discard;
        gl_FragColor = vec4(vTone, a);
      }`,
  }));
  m.layers.set(1); m.frustumCulled = false;
  world.add(m);
}
const dotSize = { value: 1 };
{
  const r = random(9), air = (n, wide = 15) => Array.from({ length: n }, () => { const a = r() * 2 * PI, d = wide * Math.sqrt(r()); return [d * cos(a), r() * 20 - 7, d * sin(a)]; });
  if (winter) specks(air(760, 17), ['#fbfaf3', '#fbfaf3'], { size: .15, speed: .6 });
  if (weather === 'spring') specks(air(150), ['#f6cad5', '#fbe6e8'], { size: .26, speed: .45, flat: 1.7 });
  if (weather === 'autumn') specks(air(120), ['#d9632f', '#e5a046'], { size: .3, speed: .5, flat: 1.7 });
  if (weather === 'summer') specks(Array.from({ length: 60 }, () => onGround(r() * 6.28, 9 * Math.sqrt(r()), .4 + r() * 2.6).toArray()), ['#f4e58f', '#f4e58f'], { size: .13, blink: 1 });
  const flies = plants.flatMap(p => Array.from({ length: min(24, p.stars) }, (_, k) => p.group.position.clone().add(V(cos(k * 2.4) * (.6 + k * .05), 1 + (k * .37) % 2.4, sin(k * 2.4) * (.6 + k * .05))).toArray()));
  if (flies.length) specks(flies, ['#f4e58f', '#f4e58f'], { size: .15, blink: 1 });
}

// 보기
const START = -.12, HOME = { x: 0, y: .6, z: 0 };
const view = { turn: START, tilt: LEVEL, far: 30, ...HOME }, goal = { ...view };
let clock = calm || ask.has('still') ? 1e6 : 0, picked = null, mark = null, touched = -9;
function fit() {
  const { width, height } = $('print').getBoundingClientRect(), tan = Math.tan(camera.fov * PI / 360);
  if (!width || !height) return;
  camera.aspect = width / height;
  camera.updateProjectionMatrix();
  ink.resize(width, height, tan, START);
  dotSize.value = canvas.height / 2 / tan;
  const wide = clamp(32 * max(1, 1.45 / camera.aspect), 32, 66);
  if (!picked) goal.far = wide;
  if (!view.base) view.far = wide;
  view.base = wide;
}
// 섬만 돌고 하늘은 조금만 따라온다. 어느 쪽에서 봐도 달이 그림 안에 있고, 달빛은 늘 그 달에서 온다
function shoot() {
  const half = Math.tan(camera.fov * PI / 360) * camera.aspect, drift = .24 * half * sin(view.turn - START), off = view.turn + PI - Math.atan(MOON * half + drift);
  moonlight.position.set(sin(off) * 15, 15.5, cos(off) * 15);
  ink.print(scene, camera, START + drift, view.tilt);
}
new ResizeObserver(() => { fit(); shoot(); }).observe($('print')); // 크기를 바꾸면 화면이 비므로 바로 다시 찍는다
fit();

const ray = new THREE.Raycaster(), finger = new THREE.Vector2(), plane = new THREE.Plane(UP, -.12);
const outline = [[0, 0], [.5, 0], [.5, 2], [2.5, 3.4], [2.5, 5], [0, 6.2]].map(([x, y]) => new THREE.Vector2(x * TALL, y * TALL)); // 나무를 누를 수 있는 자리: 줄기와 꽃
const trunk = new THREE.Mesh(new THREE.LatheGeometry(outline), new THREE.MeshBasicMaterial({ visible: false, side: THREE.DoubleSide }));
world.add(trunk);
function under(e) { // 손가락 아래에 있는 것
  const box = canvas.getBoundingClientRect();
  ray.setFromCamera(finger.set((e.clientX - box.x) / box.width * 2 - 1, 1 - (e.clientY - box.y) / box.height * 2), camera);
  const hit = ray.intersectObjects([...plants.map(p => p.hit), trunk])[0], p = ray.ray.intersectPlane(plane, V());
  const cell = p && cellAt(p.x, p.z, garden.weeks), day = cell && garden.lawn.find(d => d.row === cell.row && d.week === cell.week);
  if (day && (!hit || hit.distance > p.distanceTo(camera.position) - .1)) return { day };
  return hit ? hit.object === trunk ? { tree: true } : { plant: hit.object.userData.plant } : day ? { day } : null;
}
const flag = add(patch, pigment('floor'), world, false); // 고른 날짜
flag.material.color.set('#e4708f'); flag.visible = false;
function markCell(day) {
  flag.visible = !!day;
  if (!day) return;
  const c = spot(day.row, day.week, garden.weeks);
  flag.position.set(c.x, ground(c.x, c.z) - .03, c.z); flag.rotation.y = c.turn; flag.scale.set(c.wide * 1.04, .09 + .032 * level(day.n), LAWN.pitch * 1.04);
}

const fingers = new Map();
let moved = 0, pinch = 0;
const near = far => clamp(far, 9, view.base * 1.3);
canvas.addEventListener('pointerdown', e => { canvas.setPointerCapture(e.pointerId); fingers.set(e.pointerId, [e.clientX, e.clientY]); if (fingers.size === 1) moved = 0; pinch = 0; });
canvas.addEventListener('pointermove', e => {
  const was = fingers.get(e.pointerId);
  if (!was) { if (e.pointerType === 'mouse') { const at = under(e); canvas.style.cursor = at ? 'pointer' : 'grab'; markCell(at?.day ?? mark); } return; }
  const dx = e.clientX - was[0], dy = e.clientY - was[1];
  fingers.set(e.pointerId, [e.clientX, e.clientY]);
  moved += Math.abs(dx) + Math.abs(dy); touched = shared.time.value;
  if (fingers.size === 2) {
    const [a, b] = [...fingers.values()], d = hypot(a[0] - b[0], a[1] - b[1]);
    if (pinch) goal.far = near(goal.far * pinch / d);
    pinch = d;
  } else { goal.turn -= dx * .0062; goal.tilt = clamp(goal.tilt + dy * .004, .1, 1.2); }
});
const lift = e => { const tap = fingers.size === 1 && moved < 8 && e.type === 'pointerup'; fingers.delete(e.pointerId); if (tap) choose(under(e)); };
canvas.addEventListener('pointerup', lift);
canvas.addEventListener('pointercancel', lift);
canvas.addEventListener('wheel', e => { e.preventDefault(); touched = shared.time.value; goal.far = near(goal.far * Math.exp(e.deltaY * .001)); }, { passive: false });
addEventListener('keydown', e => {
  const step = { ArrowLeft: [-.2, 0], ArrowRight: [.2, 0], ArrowUp: [0, .12], ArrowDown: [0, -.12] }[e.key];
  if (step && e.target.type !== 'date') { goal.turn += step[0]; goal.tilt = clamp(goal.tilt + step[1], .1, 1.2); touched = shared.time.value; }
  if (e.key === 'Escape') choose(null);
});

function choose(at) {
  picked = at?.plant ?? null; mark = at?.day ?? null;
  markCell(mark);
  touched = shared.time.value;
  if (picked) {
    const p = picked, turns = Math.round((p.home.turn - goal.turn) / (2 * PI)) * 2 * PI;
    Object.assign(goal, { turn: p.home.turn - turns, tilt: .24, far: 14.5, x: p.home.x * .92, y: 1.3 * grand, z: p.home.z * .92 });
    p.poke = shared.time.value;
    const r = random(seed(p.name)); for (let k = 0; k < 5; k++) chime(4 + Math.floor(r() * 7), .1, k * .15);
  } else {
    Object.assign(goal, HOME, { far: max(goal.far, view.base * .8) });
    if (at?.tree) [0, 2, 4, 7, 9].forEach((n, k) => chime(n + 2, .08, k * .1));
    if (at?.day) chime(5 + level(at.day.n) * 2, .1);
  }
  caption(at);
}

// 그림 아래의 글
const date = day => new Intl.DateTimeFormat(lang, { ...(dateOf(day).slice(0, 4) !== dateOf(today).slice(0, 4) && { year: 'numeric' }), month: 'long', day: 'numeric', timeZone: 'UTC' }).format(day * 864e5);
const mine = text => text?.split(' / ').find(t => (lang === 'ko' ? /[가-힣]/ : /[ぁ-んァ-ヶ]/).test(t)) ?? text; // 설명이 "한국어 / 日本語"면 지금 언어 쪽만
let shown = null;
function caption(at) {
  const t = TEXT[lang], write = (tag, text, more) => Object.assign(document.createElement(tag), { textContent: text }, more), line = (...parts) => write('p', parts.filter(Boolean).join(lang === 'ja' ? '' : ' '));
  shown = at;
  $('caption').ariaLive = 'polite';
  $('help').setAttribute('aria-expanded', !!at?.help);
  const lines = [];
  if (at?.plant) {
    const p = at.plant, { home, url, about } = garden.plants[p.i], head = write('div', '', { className: 'head' });
    head.append(write('h2', p.name));
    for (const [to, text] of [[home, t.open], [url, t.code]]) if (/^https?:\/\//.test(to ?? '')) head.append(write('a', text, { href: to, target: '_blank', rel: 'noopener' }));
    const why = t.why(p.lang, p.kind), mood = t.mood[p.awake > .75 ? 2 : p.awake > .15 ? 1 : 0](date(p.last));
    lines.push(head, line(about ? mine(about) : why), line(about && why, t.tended(date(p.born), p.worked, p.commits), mood));
  } else if (at?.help) {
    const rules = write('div', '', { className: 'rules' });
    rules.append(...t.rules.map(rule => write('p', rule)));
    lines.push(write('h2', t.help), rules);
  } else if (at?.tree) lines.push(write('h2', t.treeName[weather]), write('p', t.tree[weather](garden.total)));
  else if (at?.day) lines.push(write('h2', date(at.day.day)), write('p', at.day.n ? t.busy(at.day.n) : t.rest));
  else lines.push(write('h2', t.of(garden.user)), write('p', t.hint));
  $('caption').replaceChildren(...lines);
}
function say() {
  const t = TEXT[lang];
  document.documentElement.lang = lang;
  document.title = `${t.title} · ${garden.user}`;
  canvas.setAttribute('aria-label', t.of(garden.user)); $('slip').setAttribute('aria-label', t.title); $('slip').dataset.lang = lang;
  $('again').textContent = t.again; $('help').textContent = t.help; $('lang').textContent = t.other; $('sound').textContent = t.sound[+soundOn];
  const button = (textContent, at) => Object.assign(document.createElement('button'), { textContent, onclick: () => choose(at) });
  const days = Object.assign(document.createElement('input'), { type: 'date', min: dateOf(garden.lawn[0].day), max: dateOf(garden.lawn.at(-1).day), ariaLabel: t.pick,
    onchange: () => { const day = garden.lawn.find(d => dateOf(d.day) === days.value); choose(day ? { day } : null); } });
  $('list').replaceChildren(...plants.map(p => button(p.name, { plant: p })), button(t.treeName[weather], { tree: true }), days); // 키보드와 화면 낭독기로 고르는 목록
  caption(shown);
}
$('again').onclick = () => { choose(null); clock = 0; Object.assign(goal, { far: view.base, tilt: LEVEL }); };
$('help').onclick = () => { picked = null; mark = null; markCell(null); Object.assign(goal, HOME, { far: view.base }); caption(shown?.help ? null : { help: true }); };
$('lang').onclick = () => { lang = lang === 'ko' ? 'ja' : 'ko'; say(); };
$('sound').onclick = () => { $('sound').setAttribute('aria-pressed', toggle()); say(); };

const sing = lullaby(random(seed(garden.user + ' lullaby')));
let before = 0, lastDay = null, note = 0;
function grow(dt) {
  clock += dt;
  tree.scale.setScalar(.55 * TALL);
  for (const g of growing) g.set(clock > LONG + 1.6 ? 1 : pop((clock - g.at) / 1.1));
  const day = Math.floor(mix(garden.first, garden.now, clamp(clock / LONG)));
  if (day === lastDay) return;
  lastDay = day;
  if (!shown) { $('caption').ariaLive = 'off'; $('caption').firstChild.textContent = date(day); } // 넘어가는 날짜를 하나하나 읽어 주지는 않는다
  const n = garden.lawn.find(d => d.day === day)?.n;
  if (n) chime(3 + note++ % 9, .1);
}
function frame(ms) {
  if (clock >= DONE && shared.time.value - touched > 3 && ms - before < 30) return; // 가만히 있을 땐 반만 그려 기계를 쉬게 한다
  const dt = min(.05, (ms - before) / 1000 || 0), now = shared.time.value += dt;
  before = ms;
  if (clock < DONE) { grow(dt); if (clock >= DONE) { lastDay = null; note = 0; if (!shown) caption(null); } }
  else sing(now);

  if (!calm && !picked && now - touched > 5) goal.turn += .035 * dt;
  for (const k of ['turn', 'tilt', 'far', 'x', 'y', 'z']) view[k] += (goal[k] - view[k]) * (1 - Math.exp(-dt * (picked ? 3.2 : 5)));
  const flat = cos(view.tilt) * view.far;
  camera.position.set(view.x + sin(view.turn) * flat, view.y + sin(view.tilt) * view.far, view.z + cos(view.turn) * flat);
  camera.lookAt(view.x, view.y, view.z);

  for (const p of plants) {
    p.open += (max(p.awake, picked === p ? 1 : 0) - p.open) * (1 - Math.exp(-dt * 1.6));
    const poke = p.poke ? Math.exp(-(now - p.poke) * 2.4) * sin((now - p.poke) * 13) * .1 : 0;
    p.meshes.forEach((m, k) => {
      m.morphTargetInfluences[0] = clamp(p.open + (calm ? 0 : .025 * sin(now * .8 + k)));
      if (!calm) { m.rotation.x = .028 * sin(now * .9 + k * 1.3 + p.i) + poke; m.rotation.z = .028 * cos(now * .75 + k * .9 + p.i * 2) + poke; }
    });
    const doze = clock > LONG ? 1 - smooth(.12, .4, p.open) : 0;
    p.zs.forEach((z, k) => { const t = (now * .22 + k / 3) % 1; z.visible = doze > .02; z.material.opacity = doze * smooth(0, .15, t) * smooth(1, .8, t); z.position.set(.25 + .5 * t + .08 * sin(t * 9), 1.7 + t * 1.5, .2); z.scale.setScalar(.26 + .3 * t); });
  }
  shoot();
}
if (clock > 1e5) for (const g of growing) g.set(1);
if (ask.has('turn')) view.turn = goal.turn = +ask.get('turn') || 0;
say();
ink.loop(frame);
document.body.classList.add('ready');
