// 목판화처럼 찍는다. 물체의 색과 묶음 번호를 먼저 따로 그려 두고(plate),
// 그걸 보면서 하늘, 두 단계 색면, 먹선, 나뭇결 순서로 종이에 얹는다(page).
import * as THREE from './vendor/three.min.js';

export const GROUND = 250; // 땅의 묶음 번호. shapes.js의 PLAIN(255)과 땅 사이에는 먹선이 없다
export const LEVEL = .3; // 처음 화면의 내려다보는 각도. 하늘은 이 각도에 맞춰 그려 둔다
export const MOON = .54; // 처음 화면에서 달의 가로 자리(가운데 0, 오른쪽 끝 1)

// 하늘 위, 하늘 가운데, 하늘 아래, 먼 산, 가까운 산, 안개, 맨 아래
const SKY = {
  winter: ['#0f2740', '#1d4a6c', '#7d9fae', '#54809a', '#33607c', '#9fbac3', '#2a5472'],
  spring: ['#1b2b4b', '#3c5683', '#c49dac', '#7a84a6', '#526690', '#d3b8c1', '#465b85'],
  summer: ['#0d2b3c', '#1f5868', '#67a097', '#3c7b80', '#275f69', '#8abaae', '#1e525e'],
  autumn: ['#1d2440', '#3f4a6b', '#c68d62', '#876d71', '#5a5266', '#d3a881', '#474864'],
};

export const shared = {
  time: { value: 0 },
  snow: { value: new THREE.Color('#e9eeea') },
  lamps: { value: Array.from({ length: 8 }, () => new THREE.Vector4()) }, // 석등 자리와 밝기(w)
};

// thin 꽃잎처럼 앞뒤가 다 보이는 것 / floor 달빛과 그림자를 받는 땅 / facet 바위 결 / snowy 윗면에 눈이 쌓이는 것
export function pigment(...traits) {
  const has = t => traits.includes(t);
  const m = new THREE.MeshLambertMaterial({ vertexColors: true, side: has('thin') ? THREE.DoubleSide : THREE.FrontSide, blending: THREE.NoBlending });
  m.defines = Object.fromEntries(traits.map(t => [t.toUpperCase(), 1]));
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, shared);
    s.vertexShader = 'attribute vec2 ink; flat varying vec2 vInk; varying vec3 vSpot;\n' + s.vertexShader.replace('#include <project_vertex>', `#include <project_vertex>
      vInk = ink;
      vec4 spot = vec4(transformed, 1.);
      #ifdef USE_INSTANCING
        spot = instanceMatrix * spot;
        if (ink.x < 249.) vInk.x += float(gl_InstanceID % 5); // 이웃한 꽃끼리도 선이 생기게
      #endif
      vSpot = (modelMatrix * spot).xyz;`);
    s.fragmentShader = `layout(location = 1) out highp vec4 plate; flat varying vec2 vInk; varying vec3 vSpot; uniform vec3 snow; uniform vec4 lamps[8];\n` + s.fragmentShader
      .replace('#include <color_fragment>', '#include <color_fragment>\n vec3 color = diffuseColor.rgb; float lamp = vColor.a; diffuseColor = vec4(1.);')
      .replace('#include <dithering_fragment>', `
        vec3 up = inverseTransformDirection(normal, viewMatrix);
        float part = vInk.y, wave = sin(vSpot.x * 5.3 + 1.7 * sin(vSpot.z * 3.1)) * sin(vSpot.z * 4.7 + vSpot.y * 6.);
        #ifdef FACET
          vec3 side = normalize(cross(dFdx(vSpot), dFdy(vSpot)));
          normal = normalize((viewMatrix * vec4(side, 0.)).xyz); up = side;
          part = 1. + mod(dot(floor(side * 1.9 + .5), vec3(1., 5., 25.)) + 62., 90.);
        #endif
        float lit = dot(normal, vec3(-.52, .62, .58));
        #ifdef THIN
          lit = abs(lit) + .12;
        #endif
        #ifdef FLOOR
          lit = reflectedLight.directDiffuse.r;
          float pool = 0.;
          for (int i = 0; i < 8; i++) pool = max(pool, lamps[i].w * 2.5 - length(vSpot.xz - lamps[i].xz) * (1. + .07 * wave));
          if (pool > 0.) { color = mix(color, vec3(1., .86, .56), pool > .85 ? .62 : .3); lit = max(lit, .6); }
        #endif
        #ifdef SNOWY
          if (up.y > .5 + .16 * wave) { color = snow; part += 100.; lit += .25; }
        #endif
        gl_FragColor = vec4(color, clamp(lit, 0., 1.));
        plate = vec4(vInk.x / 255., part / 255., lamp, 1.);`);
  };
  return m;
}

