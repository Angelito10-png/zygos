/**
 * The Zygos balance in 3D, on the home page. Plain WebGL, no library.
 * It weighs the example on the same page: each factor of the score falls on a pan, and the higher the score, the lower the left one.
 * It turns a little with the pointer and with scrolling, and stops drawing when nothing moves or it is off screen.
 */

/* ---------- 4×4 matrices, column by column ---------- */
const mul = (a, b) => { const o = new Float32Array(16); for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) for (let k = 0; k < 4; k++) o[c * 4 + r] += a[k * 4 + r] * b[c * 4 + k]; return o; };
const move = (x, y, z) => new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, x, y, z, 1]);
const flat = (y, h, r) => new Float32Array([r, 0, 0, 0, 0, h, 0, 0, 0, 0, r, 0, 0, y, 0, 1]);
const rotX = (a) => { const c = Math.cos(a), s = Math.sin(a); return new Float32Array([1, 0, 0, 0, 0, c, s, 0, 0, -s, c, 0, 0, 0, 0, 1]); };
const rotY = (a) => { const c = Math.cos(a), s = Math.sin(a); return new Float32Array([c, 0, -s, 0, 0, 1, 0, 0, s, 0, c, 0, 0, 0, 0, 1]); };
const rotZ = (a) => { const c = Math.cos(a), s = Math.sin(a); return new Float32Array([c, s, 0, 0, -s, c, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]); };
const lens = (fov, aspect, near, far) => { const f = 1 / Math.tan(fov / 2); return new Float32Array([f / aspect, 0, 0, 0, 0, f, 0, 0, 0, 0, (far + near) / (near - far), -1, 0, 0, (2 * far * near) / (near - far), 0]); };

/* ---------- shapes: flat lists of position + normal, three corners to a triangle ---------- */
const unit = (v) => { const l = Math.hypot(...v) || 1; return v.map((x) => x / l); };
const grid = (rows, cols, at) => { // at(row, col) → [position, normal]
  const out = [];
  for (let i = 0; i < rows; i++) for (let j = 0; j < cols; j++) for (const [r, c] of [[0, 0], [1, 0], [1, 1], [0, 0], [1, 1], [0, 1]]) out.push(...at(i, r, j + c).flat());
  return out;
};
/** Turns an outline [radius, height] around the upright axis. Gentle bends are smooth, sharp ones stay sharp. */
export function lathe(line, x0 = 0, y0 = 0, z0 = 0, seg = 48) {
  const side = line.slice(1).map(([r, y], i) => unit([y - line[i][1], line[i][0] - r]));
  const bend = (i, k) => { const a = side[i], b = side[k]; return b && a[0] * b[0] + a[1] * b[1] > 0.75 ? unit([a[0] + b[0], a[1] + b[1]]) : a; };
  return grid(line.length - 1, seg, (i, end, j) => {
    const [r, y] = line[i + end], [nr, ny] = bend(i, end ? i + 1 : i - 1), t = (j / seg) * 2 * Math.PI;
    return [[x0 + r * Math.cos(t), y0 + y, z0 + r * Math.sin(t)], [nr * Math.cos(t), ny, nr * Math.sin(t)]];
  });
}
/** A round bar along points; radius can change on the way. */
function bar(points, radius, seg = 14) {
  const dir = points.map((_, i) => { const a = points[Math.max(0, i - 1)], b = points[Math.min(points.length - 1, i + 1)]; return unit(b.map((v, k) => v - a[k])); });
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  return grid(points.length - 1, seg, (i, end, j) => {
    const k = i + end, d = dir[k], u = unit(cross(d, Math.abs(d[2]) > 0.9 ? [0, 1, 0] : [0, 0, 1])), w = cross(d, u), t = (j / seg) * 2 * Math.PI;
    const n = u.map((v, q) => v * Math.cos(t) + w[q] * Math.sin(t));
    return [points[k].map((v, q) => v + n[q] * radius(k / (points.length - 1))), n];
  });
}
const ball = (r, x = 0, y = 0, z = 0) => lathe(Array.from({ length: 13 }, (_, i) => { const a = -Math.PI / 2 + (i / 12) * Math.PI; return [r * Math.cos(a), r * Math.sin(a)]; }), x, y, z, 28);

