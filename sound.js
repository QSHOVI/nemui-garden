// 오르골 소리. '소리 켜기'를 누르기 전에는 소리 장치를 아예 만들지 않는다.
const SCALE = [0, 2, 4, 7, 9], LOUDNESS = .45;
let audio, out;
export let on = false;

function wind(to) {
  const noise = audio.createBuffer(1, audio.sampleRate * 6, audio.sampleRate), data = noise.getChannelData(0), low = audio.createGain();
  for (let i = 0, b = 0; i < data.length; i++) data[i] = b = b * .97 + (Math.random() * 2 - 1) * .03 * Math.min(1, i / 9e3, (data.length - i) / 9e3);
  const blow = Object.assign(audio.createBufferSource(), { buffer: noise, loop: true });
  low.gain.value = .3;
  blow.connect(low).connect(to);
  blow.start();
}

export function toggle() {
  on = !on;
  if (on && !audio) {
    audio = new AudioContext(); out = audio.createGain();
    const echo = audio.createDelay(1), again = audio.createGain(), soft = audio.createBiquadFilter();
    echo.delayTime.value = .41; again.gain.value = .34; soft.frequency.value = 2400;
    out.gain.value = LOUDNESS;
    out.connect(audio.destination); out.connect(echo); echo.connect(soft).connect(again).connect(echo); again.connect(audio.destination);
    wind(out);
  }
  if (audio) on ? audio.resume() : audio.suspend();
  return on;
}

export function chime(step, volume = .1, delay = 0) {
  if (!on) return;
  const f = 261.63 * 2 ** ((12 * Math.floor(step / 5) + SCALE[(step % 5 + 5) % 5]) / 12), t = audio.currentTime + delay;
  for (const [part, amount, long] of [[1, 1, 1.9], [3.01, .22, .7], [5.4, .07, .3]]) {
    const o = audio.createOscillator(), g = audio.createGain();
    o.frequency.value = f * part;
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(volume * amount, t + .006); g.gain.exponentialRampToValueAtTime(1e-4, t + long);
    o.connect(g).connect(out); o.start(t); o.stop(t + long);
  }
}

// 정원 주인의 이름으로 정해지는 짧은 자장가
export function lullaby(random) {
  const notes = Array.from({ length: 32 }, (_, i) => i % 8 === 0 ? [5, 3, 4, 2][i / 8] : random() < .42 ? Math.floor(3 + random() * 6) : null);
  let beat = 0, next = 0;
  return now => {
    if (!on || now < next) return;
    next = now + .46;
    const note = notes[beat % 32];
    if (beat % 64 < 56) { if (note !== null) chime(note + 5, .045); if (beat % 8 === 0) chime(note - 5, .05); }
    beat++;
  };
}
