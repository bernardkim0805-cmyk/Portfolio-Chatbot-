// The animation. The same dots are used twice:
// on the home screen they spell a name, and in the chat they are a map of the
// bot's embeddings, where every cluster is one question the bot knows.
// When a visitor asks something, a spark flies to where their question lands.

const still = matchMedia("(prefers-reduced-motion: reduce)").matches;

// Principal component analysis: finds the three directions in which the
// embeddings differ most, so 384 numbers can be drawn as a 3D position.
function findProjection(vectors) {
  const size = vectors[0].length;
  const mean = new Float32Array(size);
  for (const v of vectors) for (let i = 0; i < size; i++) mean[i] += v[i] / vectors.length;
  const rows = vectors.map((v) => v.map((x, i) => x - mean[i]));
  const dot = (a, b) => a.reduce((sum, x, i) => sum + x * b[i], 0);

  const axes = [];
  for (let n = 0; n < 3; n++) {
    let axis = Float32Array.from({ length: size }, (_, i) => Math.sin(i * (n + 1.7)));
    for (let step = 0; step < 60; step++) {
      const next = new Float32Array(size);
      for (const row of rows) {
        const amount = dot(row, axis);
        for (let i = 0; i < size; i++) next[i] += amount * row[i];
      }
      for (const old of axes) {
        const amount = dot(next, old);
        for (let i = 0; i < size; i++) next[i] -= amount * old[i];
      }
      const length = Math.sqrt(dot(next, next)) || 1;
      axis = next.map((x) => x / length);
    }
    axes.push(axis);
  }
  // Stretch each axis to a similar width so the map fills the screen.
  const spread = axes.map((axis) => Math.max(...rows.map((row) => Math.abs(dot(row, axis)))) || 1);
  const reach = [1.75, 0.78, 1.1];
  return (v) => {
    const centred = v.map((x, i) => x - mean[i]);
    return axes.map((axis, n) => Math.max(-1.15, Math.min(1.15, dot(centred, axis) / spread[n])) * reach[n]);
  };
}

const vertexCode = `
attribute vec3 cloud, from, to, offset;
attribute float tone;                // brightness
attribute vec4 traits;               // place on thread, size, delay, fact
attribute vec2 home;                 // place in the name on the home screen
uniform float time, formed, hotFact, heat, aspect, scale, lift, entered, awake, nameWidth;
uniform vec2 turn, pointer;
varying float light;
mat2 spin(float a) { return mat2(cos(a), -sin(a), sin(a), cos(a)); }
void main() {
  vec3 loose = cloud;
  loose.xz *= spin(time * 0.12 / (0.4 + length(cloud.xz)));
  loose.y += sin(time * 0.5 + traits.z * 20.0) * 0.05;

  vec3 swirl = offset;
  swirl.xz *= spin(time * 0.22);
  swirl.yz *= spin(0.75 + 0.5 * sin(traits.w * 2.4));    // each disc tilts its own way
  float hot = heat * (1.0 - step(0.5, abs(traits.w - hotFact)));
  float along = fract(traits.x + time * 0.03 * step(0.0001, traits.x));
  vec3 gap = to - from;
  float bend = sin(along * 3.1416) * 0.3;            // threads curve instead of running straight
  vec3 settled = mix(from, to, along) + swirl * (1.0 + hot * 0.45);
  settled.y += bend * sin(dot(gap, vec3(5.0, 7.0, 3.0)));
  settled.z += bend * cos(dot(gap, vec3(4.0, 3.0, 6.0)));

  float k = clamp(formed * 1.6 - traits.z * 0.6, 0.0, 1.0);
  k = k * k * (3.0 - 2.0 * k);
  vec3 p = mix(loose, settled, k);
  p.xz *= spin(turn.x);
  p.yz *= spin(turn.y);

  float depth = 4.6 - p.z;
  float fit = min(1.0, 0.36 + aspect * 0.4);         // shrinks the map on narrow screens
  float zoom = 2.3 * fit;
  vec2 map = vec2(p.x * zoom / aspect / depth, p.y * zoom / depth + lift);

  // On the home screen the dots sit in the letters and lean away from the pointer.
  vec2 name = home * nameWidth;
  name += 0.0012 * vec2(sin(time * 1.3 + traits.z * 40.0), cos(time * 1.1 + traits.z * 57.0));
  vec2 away = name - vec2(pointer.x * aspect, pointer.y);
  name += normalize(away + 0.0001) * 0.05 * exp(-dot(away, away) * 40.0);
  name.x /= aspect;

  float e = clamp(entered * 1.5 - traits.z * 0.5, 0.0, 1.0);
  e = e * e * (3.0 - 2.0 * e);
  gl_Position = vec4(mix(name, map, e), 0.0, 1.0);

  float haze = step(30.0, traits.y);
  float mapSize = traits.y * (1.0 + hot * 0.5) * 4.0 / depth * mix(1.0, fit, haze);
  gl_PointSize = scale * mix(1.7, mapSize, haze > 0.0 ? 1.0 : e);
  float mapLight = tone * mix(0.5, 1.0, k) * (1.0 + hot * 1.1 - heat * 0.55 * (1.0 - hot)) * clamp(1.9 - depth * 0.27, 0.2, 1.0);
  light = mix(0.6 * (1.0 - haze), mapLight, e) * awake;
}`;