const ARM = 1.22, TOP = 1.12, DROP = 1.3, RIM = 0.5;
function parts() {
  const stand = [
    ...lathe([[0, -1.6], [0.74, -1.6], [0.76, -1.57], [0.76, -1.5], [0.74, -1.47], [0.56, -1.44], [0.54, -1.41], [0.54, -1.36], [0.52, -1.33], [0.3, -1.29], [0.16, -1.2], [0.095, -1.06], [0.075, -0.9], [0.06, -0.2], [0.055, 0.82], [0.1, 0.86], [0.115, 0.9], [0.1, 0.94], [0.055, 0.98], [0.05, 1.28], [0, 1.28]]),
  ];
  const curve = Array.from({ length: 33 }, (_, i) => { const x = -1 + i / 16; return [x * ARM, 0.13 * (1 - x * x) - 0.03 * Math.cos(x * Math.PI * 2) + 0.03, 0]; });
  const beam = [...bar(curve, (t) => 0.034 + 0.034 * (1 - Math.abs(2 * t - 1))), ...ball(0.055, -ARM, 0, 0), ...ball(0.055, ARM, 0, 0)];
  const hub = [...ball(0.1, 0, 0.13, 0.0), ...ball(0.13, 0, 0.36 - 0.04, 0)];
  const bowl = lathe([[0, -0.17], [0.12, -0.165], [0.24, -0.142], [0.35, -0.103], [0.44, -0.05], [RIM, 0.012], [RIM + 0.018, 0.022], [RIM, 0.032], [0.43, -0.026], [0.34, -0.078], [0.23, -0.116], [0.12, -0.137], [0, -0.142]], 0, -DROP, 0, 56);
  const strings = [90, 210, 330].flatMap((d) => { const a = (d * Math.PI) / 180; return bar([[0, 0, 0], [RIM * Math.cos(a), -DROP + 0.025, RIM * Math.sin(a)]], () => 0.0095, 8); });
  const disc = lathe([[0, 0], [0.225, 0], [0.24, 0.12], [0.24, 0.88], [0.225, 1], [0.12, 1], [0.11, 0.94], [0, 0.94]], 0, 0, 0, 40);
  return { disc: [disc, "ink"], stand: [stand, "ink"], beam: [beam, "ink"], hub: [hub, "blue"], left: [bowl, "blue"], leftS: [strings, "ink"] };
}

/* ---------- shaders ---------- */
const VERT = `attribute vec3 p; attribute vec3 n; uniform mat4 view, model, proj; varying vec3 vn, vp;
void main(){ vec4 q = view * model * vec4(p,1.); vp = q.xyz; vn = mat3(view) * mat3(model) * n; gl_Position = proj * q; }`;
const FRAG = `precision mediump float; varying vec3 vn, vp; uniform vec3 color; uniform float shine;
void main(){
  vec3 n = normalize(vn), v = normalize(-vp); if (dot(n, v) < 0.) n = -n;
  vec3 l = normalize(vec3(-.45, .8, .6)), f = normalize(vec3(.8, .1, .5)), r = reflect(-v, n);
  float d = max(dot(n, l), 0.) * .75 + max(dot(n, f), 0.) * .18 + .26 + .12 * n.y;
  float s = pow(max(dot(n, normalize(l + v)), 0.), 60.) * .75 + pow(max(dot(n, normalize(f + v)), 0.), 24.) * .12;
  float sky = smoothstep(.1, .75, r.y) * .16 + pow(1. - max(dot(n, v), 0.), 3.) * .22;
  vec3 c = color * d + (color * .55 + .45) * (s + sky) * shine;
  gl_FragColor = vec4(pow(c, vec3(1. / 2.2)), 1.);
}`;
const SHADOW_VERT = "attribute vec2 p; uniform mat4 view, proj; varying vec2 q; void main(){ q = p; gl_Position = proj * view * vec4(p.x * 1.5, -1.605, p.y * 1.15, 1.); }";
const SHADOW_FRAG = "precision mediump float; varying vec2 q; uniform float dark; void main(){ float a = smoothstep(1., .25, length(q)); gl_FragColor = vec4(0., 0., 0., a * a * dark); }";

const linear = (hex) => [1, 3, 5].map((i) => Math.pow(parseInt(hex.slice(i, i + 2), 16) / 255, 2.2));
const LIGHT = { hi: linear("#2a8a4d"), md: linear("#c07a10"), lo: linear("#bb3a31"), ink: linear("#26231d"), blue: linear("#2f45b5"), shine: 0.8, dark: 0.26 };
const DARK = { hi: linear("#5fc086"), md: linear("#e2ac55"), lo: linear("#ea7563"), ink: linear("#d9d1c0"), blue: linear("#5a6ee0"), shine: 0.55, dark: 0.6 };

/** How far the beam leans for a score from 1 to 10; 5.5 is level. */
export const lean = (score) => ((Math.min(10, Math.max(1, score)) - 5.5) / 4.5) * 0.27;

