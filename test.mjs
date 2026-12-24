import assert from 'node:assert/strict';
import { draw } from './draw.mjs';
import { awake, bed, cellAt, dateOf, dayOf, kind, level, moon, plan, random, season, seed, spot } from './plan.mjs';

assert.equal(dateOf(dayOf('2026-12-25')), '2026-12-25');
assert.deepEqual([null, 'JavaScript', 'HTML', 'C#', 'Python'].map(kind), ['mushroom', 'daisy', 'tulip', 'bell', 'lily']);
assert.deepEqual([0, 7, 30, 400].map(d => awake(1000 - d, 1000)), [1, 1, 0, 0]);
assert.deepEqual(['2026-12-25', '2026-02-28', '2026-03-01', '2026-06-01', '2026-11-30'].map(d => season(dayOf(d))), ['winter', 'winter', 'spring', 'summer', 'autumn']);
// 실제 보름(2026-12-24 01:28 UTC)과 삭(2026-12-09 00:52 UTC)에서 하루 넘게 벗어나지 않는다
assert.ok(Math.abs(moon(dayOf('2026-12-24')) - .5) < .04);
assert.ok(Math.min(moon(dayOf('2026-12-09')), 1 - moon(dayOf('2026-12-09'))) < .04);
assert.deepEqual([0, 1, 3, 7, 40, 900].map(level), [0, 1, 2, 3, 4, 4]);

// 잔디 칸을 누르면 그 날짜가 나와야 한다
for (let week = 0; week < 53; week++) for (let row = 0; row < 7; row++) { const s = spot(row, week, 53); assert.deepEqual(cellAt(s.x, s.z, 53), { row, week }); }
assert.equal(cellAt(0, 7, 53), null, '앞쪽 길은 잔디가 아니다');

// 프로젝트 40개를 심어도 겹치거나 길을 막지 않는다
const beds = Array.from({ length: 16 }, (_, i) => bed(i));
for (const [i, a] of beds.entries()) { assert.ok(Math.abs(a.turn) >= .44); for (const b of beds.slice(i + 1)) assert.ok(Math.hypot(a.x - b.x, a.z - b.z) > .7, `자리 ${i}이 겹친다`); }

const repo = (name, days, lang = null) => ({ name, lang, days });
const data = { user: 'u', start: '2026-12-20', today: '2026-12-25', counts: [0, 1, 0, 2, 0, 3, 9], repos: [
  repo('늦게 태어남', { '2026-12-24': 2 }), repo('빈 저장소', {}), repo('먼저 태어남', { '2026-12-25': 1, '2026-12-21': 4 }) ] };
const g = plan(data);
assert.deepEqual(g.plants.map(p => p.name), ['먼저 태어남', '늦게 태어남'], '커밋이 없는 저장소는 심지 않는다');
assert.equal(g.lawn.length, 6, '오늘 뒤의 날은 그리지 않는다');
assert.equal(g.total, 6);
assert.deepEqual(g.lawn.map(d => d.row), [0, 1, 2, 3, 4, 5], '2026-12-20은 일요일');
assert.equal(g.plants[0].commits, 5);
assert.deepEqual(plan({ ...data, repos: [repo('시계가 틀린 커밋', { '2026-12-21': 1, '2099-01-01': 5 })] }).plants.map(p => [p.commits, dateOf(p.last)]), [[1, '2026-12-21']], '오늘 뒤의 커밋은 세지 않는다');
assert.equal(plan({ ...data, repos: Array.from({ length: 40 }, (_, i) => repo('r' + i, { '2026-12-21': 1 })) }).plants.length, 16);
assert.equal(plan({ ...data, counts: [0, 0], repos: [] }).total, 0, '아무 활동이 없어도 정원은 열린다');

// 소개 그림: 활동 한 번에 꽃 하나. 빈 정원도, 식물이 많은 정원도 깨지지 않는다
const crowd = { ...data, counts: Array(6).fill(90), repos: Array.from({ length: 40 }, (_, i) => repo('아주-긴-이름의-project-number-' + i, { '2026-12-21': 1 })) };
for (const [garden, plants, blossoms] of [[data, 2, 6], [{ ...data, counts: [0, 0], repos: [] }, 0, 0], [crowd, 8, 320]]) {
  const svg = draw(garden), count = what => svg.split(what).length - 1;
  assert.doesNotMatch(svg, /NaN|undefined|Infinity|e-\d/);
  assert.equal(count('<g') , count('</g>'));
  assert.equal(count('<text') - 1, plants);
  assert.equal((svg.match(/class="b"[^]*?<\/g>/g) ?? []).join('').split('<circle').length - 1, blossoms);
}
const long = draw({ ...data, repos: Array.from({ length: 8 }, (_, i) => repo('a-project-with-a-very-long-name-' + i, { '2026-12-21': 1 })) });
assert.equal(new Set(long.match(/<text.*?<\/text>/g).map(t => t.replace(/<.*?>/g, ''))).size, 9, '이름이 길어도 서로 구별된다');
const a = random(seed('nemui')), b = random(seed('nemui'));
assert.deepEqual([a(), a(), a()], [b(), b(), b()]);
console.log('검사 통과');