const PAGE = `
  uniform sampler2D tColor, tInk, tDepth;
  uniform vec2 size; uniform float unit, time, phase, stars; uniform vec4 look; uniform vec3 moon, sky[7];
  varying vec2 at;
  float hash(vec2 p) { vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
  float noise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + 1.), f.x), f.y); }

  float peak(float x, float s) { return .062 * (1. - abs(sin(x * 1.07 + s))) + .034 * (1. - abs(sin(x * 2.63 + s * 2.3))) + .012 * noise(vec2(x * 17., s)) + .004 * noise(vec2(x * 60., s)); }
  float haze(vec2 q, float y, float reach, float every, float thick, float s) { // 끝이 둥근 가로 안개
    float x = mod(q.x + s + time * .0022 * (1. + fract(s * 1.7)), every) - every * .5, n = fract(s * 3.3) * .4 + .5;
    vec2 a = vec2(max(abs(x) - reach, 0.), q.y - y), b = vec2(max(abs(x - reach * .55) - reach * n, 0.), q.y - y - thick * 1.62);
    return min(length(a) - thick, length(b) - thick * .72);
  }
  vec3 backdrop() { // 하늘. 단위는 각도(라디안)
    vec2 q = vec2(at.x * look.z - look.x, at.y * look.w - look.y);
    float px = 2. * look.w / size.y;
    vec3 c = mix(sky[2], mix(sky[1], sky[0], smoothstep(.1, .27, q.y)), smoothstep(.03, .17, q.y));
    vec2 cell = floor(q * 34.), dust = vec2(hash(cell), hash(cell + 7.));
    float star = length(fract(q * 34.) - .2 - .6 * dust) / 34. - .0011 * (.6 + dust.x);
    c = mix(c, vec3(.93, .9, .78), stars * step(.86, hash(cell + 3.)) * smoothstep(px, 0., star) * smoothstep(.09, .16, q.y));
    vec2 m = vec2(mod(q.x - moon.x + PI, 2. * PI) - PI, q.y - moon.y) / moon.z;
    float r = length(m);
    if (r < 1.1) {
      vec3 face = vec3(m, sqrt(max(0., 1. - r * r))), sun = vec3(sin(phase * 2. * PI), .1, -cos(phase * 2. * PI));
      float day = smoothstep(-.02, .02, dot(face, sun));
      c = mix(c, mix(mix(c, sky[2], .3), vec3(.965, .925, .79), day), smoothstep(0., -px / moon.z * 1.5, r - 1.));
    }
    float far = .052 + peak(q.x, .7), near = .018 + .8 * peak(q.x * 1.3, 2.9);
    c = mix(c, mix(sky[5], sky[3], smoothstep(.02, .1, q.y)), smoothstep(px, -px, q.y - far));
    c = mix(c, mix(sky[5], sky[4], smoothstep(-.01, .07, q.y)), smoothstep(px, -px, q.y - near));
    c = mix(c, mix(sky[6], sky[5], smoothstep(-.27, .03, q.y)), smoothstep(.035, .0, q.y));
    float band = min(haze(q, .058, .16, 1.05, .0065, .4), min(haze(q, -.05, .24, 1.3, .011, 1.1), min(haze(q, -.13, .2, 1.17, .0135, 2.6), haze(q, -.215, .3, 1.5, .017, 3.9))));
    return mix(c, mix(sky[5], vec3(.93, .93, .89), .28), .82 * smoothstep(px, -px, band));
  }

  float apart(vec4 a, vec4 b) { // 두 점이 서로 다른 묶음인가
    float x = a.r * 255., y = b.r * 255.;
    if (abs(x - y) < .5) return 0.;
    bool softX = x > 254.5, softY = y > 254.5; // 풀에는 먹선을 두르지 않는다
    return (softX && (y > 249.5 || y < .5)) || (softY && (x > 249.5 || x < .5)) ? 0. : 1.;
  }
  float away(vec2 uv) { float d = texture2D(tDepth, uv).r; return 200. / (400. - d * 399.5); } // 카메라까지의 거리

  void main() {
    vec2 uv = at * .5 + .5, px = 1. / size, p = uv * size / unit;
    vec3 back = backdrop();

    // 색판. 먹판과 살짝 어긋나게 찍는다
    vec2 slip = uv + vec2(-.9, .7) * unit * px;
    float rub = noise(p * .07) * .1 + noise(p * .6) * .07 - .085;
    vec3 fill = vec3(0.);
    for (int i = 0; i < 4; i++) {
      vec2 q = slip + (vec2(i % 2, i / 2) - .5) * .5 * px;
      vec4 c = texture2D(tColor, q), k = texture2D(tInk, q);
      vec3 shade = c.rgb * vec3(.6, .69, .84);
      fill += k.r < .002 ? back : k.b > .5 ? c.rgb : mix(shade, c.rgb, smoothstep(.37, .45, c.a + rub));
    }
    fill *= .25;

    // 먹판
    vec2 q = uv + (vec2(noise(p * .045), noise(p * .045 + 40.)) - .5) * 2.2 * unit * px;
    float dist = min(away(q), min(min(away(q + vec2(px.x, 0.)), away(q - vec2(px.x, 0.))), min(away(q + vec2(0., px.y)), away(q - vec2(0., px.y)))));
    float body = clamp(26. / dist, .75, 1.7) * unit * (.8 + .5 * noise(p * .03 + 9.)), hair = clamp(20. / dist, .5, 1.25) * unit * .62;
    vec4 here = texture2D(tInk, q);
    float thick = 0., thin = 0.;
    for (int i = 0; i < 12; i++) {
      float a = float(i) * PI / 6.;
      vec2 way = vec2(cos(a), sin(a)) * px;
      thick += apart(here, texture2D(tInk, q + way * body * 1.25));
      vec4 k = texture2D(tInk, q + way * max(hair, .75));
      thin += abs(k.r - here.r) < .002 && abs(k.g - here.g) > .002 && here.r < .99 ? 1. : 0.;
    }
    float line = max(smoothstep(0., 3.6, thick), smoothstep(0., 4.5, thin) * clamp(24. / dist - .25, .25, .8));

    // 나뭇결과 종이
    float grain = noise(vec2(p.x * .0045 + noise(p * .006) * 1.5, p.y * .12 + noise(p * vec2(.004, .011)) * 9.));
    fill *= 1. + (grain - .5) * (here.r < .002 ? .1 : .045);
    fill = mix(fill, vec3(.906, .886, .835), .11 * smoothstep(.62, .85, noise(p * .85) * .7 + noise(p * .21) * .3));
    vec3 c = mix(fill, mix(vec3(.085, .125, .17), fill * .3, .25), line * (.9 + .1 * noise(p * .4)));
    vec2 rim = min(uv, 1. - uv) * size / unit;
    float worn = min(rim.x, rim.y) - 1.2 - 2.6 * noise(p * .09) - 1.4 * noise(p * .5);
    gl_FragColor = vec4(mix(vec3(.906, .886, .835), c, smoothstep(-.6, .6, worn)), 1.);
    gl_FragDepth = texture2D(tDepth, uv).r;
  }`;

