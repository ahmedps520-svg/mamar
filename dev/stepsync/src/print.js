// Draws everything as a two-ink print: flat inks that darken each other where
// they overlap, and pictures turned into printed dots.
const pictures = import.meta.glob("../media/prints/*.png", {
  query: "?url",
  import: "default",
  eager: true,
});
export const pictureUrl = (name) => pictures[`../media/prints/${name}.png`];

export const KIND = {
  box: 0, // filled, `radius`
  frame: 1, // an outline, `extra` is its width
  hold: 2, // stripes above a solid foot of `extra` points
  sole: 3, // a footprint, `extra` 1 mirrors it
  shoe: 4, // a sneaker from above in printed dots, `extra` 1 mirrors it
  disc: 5,
  hatch: 6, // diagonal lines
};
const STRIDE = 16; // floats per shape

const shared = `#version 300 es
precision highp float;
uniform vec2 size; uniform float density;
const float PI = 3.14159265;
float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
}
// How much ink a dark spot gets from a screen of round dots, 45 degrees.
float dots(vec2 at, float dark) {
  const float pitch = 3.9;
  vec2 q = vec2(at.x + at.y, at.y - at.x) * .70710678 / pitch;
  float t = (cos(2. * PI * q.x) + cos(2. * PI * q.y)) * .25 + .5;
  float soft = .36 / density;
  return dark < .05 ? 0. : smoothstep(-soft, soft, dark * 1.08 - 1.02 + t);
}
// Ink never covers paper perfectly.
float worn(vec2 at) { return 1. - .55 * smoothstep(.80, .93, noise(at * 1.9)) * smoothstep(.45, .8, noise(at * .11 + 7.)); }
`;
const floorVertex = `#version 300 es
void main() { gl_Position = vec4(vec2(gl_VertexID & 1, gl_VertexID >> 1) * 4. - 1., 0, 1); }`;
const floorFragment =
  shared +
  `
uniform vec3 paper, ink, left, right;
uniform float pattern, tone, scroll, middle;
uniform float filming, gain;
uniform vec2 glow;
uniform vec4 fade; // the picture comes in from x to y and goes from z to w
uniform vec4 place; // where the camera picture lies: x, y, width, height
uniform float flip;
uniform sampler2D camera, mean;
out vec4 color;

float line(float d, float w) { return smoothstep(w + .5 / density, w - .5 / density, abs(d)); }
float floorPattern(vec2 p) {
  float y = p.y - scroll, x = p.x - middle;
  if (pattern < .5) { // crosswalk: worn stripes across
    float k = mod(y, 150.);
    return step(k, 64.) * (.55 + .45 * step(.34, noise(vec2(x, y) * .16)));
  }
  if (pattern < 1.5) { // boardwalk: planks with nails
    float row = floor(y / 74.), o = hash(vec2(row, 3.)) * 200.;
    float seam = line(mod(x + o, 236.) - 118., .9);
    vec2 nail = vec2(abs(mod(x + o, 236.) - 118.) - 8., abs(mod(y, 74.) - 37.) - 22.);
    return max(max(line(mod(y, 74.), 1.1), seam), smoothstep(2.1, 1.3, length(nail)));
  }
  if (pattern < 2.5) { // ice: scratches of skates
    float v = 0.;
    for (float i = 0.; i < 5.; i++) {
      vec2 c = vec2((hash(vec2(i, 1.)) - .5) * 900., mod(hash(vec2(i, 2.)) * 1300. + scroll, 1300.) - 230.);
      v = max(v, line(length(p - vec2(middle, 0.) - c) - 190. - 90. * i, .8) * step(.3, noise(p * .012 + i * 9.)));
    }
    return v;
  }
  if (pattern < 3.5) { // meadow: blades of grass
    vec2 c = floor(vec2(x, y) / 46.), q = mod(vec2(x, y), 46.) - 23.;
    q -= (vec2(hash(c), hash(c + 7.)) - .5) * 24.;
    float v = 0.;
    for (float i = -1.; i < 2.; i++) v = max(v, line(q.x - i * (4. + .05 * (12. - q.y) * (12. - q.y) * .5), 1.) * step(-8., q.y) * step(q.y, 9.));
    return v * step(.35, hash(c + 3.));
  }
  if (pattern < 4.5) // desert: ripples in the sand
    return line(mod(y + 15. * sin(x * .018 + y * .004) + 7. * sin(x * .05 + 1.), 34.) - 17., 1. + .7 * noise(vec2(x, y) * .03));
  if (pattern < 5.5) { // moon: craters
    vec2 c = floor(vec2(x, y) / 104.); float v = 0.;
    for (float i = 0.; i < 4.; i++) {
      vec2 k = c + vec2(mod(i, 2.), floor(i / 2.)) - .5; k = floor(k);
      vec2 q = vec2(x, y) - (k + .5 + (vec2(hash(k), hash(k + 5.)) - .5) * .7) * 104.;
      float r = 9. + 26. * hash(k + 11.), d = length(q);
      v = max(v, line(d - r, .9)); v = max(v, line(d - r * .72, .7) * step(0., q.y - q.x * .4));
    }
    return v;
  }
  if (pattern < 6.5) { // volcano: cracked basalt
    vec2 q = vec2(x, y) / 62., c = floor(q); float a = 9., b = 9.;
    for (float j = -1.; j < 2.; j++) for (float i = -1.; i < 2.; i++) {
      vec2 k = c + vec2(i, j), o = k + vec2(hash(k), hash(k + 9.)); float d = length(q - o);
      if (d < a) { b = a; a = d; } else if (d < b) b = d;
    }
    return smoothstep(.045, .02, b - a);
  }
  vec2 c = floor(vec2(x, y) / 78.); // dance floor: checkers
  return mod(c.x + c.y, 2.);
}
float luma(vec2 uv) { return dot(texture(camera, uv).rgb, vec3(.299, .587, .114)); }
void main() {
  vec2 at = vec2(gl_FragCoord.x, size.y * density - gl_FragCoord.y) / density;
  vec3 c = paper * (1. + .018 * (noise(at * 1.1) - .5) + .012 * (noise(at * .35) - .5));
  if (tone > 0.) c *= mix(vec3(1), paper * .93, floorPattern(at) * tone);
  if (filming > 0.) {
    vec2 uv = (at - place.xy) / place.zw, px = 1.4 / place.zw;
    vec2 border = smoothstep(vec2(0), vec2(.09, .05), uv) * smoothstep(vec2(0), vec2(.09, .05), 1. - uv);
    float seen = border.x * border.y * filming * smoothstep(fade.x, fade.y, at.y) * smoothstep(fade.w, fade.z, at.y);
    if (flip > .5) uv.x = 1. - uv.x;
    uv = clamp(uv, 0., 1.);
    float y = luma(uv), d = (y - texture(mean, uv).r) * gain;
    vec2 g = vec2(luma(uv + vec2(px.x, 0)) - luma(uv - vec2(px.x, 0)), luma(uv + vec2(0, px.y)) - luma(uv - vec2(0, px.y)));
    float dark = clamp(-d * 1.35 - .10, 0., 1.);
    dark = max(dark, clamp(d * .8 - .22, 0., .30));
    dark = max(dark, clamp(length(g) * gain * 1.9 - .36, 0., .8));
    float side = smoothstep(-6., 6., at.x - middle);
    vec3 own = mix(left, right, side) * .82;
    vec3 use = mix(ink, own, mix(glow.x, glow.y, side));
    c *= mix(vec3(1), use, dots(at, dark) * seen * worn(at));
  }
  color = vec4(c, 1);
}`;
const shapeVertex = `#version 300 es
layout(location=0) in vec4 box;   // middle and half size
layout(location=1) in vec4 tint;  // color and strength
layout(location=2) in vec4 more;  // kind, radius, turn, extra
layout(location=3) in vec4 rest;  // picture, top edge, top fade, bottom fade
uniform vec2 size;
out vec2 local; flat out vec4 half_; flat out vec4 color_; flat out vec4 more_; flat out vec4 rest_;
void main() {
  vec2 corner = vec2(gl_VertexID & 1, gl_VertexID >> 1) * 2. - 1.;
  local = corner * (box.zw + 1.5);
  float c = cos(more.z), s = sin(more.z);
  vec2 p = box.xy + vec2(local.x * c - local.y * s, local.x * s + local.y * c);
  half_ = box; color_ = tint; more_ = more; rest_ = rest;
  gl_Position = vec4(p / size * 2. - 1., 0, 1); gl_Position.y *= -1.;
}`;
const shapeFragment =
  shared +
  `
uniform vec3 ink;
uniform float solid; // 1 paints over what is below instead of darkening it
uniform mediump sampler2DArray soles, shoes;
in vec2 local; flat in vec4 half_; flat in vec4 color_; flat in vec4 more_; flat in vec4 rest_;
out vec4 color;
float rounded(vec2 p, vec2 b, float r) { vec2 q = abs(p) - b + r; return length(max(q, 0.)) + min(max(q.x, q.y), 0.) - r; }
float fill(float d) { return clamp(.5 - d * density, 0., 1.); }
void main() {
  vec2 at = vec2(gl_FragCoord.x, size.y * density - gl_FragCoord.y) / density, b = half_.zw;
  if (at.y < rest_.y) discard;
  float enter = rest_.z > 0. ? smoothstep(rest_.z, rest_.z + 70., at.y) : 1.;
  float kind = more_.x, extra = more_.w, cover = 0.;
  if (kind == 3. || kind == 4.) {
    vec2 uv = local / b * .5 + .5;
    if (extra > .5) uv.x = 1. - uv.x;
    if (uv.x < 0. || uv.y < 0. || uv.x > 1. || uv.y > 1.) discard;
    if (kind == 3.) cover = texture(soles, vec3(uv, rest_.x)).a;
    else {
      vec4 t = texture(shoes, vec3(uv, rest_.x));
      if (solid > .5) { color = vec4(color_.rgb, 1) * smoothstep(.35, .65, t.a) * color_.a; return; }
      // The color sits a little beside the dots, as in a real print.
      vec4 o = texture(shoes, vec3(uv + vec2(.012, -.006), rest_.x));
      float dark = t.a < .5 ? 0. : clamp(1.06 - t.r * 1.12, 0., 1.);
      float k = dots(at, dark) * smoothstep(.35, .65, t.a) * color_.a;
      vec3 c = mix(vec3(1), color_.rgb, o.g * o.a * color_.a);
      color = vec4(c * mix(vec3(1), ink, k), 1);
      return;
    }
  } else if (kind == 5.) cover = fill(length(local) - b.x);
  else {
    float d = rounded(local, b, min(more_.y, min(b.x, b.y)));
    cover = fill(d);
    if (kind == 1.) cover -= fill(d + extra);
    if (kind == 2.) {
      float up = b.y - local.y - extra; // above the solid foot
      cover *= 1. - step(0., up) * clamp(.5 - (abs(mod(up, 18.) - 1.6) - 1.6) * density, 0., 1.);
    }
    if (kind == 6.) cover *= clamp(.5 - (abs(mod((at.x + local.y) * .7071, 11.) - 5.5) - extra) * density, 0., 1.);
  }
  if (solid > .5) { color = vec4(color_.rgb, 1) * cover * color_.a; return; }
  cover *= color_.a * enter * worn(local + half_.xy * .37 + 40.);
  if (rest_.w > 0.) cover *= smoothstep(rest_.w, rest_.w - 120., at.y);
  color = vec4(mix(vec3(1), color_.rgb, cover), 1);
}`;

