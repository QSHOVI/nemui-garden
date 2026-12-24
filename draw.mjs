// 소개글과 프로필에 붙이는 그림. 흰 선으로 그린 정원이 첫날부터 오늘까지 자라고, 활동 한 번에 분홍 꽃이 하나 핀다.
import { awake, moon, plan, random, season, seed } from './plan.mjs';

const { PI, sin, cos, sqrt, min, max, abs, sign, floor, ceil } = Math;
const n = x => +x.toFixed(1), path = (d, more = '') => `<path d="${d}"${more}/>`;
const GROUND = 224; // 땅의 높이

// 꽃머리. (0, 0)이 줄기 끝
const PETAL = 'M0 0C-8-8-7-21 0-23C7-21 8-8 0 0Z', POINTED = 'M0 0C-9-10-8-24 0-35C8-24 9-10 0 0Z';
const HEAD = {
  daisy: [0, 40, 80, 120, 160, 200, 240, 280, 320].map(a => path(PETAL, ` transform="rotate(${a})"`)).join('') + '<circle r="4" fill="#fff"/>',
  tulip: path('M-15-6C-19-20-17-30-13-38L-6-28L0-40L6-28L13-38C17-30 19-20 15-6C10 4-10 4-15-6Z'),
  bell: path('M0-1C-13 1-10 17-17 29C-8 34 8 34 17 29C10 17 13 1 0-1Z') + '<circle cy="38" r="2"/>',
  lily: [-78, 78, -40, 40, 0].map(a => path(POINTED, ` transform="rotate(${a})"`)).join(''),
};
const BUD = path('M0-1C-10 3-10 19 0 30C10 19 10 3 0-1Z'); // 자는 꽃은 오므리고 고개를 숙인다
const LEAF = path('M0 0C10-3 27-11 34-29C15-28 3-16 0 0Z');

function sprig(p, r, up) {
  const stems = p.stems.slice(-5).map((_, k) => {
    const side = (k % 2 ? 1 : -1) * ceil(k / 2), lean = side * 27 + (k ? r() * 6 - 3 : 2), tall = 88 - abs(side) * 19 - r() * 8;
    if (p.kind === 'mushroom') {
      const wide = up ? 27 : 19, cap = `M${-wide}-31C${-wide}-63 ${wide}-63 ${wide}-31C14-25-14-25 ${-wide}-31Z`;
      return `<g transform="translate(${n(side * 25)}) scale(${n(k ? .8 - abs(side) * .12 : 1.15)})">`
        + path('M-7 0C-4-12-6-24-6-34H6C6-24 4-12 7 0Z') + path(cap) + path('M-14-40C-12-46-8-49-3-50', ' class="n" stroke-width="3"') + '</g>';
    }
    const nod = up && p.kind !== 'bell' ? 0 : lean < 0 ? -20 : 20; // 고개를 숙이는 꽃은 줄기가 한 번 굽는다
    const hook = nod ? `q${nod * .1}-13 ${nod * .55}-13q${nod * .45} 0 ${nod * .45} 13` : '';
    return path(`M0 0Q${n(lean * .3)} ${n(-tall * .6)} ${n(lean)} ${n(-tall)}${hook}`, ' class="n"')
      + `<g transform="translate(${n(lean + nod)} ${n(-tall)})${nod ? '' : ` rotate(${n(lean * .5)})`}">${up ? HEAD[p.kind] : BUD}</g>`;
  }).reverse().join('');
  return stems + (p.kind === 'mushroom' ? '' : LEAF + `<g transform="scale(-.8 .8)">${LEAF}</g>`);
}