export function press(canvas, season, phase) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false });
  renderer.outputColorSpace = THREE.LinearSRGBColorSpace;
  renderer.autoClear = false;
  renderer.setClearColor(0, 0);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.autoUpdate = false;
  const plate = new THREE.WebGLRenderTarget(1, 1, { count: 2, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, depthTexture: new THREE.DepthTexture(1, 1) });
  const uniforms = {
    tColor: { value: plate.textures[0] }, tInk: { value: plate.textures[1] }, tDepth: { value: plate.depthTexture },
    size: { value: new THREE.Vector2() }, unit: { value: 1 }, time: shared.time, phase: { value: phase }, stars: { value: season === 'winter' ? .55 : 1 },
    look: { value: new THREE.Vector4() }, moon: { value: new THREE.Vector3() }, sky: { value: SKY[season].map(c => new THREE.Color(c)) },
  };
  const page = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
    uniforms, depthFunc: THREE.AlwaysDepth,
    vertexShader: 'varying vec2 at; void main() { at = uv * 2. - 1.; gl_Position = vec4(position.xy, 0., 1.); }', fragmentShader: '#define PI 3.14159265\n' + PAGE,
  }));
  page.frustumCulled = false;
  const table = new THREE.Scene().add(page), eye = new THREE.Camera();
  return {
    loop: draw => renderer.setAnimationLoop(draw),
    resize(width, height, tan, start) {
      const ratio = Math.min(devicePixelRatio, 2), fine = ratio < 1.5 ? 2 : 1; // 보통 화면에선 두 배로 그려 선을 곱게 한다
      renderer.setPixelRatio(ratio);
      renderer.setSize(width, height, false);
      const w = renderer.domElement.width, h = renderer.domElement.height;
      plate.setSize(w * fine, h * fine);
      uniforms.size.value.set(w, h);
      uniforms.unit.value = Math.max(1, Math.min(w, h * 1.4) / 900);
      const edge = 5.2 * uniforms.unit.value / ratio; // 해진 종이 가장자리
      renderer.setScissor(edge, edge, width - 2 * edge, height - 2 * edge);
      uniforms.look.value.set(0, 0, tan * width / height, tan);
      uniforms.moon.value.set(MOON * tan * width / height - start, .66 * tan, height > width ? .036 : .043); // 처음 화면의 오른쪽 위
    },
    print(scene, camera, turn, tilt) {
      uniforms.look.value.x = turn; uniforms.look.value.y = tilt - LEVEL;
      camera.layers.set(0);
      renderer.shadowMap.needsUpdate = true;
      renderer.setRenderTarget(plate); renderer.clear(); renderer.render(scene, camera);
      renderer.setRenderTarget(null); renderer.render(table, eye);
      camera.layers.set(1); // 눈송이, 숫자처럼 다 찍은 뒤에 얹는 것
      renderer.setScissorTest(true); renderer.render(scene, camera); renderer.setScissorTest(false);
    },
  };
}
