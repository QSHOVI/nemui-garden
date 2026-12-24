// 깃허브 활동을 정원의 모양으로 바꾸는 규칙. 3D 정원, 프로필 그림, 검사가 같이 쓴다.
export const dayOf = date => Date.parse(date + 'T00:00:00Z') / 864e5; // '2026-12-25' → 날짜 번호
export const dateOf = day => new Date(day * 864e5).toISOString().slice(0, 10);

const FAMILY = {
  daisy: ['JavaScript', 'TypeScript', 'Vue', 'Svelte', 'Astro'],
  tulip: ['HTML', 'CSS', 'SCSS', 'Less', 'MDX'],
  bell: ['C#', 'C++', 'C', 'Java', 'Kotlin', 'Go', 'Rust', 'Swift', 'Dart', 'Zig'],
};
// 언어가 없는 저장소(글만 있는 곳)는 버섯, 나머지 언어는 백합
export const kind = lang => !lang ? 'mushroom' : Object.keys(FAMILY).find(k => FAMILY[k].includes(lang)) ?? 'lily';

// 마지막으로 만진 지 7일까지는 완전히 깨어 있고, 30일이 지나면 잠든다.
export const awake = (last, now) => Math.min(1, Math.max(0, (30 - (now - last)) / 23));
export const season = day => ['winter', 'spring', 'summer', 'autumn'][Math.floor((new Date(day * 864e5).getUTCMonth() + 1) % 12 / 3)];
export const moon = day => ((day - 10962.76) / 29.530588853) % 1; // 0 삭, .5 보름. 2000-01-06 삭 기준

// 이름에서 나온 난수: 같은 프로젝트는 날마다 같은 모양으로 자란다.
export const seed = text => [...text].reduce((h, c) => Math.imul(h ^ c.codePointAt(), 16777619) >>> 0, 2166136261);
export const random = s => () => {
  s = s + 0x6d2b79f5 | 0;
  let t = Math.imul(s ^ s >>> 15, 1 | s);
  t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
  return ((t ^ t >>> 14) >>> 0) / 2 ** 32;
};

// 잔디 고리: 1년 달력을 나무 둘레에 감는다. 안쪽 고리부터 일~토, 앞쪽 길에서 시작해 시계 방향으로 한 바퀴 돌면 오늘.
export const LAWN = { inner: 5.35, pitch: 0.53, gap: 0.27 };
const arc = 2 * Math.PI - 2 * LAWN.gap;
export const spot = (row, week, weeks) => {
  const turn = -(LAWN.gap + (week + .5) / weeks * arc), r = LAWN.inner + row * LAWN.pitch;
  return { x: r * Math.sin(turn), z: r * Math.cos(turn), turn, r, wide: r * arc / weeks };
};
export const cellAt = (x, z, weeks) => {
  const row = Math.round((Math.hypot(x, z) - LAWN.inner) / LAWN.pitch) + 0, turn = (2 * Math.PI - Math.atan2(x, z)) % (2 * Math.PI);
  const week = Math.floor((turn - LAWN.gap) / arc * weeks);
  return row < 0 || row > 6 || week < 0 || week >= weeks ? null : { row, week };
};
export const level = n => n ? Math.min(4, Math.ceil(Math.log2(1 + n) * .8)) : 0;
// 프로젝트 자리: 황금각으로 돌려 심되 앞쪽 길은 비운다. i번째 자리는 프로젝트가 늘어도 그대로다.
export const bed = i => {
  let turn = (.55 + i * 2.399963) % (2 * Math.PI);
  if (turn > Math.PI) turn -= 2 * Math.PI;
  turn = Math.sign(turn) * (.45 + Math.abs(turn) * (1 - .45 / Math.PI));
  const r = i % 2 ? 4.25 : 3.15;
  return { x: r * Math.sin(turn), z: r * Math.cos(turn), turn };
};

export function plan({ user, today, start, counts, repos }, maxPlants = 16, maxStems = 12) {
  const now = dayOf(today), from = dayOf(start), sunday = from - (from + 4) % 7;
  const lawn = counts.map((n, i) => ({ n, day: from + i, row: (from + i + 4) % 7, week: Math.floor((from + i - sunday) / 7) })).filter(d => d.day <= now);
  const plants = repos.map(r => {
    const days = Object.entries(r.days).map(([date, n]) => ({ day: dayOf(date), n })).filter(d => d.day <= now).sort((a, b) => a.day - b.day);
    return { ...r, kind: kind(r.lang), born: days[0]?.day, last: days.at(-1)?.day, commits: days.reduce((s, d) => s + d.n, 0), worked: days.length, stems: days.slice(-maxStems) };
  }).filter(p => p.worked)
    .sort((a, b) => b.last - a.last || b.commits - a.commits).slice(0, maxPlants)
    .sort((a, b) => a.born - b.born || a.name.localeCompare(b.name)); // 태어난 순서라 자리가 날마다 바뀌지 않는다
  const active = lawn.filter(d => d.n);
  return { user, now, lawn, plants, weeks: (lawn.at(-1)?.week ?? 0) + 1, total: active.reduce((s, d) => s + d.n, 0), first: active[0]?.day ?? now };
}