// 굵은 가지 다섯에 잔가지가 셋씩. 꽃은 잔가지 끝마다 둥글게 모여 핀다
const TRUNK = 'M-19 0C-8-6-6-26-8-58L8-60C6-28 9-7 22 0Z';
function tree(r) {
  const boughs = [], twigs = [], tips = [];
  for (let b = -2; b < 3; b++) {
    const a = b * .56 + (r() - .5) * .16, long = 74 - abs(b) * 9 + r() * 8, x = b * 2.6 + sin(a) * long, y = -52 - cos(a) * long;
    tips.push([x, y]);
    boughs.push(`M${n(b * 2.6)}-52Q${n(x * .28)} ${n(y * .8 - 8)} ${n(x)} ${n(y)}`);
    for (let k = -1; k < 2; k++) {
      const turn = a + k * .8 + (r() - .5) * .3, reach = 23 + r() * 10, tip = [x + sin(turn) * reach, y - cos(turn) * reach];
      twigs.push(`M${n(x)} ${n(y)}L${tip.map(n)}`);
      tips.push(tip);
    }
  }
  tips.sort(() => r() - .5);
  const outside = path(TRUNK, ' fill="#fff" stroke-width="8"') + path(boughs.join(''), ' stroke-width="13"') + path(twigs.join(''));
  const inside = path(boughs.join(''), ' stroke="#0a0a0a" stroke-width="5"') + path(TRUNK, ' fill="#0a0a0a" stroke="none"');
  return { tips, wood: outside + inside };
}

// 오늘 밤의 달. 0은 그믐, .5는 보름
function disc(phase) {
  const wane = phase > .5, bulge = cos(phase * 2 * PI) * 22;
  return '<circle class="n" r="22" stroke="#9a9a9a" stroke-width="2"/>'
    + path(`M0-22A22 22 0 0 ${+!wane} 0 22A${n(abs(bulge))} 22 0 0 ${+(wane === bulge > 0)} 0-22Z`, ' fill="#fff" stroke="none"');
}