/** The factors of a score as weights: strong ones go on the left pan, weak ones on the right, thicker the more they count; the beam follows the score so far. */
export function weights(r) {
  const used = r.factors.filter((f) => f.score !== null && f.effWeight > 0);
  let sum = 0, weight = 0;
  return used.map((f, i) => {
    sum += f.score * f.effWeight; weight += f.effWeight;
    const soFar = i === used.length - 1 ? r.total : 1 + (sum / weight) * 0.9; // the last step is the score itself, limits included
    return { left: isStrong(f), height: 0.075 + f.effWeight * 0.0035, tone: f.score >= 7 ? "hi" : f.score >= 4.5 ? "md" : "lo", lean: lean(soFar) };
  });
}
/** Which pan a factor goes on: the left one for strong, the right one for weak. */
export const isStrong = (f) => f.score >= 5.5;

const VIEW = { yaw: -0.38, pitch: 0.24 }; // the resting view

/** Prepares WebGL on a canvas; returns paint(w, h, s, discs, dropped, look), or null when the browser has no WebGL. */
function painter(canvas) {
  const gl = canvas.getContext("webgl", { alpha: true, antialias: true, premultipliedAlpha: true });
  if (!gl) return null;
  const program = (vs, fs) => {
    const p = gl.createProgram();
    for (const [type, src] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); gl.attachShader(p, s); }
    gl.linkProgram(p);
    return gl.getProgramParameter(p, gl.LINK_STATUS) ? p : null;
  };
  const metal = program(VERT, FRAG), shade = program(SHADOW_VERT, SHADOW_FRAG);
  if (!metal || !shade) return null;
  const upload = (data) => { const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(data), gl.STATIC_DRAW); return b; };
  const mesh = Object.fromEntries(Object.entries(parts()).map(([k, [data, color]]) => [k, { buf: upload(data), count: data.length / 6, color }]));
  const quad = upload([-1, -1, 1, -1, 1, 1, -1, -1, 1, 1, -1, 1]);
  const U = Object.fromEntries(["view", "model", "proj", "color", "shine"].map((k) => [k, gl.getUniformLocation(metal, k)]));
  const S = Object.fromEntries(["view", "proj", "dark"].map((k) => [k, gl.getUniformLocation(shade, k)]));
  const P = gl.getAttribLocation(metal, "p"), N = gl.getAttribLocation(metal, "n"), Q = gl.getAttribLocation(shade, "p");
  gl.enable(gl.DEPTH_TEST);
  gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);

  /** The discs on the pans: the ones that have landed, and the next one falling. */
  function pile(L, R, discs, dropped) {
    const top = { true: -DROP - 0.135, false: -DROP - 0.135 }, out = [];
    discs.forEach((d, i) => {
      const f = Math.min(1, dropped - i);
      if (f <= 0) return;
      const y = top[d.left] + (1 - f * f) * 1.5;
      top[d.left] += d.height + 0.006;
      out.push(["disc", mul(d.left ? L : R, flat(y, d.height, f < 0.15 ? f / 0.15 : 1)), d.tone]);
    });
    return out;
  }

  return function paint(w, h, s, discs, dropped, look) {
    if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
    gl.viewport(0, 0, w, h); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    const aspect = w / h, dist = 7.4 * Math.max(1, 1.12 / aspect), proj = lens(0.48, aspect, 1, 30), view = mul(move(0, 0.12, -dist), mul(rotX(s.pitch), rotY(s.yaw)));
    gl.enable(gl.BLEND); gl.depthMask(false); gl.useProgram(shade);
    gl.bindBuffer(gl.ARRAY_BUFFER, quad); gl.enableVertexAttribArray(Q); gl.vertexAttribPointer(Q, 2, gl.FLOAT, false, 0, 0);
    gl.uniformMatrix4fv(S.view, false, view); gl.uniformMatrix4fv(S.proj, false, proj); gl.uniform1f(S.dark, look.dark); gl.drawArrays(gl.TRIANGLES, 0, 6);
    gl.disable(gl.BLEND); gl.depthMask(true); gl.useProgram(metal);
    gl.uniformMatrix4fv(U.view, false, view); gl.uniformMatrix4fv(U.proj, false, proj); gl.uniform1f(U.shine, look.shine);
    const beam = mul(move(0, TOP, 0), rotZ(s.a)), pan = (side) => mul(move(side * ARM * Math.cos(s.a), TOP + side * ARM * Math.sin(s.a), 0), rotZ(s.w));
    const L = pan(-1), R = pan(1);
    for (const [k, m, tone] of [["stand", move(0, 0, 0)], ["beam", beam], ["hub", beam], ["left", L], ["left", R], ["leftS", L], ["leftS", R], ...pile(L, R, discs, dropped)]) {
      const g = mesh[k];
      gl.bindBuffer(gl.ARRAY_BUFFER, g.buf); gl.enableVertexAttribArray(P); gl.enableVertexAttribArray(N);
      gl.vertexAttribPointer(P, 3, gl.FLOAT, false, 24, 0); gl.vertexAttribPointer(N, 3, gl.FLOAT, false, 24, 12);
      gl.uniformMatrix4fv(U.model, false, m); gl.uniform3fv(U.color, look[tone || g.color]); gl.drawArrays(gl.TRIANGLES, 0, g.count);
    }
  };
}