const pixelCode = `
precision mediump float;
varying float light;
void main() {
  float d = length(gl_PointCoord - 0.5) * 2.0;
  float soft = max(0.0, 1.0 - d);
  gl_FragColor = vec4(vec3(light * soft * soft), 1.0);
}`;

const FLOATS = 19;       // numbers stored for each dot
const TRAIL = 90;        // dots in the spark, its tail and its link

export function createSky(canvas) {
  const gl = canvas.getContext("webgl", { antialias: false, alpha: false });
  if (!gl) return { works: false, spell() {}, enter() {}, setMap() {}, fly() {}, calm() {} };

  const program = gl.createProgram();
  for (const [type, code] of [[gl.VERTEX_SHADER, vertexCode], [gl.FRAGMENT_SHADER, pixelCode]]) {
    const shader = gl.createShader(type);
    gl.shaderSource(shader, code);
    gl.compileShader(shader);
    gl.attachShader(program, shader);
  }
  gl.linkProgram(program);
  gl.useProgram(program);
  gl.enable(gl.BLEND);
  gl.blendFunc(gl.ONE, gl.ONE);
  gl.clearColor(0.031, 0.031, 0.035, 1);

  const at = (name) => gl.getUniformLocation(program, name);
  const uniforms = Object.fromEntries(
    ["time", "formed", "hotFact", "heat", "aspect", "scale", "lift", "turn", "entered", "awake", "nameWidth", "pointer"].map((name) => [name, at(name)]));
  const dotBuffer = gl.createBuffer();
  const sparkBuffer = gl.createBuffer();
  const layout = [["cloud", 3], ["from", 3], ["to", 3], ["offset", 3], ["tone", 1], ["traits", 4], ["home", 2]];

  const count = innerWidth < 700 ? 18000 : 42000;
  const dots = new Float32Array(count * FLOATS);
  const spark = new Float32Array(TRAIL * FLOATS);
  const bell = () => (Math.random() + Math.random() + Math.random() - 1.5) / 1.5;

  // Before the model loads, the dots drift in one loose, shapeless disc.
  for (let i = 0; i < count; i++) {
    const angle = Math.random() * Math.PI * 2;
    const radius = 0.25 + 2.3 * Math.sqrt(Math.random());
    dots.set([Math.cos(angle) * radius, bell() * 0.5, Math.sin(angle) * radius], i * FLOATS);
    dots[i * FLOATS + 12] = 0.5;
    dots.set([0, 1 + Math.random() ** 6 * 3, Math.random(), -1], i * FLOATS + 13);
  }

  let project = null;
  let formedAt = Infinity;
  let enteredAt = Infinity;
  let spelledAt = Infinity;
  let flight = null;
  let hotFact = -1;
  let heat = 0;
  let heatGoal = 0;
  let calmed = 0;
  let calmGoal = 0;
  const pointer = { x: 0, y: -0.4 };
  const lean = { x: 0, y: -0.4 };
  const ramp = (now, from, length) => (still && from < Infinity ? 1 : Math.max(0, Math.min(1, (now - from) / length)));
  addEventListener("pointermove", (event) => {
    pointer.x = event.clientX / innerWidth - 0.5;
    pointer.y = event.clientY / innerHeight - 0.5;
  });

  function upload(buffer, data) {
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.bufferData(gl.ARRAY_BUFFER, data, gl.DYNAMIC_DRAW);
  }

  function drawDots(buffer, total) {
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    let start = 0;
    for (const [name, size] of layout) {
      const place = gl.getAttribLocation(program, name);
      gl.enableVertexAttribArray(place);
      gl.vertexAttribPointer(place, size, gl.FLOAT, false, FLOATS * 4, start * 4);
      start += size;
    }
    gl.drawArrays(gl.POINTS, 0, total);
  }

  // Moves the spark along its path, then draws the link to the matched question.
  function drawSpark(now) {
    const age = (now - flight.start) / 1000;
    const { begin, end, match } = flight;
    const path = (t) => {
      const k = 1 - (1 - Math.max(0, Math.min(1, t))) ** 3;
      const bend = Math.sin(k * Math.PI) * 0.5;
      return begin.map((b, n) => b + (end[n] - b) * k + (n === 1 ? bend : 0));
    };
    const fade = Math.max(0, 1 - Math.max(0, age - 4.5) / 1.5);
    for (let i = 0; i < TRAIL; i++) {
      let place = path(age / 1.1 - i * 0.006);
      let size = i === 0 ? 26 : 9 * (1 - i / TRAIL);
      let light = i === 0 ? 1 : 0.55 * (1 - i / TRAIL);
      if (age > 1.1 && i > 0 && match) {
        const reach = Math.min(1, (age - 1.1) / 0.45) * (i / TRAIL);
        place = end.map((e, n) => e + (match[n] - e) * reach);
        size = 7;
        light = 0.9;
      }
      const start = i * FLOATS;
      spark.set([...place, ...place, ...place, 0, 0, 0], start);
      spark.set([light * fade, 0, size, 0, -1, 0, 0], start + 12);
    }
    upload(sparkBuffer, spark);
    drawDots(sparkBuffer, TRAIL);
    if (age > 1.1 && match) heatGoal = age < 4.5 ? 1 : 0.25;
    if (age > 6) flight = null;
  }

  function draw(now) {
    const ratio = Math.min(devicePixelRatio, 2);
    const width = Math.round(innerWidth * ratio);
    const height = Math.round(innerHeight * ratio);
    if (canvas.width !== width || canvas.height !== height) {
      canvas.width = width;
      canvas.height = height;
      gl.viewport(0, 0, width, height);
    }
    lean.x += (pointer.x - lean.x) * 0.04;
    lean.y += (pointer.y - lean.y) * 0.04;
    heat += (heatGoal - heat) * 0.08;
    calmed += (calmGoal - calmed) * 0.04;

    const time = still ? 20 : now / 1000;
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.uniform1f(uniforms.time, time);
    gl.uniform1f(uniforms.formed, ramp(now, Math.max(formedAt, enteredAt - 1500), 2600));
    gl.uniform1f(uniforms.hotFact, hotFact);
    gl.uniform1f(uniforms.heat, heat);
    gl.uniform1f(uniforms.aspect, width / height);
    gl.uniform1f(uniforms.scale, ratio * Math.min(1.5, Math.max(1, innerHeight / 800)));
    gl.uniform1f(uniforms.lift, 0.4 * (1 - calmed));
    gl.uniform2f(uniforms.turn, Math.sin(time * 0.1) * 0.5 + lean.x * 0.7, 0.28 + lean.y * 0.4);
    gl.uniform1f(uniforms.entered, ramp(now, enteredAt, 2400));
    gl.uniform1f(uniforms.awake, ramp(now, spelledAt, 1200));
    gl.uniform1f(uniforms.nameWidth, Math.min(0.62, (width / height) * 0.78));
    gl.uniform2f(uniforms.pointer, lean.x * 2, -lean.y * 2);
    drawDots(dotBuffer, count);
    if (flight) drawSpark(now);
    requestAnimationFrame(draw);
  }

  upload(dotBuffer, dots);
  requestAnimationFrame(draw);

  return {
    works: true,
    // Places the dots inside the letters of `name`.
    spell(name, font) {
      const paper = document.createElement("canvas");
      paper.width = 1600;
      paper.height = 400;
      const pen = paper.getContext("2d", { willReadFrequently: true });
      pen.font = font;
      pen.textAlign = "center";
      pen.textBaseline = "middle";
      pen.fillText(name, 800, 200);
      const half = pen.measureText(name).width / 2;
      const pixels = pen.getImageData(0, 0, 1600, 400).data;
      const inside = [];
      for (let y = 0; y < 400; y++) {
        for (let x = 0; x < 1600; x++) {
          if (pixels[(y * 1600 + x) * 4 + 3] > 128) inside.push([(x - 800) / half, (200 - y) / half]);
        }
      }
      for (let i = 0; i < count; i++) {
        const [x, y] = inside[Math.floor(Math.random() * inside.length)];
        dots.set([x + Math.random() / half, y + Math.random() / half], i * FLOATS + 17);
      }
      upload(dotBuffer, dots);
      spelledAt = performance.now();
    },
    // Lets the name fall apart and become the map.
    enter() {
      enteredAt = performance.now();
    },
    // Gathers the dots into clusters. `known` holds { numbers, fact } for every question.
    setMap(known) {
      project = findProjection(known.map((item) => Array.from(item.numbers)));
      const places = known.map((item) => project(Array.from(item.numbers)));
      // For each question, the four closest others. Threads of dots flow between them.
      const nearest = places.map((a, i) => {
        const gaps = places.map((b, j) => [Math.hypot(...a.map((x, n) => x - b[n])), j]);
        return gaps.filter(([, j]) => j !== i).sort((one, two) => one[0] - two[0]).slice(0, 4).map(([, j]) => j);
      });
      for (let i = 0; i < count; i++) {
        const home = i % known.length;
        const kind = i < known.length * 26 ? "haze" : Math.random() < 0.5 ? "thread" : "star";
        const others = nearest[home];
        const end = kind === "thread" ? others[Math.floor(Math.random() ** 1.6 * others.length)] : home;
        // Stars sit in flat spiral discs, haze glows softly behind them.
        const arm = Math.random() ** 1.7;
        const angle = arm * 7 + (i % 3) * 2.09 + bell() * (0.6 + 3 * (1 - arm) ** 6);
        const offset = kind === "star"
          ? [Math.cos(angle) * arm * 0.48, bell() * 0.04, Math.sin(angle) * arm * 0.48]
          : [bell(), bell() * 0.5, bell()].map((x) => x * (kind === "haze" ? 0.4 : 0.05));
        const light = kind === "haze" ? 0.006 : kind === "thread" ? 0.42 : 0.6 - arm * 0.25;
        const start = i * FLOATS;
        dots.set([...places[home], ...places[end], ...offset], start + 3);
        dots[start + 12] = light;
        dots[start + 13] = kind === "thread" ? 0.001 + Math.random() * 0.998 : 0;
        if (kind === "haze") dots[start + 14] = 60 + Math.random() * 110;
        dots[start + 16] = kind === "thread" ? -1 : known[home].fact;
      }
      upload(dotBuffer, dots);
      formedAt = performance.now();
    },
    // Sends a spark to where `numbers` lands. `match` is the known question it matched, or null.
    fly(numbers, match) {
      if (!project) return;
      heatGoal = 0;
      hotFact = match ? match.fact : -1;
      if (still) {
        heatGoal = match ? 1 : 0;
        return;
      }
      flight = {
        start: performance.now(),
        begin: [0, -2.2, 1.6],
        end: project(Array.from(numbers)),
        match: match && project(Array.from(match.numbers)),
      };
    },
    // Moves the map to the centre once the chat has started.
    calm() {
      calmGoal = 1;
    },
  };
}