export function draw(data) {
  // shortcut: 최근에 만진 프로젝트 8개까지만 그린다. 더 넣으려면 이름을 놓을 자리부터 넓혀야 한다
  const g = plan(data, 8, 5), r = random(seed(g.user)), weather = season(g.now);
  const slots = g.plants.length + 1, middle = floor(slots / 2), step = min(170, 830 / (slots - .3)), size = min(1, step / 135);
  const place = slot => 500 + step * (slot - (slots - 1) / 2 + .35 * sign(slot - middle)); // 나무 양옆은 조금 더 비운다
  const when = day => 3 + 42 * g.lawn.reduce((sum, d) => sum + (d.day < day ? d.n : 0), 0) / max(1, g.total); // 한 바퀴의 앞쪽 45% 동안, 활동이 쌓인 만큼 자란다
  const frames = [], ends = [0, 0];
  const name = (text, x, from = 0) => { // 이웃한 이름과 겹치면 한 줄 아래에
    const half = text.length * 4.15, at = max(30 + half, min(970 - half, x)), row = at - half > ends[0] || ends[0] < ends[1] ? 0 : 1;
    ends[row] = at + half + 8;
    return `<text x="${n(at - from)}" y="${(from ? 0 : GROUND) + 29 + row * 21}">${text}</text>`;
  };

  let total = '';
  const plants = Array.from({ length: slots }, (_, slot) => {
    const x = place(slot);
    if (slot === middle) { total = name(`${g.total} contributions`, x); return ''; }
    const i = slot - (slot > middle), p = g.plants[i], up = awake(p.last, g.now) > .5, t = when(p.born);
    frames.push(`@keyframes p${i}{0%,${n(t)}%{transform:scale(0)}${n(t + 3)}%{transform:scale(1.09)}${n(t + 5)}%,94%{transform:none}98%,100%{transform:scale(0)}}`);
    const zs = up ? '' : [0, 1, 2].map(k => `<path class="z" style="animation-delay:-${k * 1.3}s" d="M${20 + k * 4}-${96 + k * 4}h10l-10 12h10"/>`).join('');
    const text = p.name.replace(/[^\w.-]/g, '').replace(/^(.{14}).{2,}(.{8})$/, '$1…$2');
    return `<g transform="translate(${n(x)} ${GROUND})"><g class="g${up ? '' : ' s'}" style="animation-name:p${i}">`
      + `<g transform="scale(${n(size * 100) / 100})">${sprig(p, random(seed(p.name)), up)}${zs}</g>${name(text, x, x)}</g></g>\n`;
  }).join('');

  const { wood, tips } = tree(r), many = min(g.total, 320), groups = new Map(); // 활동이 320번을 넘으면 꽃은 더 늘지 않는다
  for (let i = 0; i < many; i++) {
    const [x, y] = tips[i % tips.length], k = floor(i / tips.length), away = sqrt(k) * 6, t = 3 + 3 * floor(14 * i / many);
    groups.set(t, (groups.get(t) ?? '') + `<circle cx="${n(x + sin(k * 2.4) * away)}" cy="${n(y + cos(k * 2.4) * away)}" r="${n(2.7 + r() * 1.3)}"/>`);
  }
  const bloom = [...groups].map(([t, dots]) => {
    frames.push(`@keyframes b${t}{0%,${t}%{opacity:0}${t + 4}%,94%{opacity:1}98%,100%{opacity:0}}`);
    return `<g class="b" style="animation-name:b${t}">${dots}</g>`;
  }).join('');

  const flakes = Array.from({ length: { winter: 26, summer: 0 }[weather] ?? 12 }, () => `<circle class="w" cx="${floor(40 + r() * 920)}" r="${n(1.4 + r() * 1.4)}" style="animation-duration:${n(7 + r() * 6)}s;animation-delay:-${n(r() * 13)}s"/>`).join('');
  const grass = Array.from({ length: 26 }, () => { const x = floor(60 + r() * 880); return `M${x} ${GROUND - 2}l-4-8M${x + 4} ${GROUND - 2}l3-10`; }).join('');

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1000 300" role="img" aria-label="${g.user}'s GitHub garden: ${g.plants.length} projects and ${g.total} contributions">
<style>
text{font:15px Consolas,ui-monospace,monospace;fill:#9a9a9a;stroke:none;text-anchor:middle}
.l{fill:#0a0a0a;stroke:#fff;stroke-width:4;stroke-linejoin:round;stroke-linecap:round}
.n{fill:none}
.s{stroke:#9a9a9a}
.g,.b{animation:12s infinite}
.t{animation-name:t}
.b{fill:#ff7eb6;stroke:none}
.z{fill:none;stroke-width:3;opacity:0;animation:z 4s infinite linear}
.w{fill:${weather === 'winter' ? '#fff' : '#ff7eb6'};stroke:none;opacity:0;animation:w 9s infinite linear}
@keyframes t{0%{transform:scale(.3)}45%,94%{transform:none}98%,100%{transform:scale(.3)}}
@keyframes z{0%{opacity:0;transform:none}25%,60%{opacity:1}100%{opacity:0;transform:translate(16px,-34px)}}
@keyframes w{0%{opacity:0;transform:translate(0,14px)}12%,80%{opacity:.8}100%{opacity:0;transform:translate(-34px,216px)}}
${frames.join('\n')}
@media (prefers-reduced-motion:reduce){.g,.b,.z,.w{animation:none}.z{opacity:1}}
</style>
<rect width="1000" height="300" rx="14" fill="#0a0a0a"/>
<g class="l">
<g transform="translate(${n(slots > 5 ? place(slots - 1.5) : 912)} 50)">${disc(moon(g.now))}</g>
${flakes}
${path(grass, ' class="n" stroke-width="3" stroke="#9a9a9a"')}
<g transform="translate(${n(place(middle))} ${GROUND}) scale(${n(size * 50 + 50) / 100})"><g class="g t"><g class="n">${wood}</g>${bloom}</g></g>
${total}
${path(`M36 ${GROUND + 1}Q270 ${GROUND - 3} 500 ${GROUND}T964 ${GROUND + 1}`, ' class="n"')}
${plants}</g>
</svg>
`;
}