/**
 * Draws into the canvas; returns null when the browser has no WebGL, else { load(discs) }: the discs
 * (see weights) fall on the pans one after the other and the beam leans as each one lands.
 */
export function mountScale(canvas) {
  const paint = painter(canvas);
  if (!paint) return null;
  const still = matchMedia("(prefers-reduced-motion: reduce)");

  // what moves: the beam (a spring), the pans swinging under it, and the view turning
  const s = { a: 0, va: 0, goal: 0, w: 0, vw: 0, yaw: -0.9, pitch: 0.24, px: 0, py: 0 };
  let discs = [], dropped = 0, landed = 0, wait = 0, pace = 0.55, first = true, look = LIGHT, frame = 0, last = 0, onScreen = false;

  function draw() {
    const dpr = Math.min(2, devicePixelRatio || 1), w = Math.round(canvas.clientWidth * dpr), h = Math.round(canvas.clientHeight * dpr);
    if (w && h) paint(w, h, s, discs, dropped, look);
  }

  const turn = () => [VIEW.yaw + s.px * 0.55 + Math.min(1, scrollY / 700) * 0.7, VIEW.pitch + s.py * 0.16];
  function tick(now) {
    frame = 0;
    const dt = Math.min(0.04, (now - last) / 1000 || 0.016); last = now;
    if (dropped < discs.length) {
      if (wait > 0) wait -= dt; else dropped = Math.min(discs.length, dropped + dt / pace);
      if (Math.floor(dropped) > landed) { landed = Math.floor(dropped); s.goal = discs[landed - 1].lean; s.va += discs[landed - 1].left ? 0.12 : -0.12; } // each landing gives a small knock
    }
    const [yaw, pitch] = turn(), ease = 1 - Math.exp(-dt * 4);
    s.yaw += (yaw - s.yaw) * ease; s.pitch += (pitch - s.pitch) * ease;
    for (let i = 0; i < 4; i++) { // small steps keep the springs steady
      const h = dt / 4, push = 13 * (s.goal - s.a) - 1.5 * s.va;
      s.va += push * h; s.a += s.va * h;
      s.vw += (-16 * s.w - 1.6 * s.vw + 0.5 * push) * h; s.w += s.vw * h;
    }
    draw();
    const busy = dropped < discs.length || Math.abs(s.va) + Math.abs(s.vw) + Math.abs(s.goal - s.a) + Math.abs(s.w) > 0.002 || Math.abs(yaw - s.yaw) + Math.abs(pitch - s.pitch) > 0.002;
    if (busy) wake();
  }
  function wake() {
    if (still.matches) { dropped = landed = discs.length; if (landed) s.goal = discs[landed - 1].lean; s.a = s.goal; s.w = 0; [s.yaw, s.pitch] = [VIEW.yaw, VIEW.pitch]; draw(); return; }
    if (onScreen && !frame) { if (performance.now() - last > 100) last = performance.now(); frame = requestAnimationFrame(tick); }
  }
  const theme = () => { const own = document.documentElement.dataset.theme; look = (own || (matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light")) === "dark" ? DARK : LIGHT; draw(); };

  new IntersectionObserver(([e]) => { onScreen = e.isIntersecting; if (onScreen) wake(); }).observe(canvas);
  new ResizeObserver(draw).observe(canvas);
  new MutationObserver(theme).observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
  matchMedia("(prefers-color-scheme: dark)").addEventListener("change", theme);
  still.addEventListener("change", wake);
  addEventListener("pointermove", (e) => { if (e.pointerType === "touch") return; s.px = (e.clientX / innerWidth) * 2 - 1; s.py = (e.clientY / innerHeight) * 2 - 1; wake(); }, { passive: true });
  addEventListener("scroll", wake, { passive: true });
  canvas.addEventListener("webglcontextlost", () => { canvas.hidden = true; });
  theme();
  return {
    load(list) { discs = list; dropped = 0; landed = 0; s.goal = 0; wait = first ? 0.5 : 0.25; pace = first ? 0.55 : 0.32; first = false; wake(); },
  };
}

/** One still picture of the balance with all its weights on, w×h pixels, for the share card. Calls use(canvas) while the picture is there; false when there is no WebGL. */
export function drawScale(w, h, discs, dark, use) {
  const canvas = document.createElement("canvas"), paint = painter(canvas);
  if (!paint) return false;
  paint(w, h, { ...VIEW, a: discs.length ? discs[discs.length - 1].lean : 0, w: 0 }, discs, discs.length, dark ? DARK : LIGHT);
  use(canvas);
  canvas.getContext("webgl").getExtension("WEBGL_lose_context")?.loseContext(); // browsers allow only a few at a time
  return true;
}