export class Print {
  constructor(canvas) {
    this.canvas = canvas;
    const gl = (this.gl = canvas.getContext("webgl2", {
      alpha: false,
      antialias: false,
      powerPreference: "high-performance",
    }));
    if (!gl) throw new Error("This browser cannot draw the game.");
    canvas.addEventListener("webglcontextlost", (e) => e.preventDefault());
    canvas.addEventListener("webglcontextrestored", () => this.build());
    this.list = new Float32Array(STRIDE * 64);
    this.count = 0;
    this.images = new Map();
    this.build();
  }
  build() {
    const gl = this.gl;
    const program = (vertex, fragment) => {
      const p = gl.createProgram();
      for (const [type, text] of [
        [gl.VERTEX_SHADER, vertex],
        [gl.FRAGMENT_SHADER, fragment],
      ]) {
        const s = gl.createShader(type);
        gl.shaderSource(s, text);
        gl.compileShader(s);
        if (!gl.getShaderParameter(s, gl.COMPILE_STATUS) && !gl.isContextLost())
          throw new Error(gl.getShaderInfoLog(s));
        gl.attachShader(p, s);
      }
      gl.linkProgram(p);
      const at = {};
      for (let i = 0; i < gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i++) {
        const { name } = gl.getActiveUniform(p, i);
        at[name] = gl.getUniformLocation(p, name);
      }
      return { p, at };
    };
    this.floor = program(floorVertex, floorFragment);
    this.shapes = program(shapeVertex, shapeFragment);
    this.empty = gl.createVertexArray();
    this.array = gl.createVertexArray();
    this.buffer = gl.createBuffer();
    gl.bindVertexArray(this.array);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.buffer);
    for (let i = 0; i < 4; i++) {
      gl.enableVertexAttribArray(i);
      gl.vertexAttribPointer(i, 4, gl.FLOAT, false, STRIDE * 4, i * 16);
      gl.vertexAttribDivisor(i, 1);
    }
    const flat = () => {
      const t = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, t);
      for (const [k, v] of [
        [gl.TEXTURE_MIN_FILTER, gl.LINEAR],
        [gl.TEXTURE_MAG_FILTER, gl.LINEAR],
        [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE],
        [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE],
      ])
        gl.texParameteri(gl.TEXTURE_2D, k, v);
      return t;
    };
    this.camera = flat();
    this.mean = flat();
    const layers = (w, h) => {
      const t = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D_ARRAY, t);
      gl.texStorage3D(gl.TEXTURE_2D_ARRAY, 8, gl.RGBA8, w, h, 8);
      gl.texParameteri(
        gl.TEXTURE_2D_ARRAY,
        gl.TEXTURE_MIN_FILTER,
        gl.LINEAR_MIPMAP_LINEAR,
      );
      gl.texParameteri(
        gl.TEXTURE_2D_ARRAY,
        gl.TEXTURE_WRAP_S,
        gl.CLAMP_TO_EDGE,
      );
      gl.texParameteri(
        gl.TEXTURE_2D_ARRAY,
        gl.TEXTURE_WRAP_T,
        gl.CLAMP_TO_EDGE,
      );
      return t;
    };
    this.soles = layers(200, 520);
    this.shoes = layers(240, 480);
    const known = [...this.images.values()];
    this.images.clear();
    for (const i of known) this.place(i);
  }
  // Loads a picture into the graphics chip. Returns its place there, or -1
  // while it is on its way.
  picture(name) {
    const known = this.images.get(name);
    if (known) return known.ready ? known.layer : -1;
    const kind = name.split("-")[0];
    const layer = [...this.images.values()].filter(
      (i) => i.kind === kind,
    ).length;
    const entry = { name, kind, layer: layer % 8, ready: false };
    this.images.set(name, entry);
    const image = (entry.image = new Image());
    image.onload = () => this.place(entry);
    image.onerror = () => setTimeout(() => this.images.delete(name), 4000);
    image.src = pictureUrl(name);
    return -1;
  }
  place(entry) {
    this.images.set(entry.name, entry);
    if (!entry.image.naturalWidth) return;
    const gl = this.gl;
    gl.bindTexture(
      gl.TEXTURE_2D_ARRAY,
      entry.kind === "sole" ? this.soles : this.shoes,
    );
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
    gl.texSubImage3D(
      gl.TEXTURE_2D_ARRAY,
      0,
      0,
      0,
      entry.layer,
      entry.image.naturalWidth,
      entry.image.naturalHeight,
      1,
      gl.RGBA,
      gl.UNSIGNED_BYTE,
      entry.image,
    );
    gl.generateMipmap(gl.TEXTURE_2D_ARRAY);
    entry.ready = true;
  }

  // Starts a picture. Everything is in points from the top left.
  begin(width, height, density) {
    const { canvas } = this;
    const w = Math.round(width * density),
      h = Math.round(height * density);
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
    }
    Object.assign(this, { width, height, density, count: 0, cuts: [0] });
  }
  // Shapes darken what is below them. Between two calls of this they cover it.
  cover() {
    this.cuts.push(this.count);
  }
  add(kind, x, y, w, h, color, alpha, more = {}) {
    if (alpha <= 0.004 || w <= 0 || h <= 0) return;
    if (y + h < 0 || y - h > this.height) return;
    const {
      radius = 0,
      turn = 0,
      extra = 0,
      layer = 0,
      top = -1, // nothing is drawn above
      enter = 0, // fades in below
      low = 0, // gone at this line
    } = more;
    if (layer < 0) return;
    const at = this.count++ * STRIDE;
    if (at + STRIDE > this.list.length) {
      const bigger = new Float32Array(this.list.length * 2);
      bigger.set(this.list);
      this.list = bigger;
    }
    this.list.set(
      [
        x,
        y,
        w,
        h,
        ...color,
        alpha,
        kind,
        radius,
        turn,
        extra,
        layer,
        top,
        enter,
        low,
      ],
      at,
    );
  }
  // `film` is the camera picture, see scene.js.
  end({
    paper,
    ink,
    left,
    right,
    pattern = 0,
    tone = 0,
    scroll = 0,
    middle = this.width / 2,
    film,
  }) {
    const gl = this.gl;
    if (gl.isContextLost()) return;
    gl.viewport(0, 0, this.canvas.width, this.canvas.height);
    const { p, at } = this.floor;
    gl.useProgram(p);
    gl.disable(gl.BLEND);
    gl.uniform2f(at.size, this.width, this.height);
    gl.uniform1f(at.density, this.density);
    gl.uniform3fv(at.paper, paper);
    gl.uniform3fv(at.ink, ink);
    gl.uniform3fv(at.left, left);
    gl.uniform3fv(at.right, right);
    gl.uniform1f(at.pattern, pattern);
    gl.uniform1f(at.tone, tone);
    gl.uniform1f(at.scroll, scroll);
    gl.uniform1f(at.middle, middle);
    gl.uniform1f(at.filming, film ? film.strength : 0);
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.camera);
    if (film) {
      if (film.fresh)
        gl.texImage2D(
          gl.TEXTURE_2D,
          0,
          gl.RGBA,
          gl.RGBA,
          gl.UNSIGNED_BYTE,
          film.source,
        );
      gl.uniform1f(at.gain, film.gain);
      gl.uniform2f(at.glow, ...film.glow);
      gl.uniform4f(at.fade, ...film.fade);
      gl.uniform4f(at.place, ...film.place);
      gl.uniform1f(at.flip, film.flip ? 1 : 0);
    }
    gl.uniform1i(at.camera, 0);
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, this.mean);
    if (film?.fresh)
      gl.texImage2D(
        gl.TEXTURE_2D,
        0,
        gl.R8,
        film.mean.columns,
        film.mean.rows,
        0,
        gl.RED,
        gl.UNSIGNED_BYTE,
        film.mean.data,
      );
    gl.uniform1i(at.mean, 1);
    gl.bindVertexArray(this.empty);
    gl.drawArrays(gl.TRIANGLES, 0, 3);

    if (!this.count) return;
    gl.useProgram(this.shapes.p);
    gl.enable(gl.BLEND);
    gl.uniform2f(this.shapes.at.size, this.width, this.height);
    gl.uniform1f(this.shapes.at.density, this.density);
    gl.uniform3fv(this.shapes.at.ink, ink);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D_ARRAY, this.soles);
    gl.uniform1i(this.shapes.at.soles, 0);
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D_ARRAY, this.shoes);
    gl.uniform1i(this.shapes.at.shoes, 1);
    gl.bindVertexArray(this.array);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.buffer);
    gl.bufferData(
      gl.ARRAY_BUFFER,
      this.list.subarray(0, this.count * STRIDE),
      gl.DYNAMIC_DRAW,
    );
    this.cuts.forEach((from, i) => {
      const n = (this.cuts[i + 1] ?? this.count) - from;
      if (!n) return;
      if (i % 2) gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      else gl.blendFunc(gl.DST_COLOR, gl.ZERO);
      gl.uniform1f(this.shapes.at.solid, i % 2);
      for (let k = 0; k < 4; k++)
        gl.vertexAttribPointer(
          k,
          4,
          gl.FLOAT,
          false,
          STRIDE * 4,
          from * STRIDE * 4 + k * 16,
        );
      gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, n);
    });
  }
}
