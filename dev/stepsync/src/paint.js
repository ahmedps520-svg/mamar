// Draws the pieces of street.js into a small picture, adds glow to everything
// that is light, and shows it with large square pixels.
import { rgb } from "./street.js";

const vertex = `#version 300 es
layout(location=0) in vec3 corner;
layout(location=1) in vec2 spot;
layout(location=2) in vec4 color;
layout(location=3) in vec4 more;
uniform vec4 eye;   // width, height, horizon, unit
uniform float high, mirror;
out vec3 at; out vec2 uv; flat out vec4 tint; flat out vec4 fx;
void main() {
  at = corner; at.y *= mirror;
  uv = spot; tint = color; fx = more;
  float z = corner.z, near = .25, far = 40.;
  gl_Position = vec4(at.x * eye.w * 2. / eye.x,
    (at.y - high) * eye.w * 2. / eye.y + (1. - 2. * eye.z / eye.y) * z,
    z * (far + near) / (far - near) - 2. * far * near / (far - near), z);
}`;
const fragment = `#version 300 es
precision highp float;
uniform sampler2D kit, wear, camera;
uniform vec3 fog, road0, road1, road2, pave, trim, leftInk, rightInk;
uniform vec4 eye; uniform vec2 glow;
uniform float mirror, scroll, pattern, covers, gain, pulse, middle, fadeFrom, fadeTo, plus;
in vec3 at; in vec2 uv; flat in vec4 tint; flat in vec4 fx;
layout(location=0) out vec4 color; layout(location=1) out vec4 shine;
float hash(vec2 p) { vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float noise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y); }
float bayer(vec2 p) { ivec2 q = ivec2(p) & 3; int k = q.x ^ q.y; return (float(((k & 1) << 3) | ((q.y & 1) << 2) | (k & 2) | ((q.y & 2) >> 1)) + .5) / 16.; }
// Paint has full alpha, light a little less.
vec4 one(sampler2D t, vec2 p) { return texelFetch(t, ivec2(floor(p)), 0); }
vec4 take(sampler2D t, out float light) {
  vec2 a = dFdx(uv), b = dFdy(uv), d = dot(a, a) > dot(b, b) ? a : b;
  if (length(d) < 1.35) { vec4 c = one(t, uv); light = c.a > .6 && c.a < .9 ? 1. : 0.; return vec4(c.rgb, c.a > .5 ? 1. : 0.); }
  vec3 sum = vec3(0); float n = 0.; light = 0.;
  for (int i = 0; i < 6; i++) { vec4 c = one(t, uv + d * (float(i) - 2.5) / 6.); if (c.a > .5) { sum += c.rgb; n += 1.; if (c.a < .9) light += 1.; } }
  light /= max(n, 1.); return vec4(sum / max(n, 1.), n > 2.5 ? 1. : 0.);
}
vec3 ground(out float light) {
  light = 0.;
  vec2 p = vec2(at.x, at.z + scroll); float fine = smoothstep(8., 2.5, at.z);
  float grain = hash(floor(p * vec2(34., 26.)));
  vec3 c = mix(road0, road1, step(.55, noise(floor(p * vec2(20., 14.)) * .14)));
  c *= 1. + (grain > .93 ? .22 : grain < .07 ? -.18 : 0.) * fine;
  float dash = step(abs(p.x), .014) * step(fract(p.y * 1.25), .5);
  if (pattern < .5) {
    float zebra = step(mod(p.y, 9.6), .62) * step(fract(p.x * 4.5 + .25), .5) * step(abs(p.x), .96);
    c = mix(c, road2 * 1.25, zebra * .62); c = mix(c, road2, dash * .9);
  } else if (pattern < 1.5) {
    float row = floor(p.x * 7.), seam = fract(p.y * .8 + hash(vec2(row, 2.)));
    c = mix(road0, road1, hash(vec2(row, floor(p.y * .8 + hash(vec2(row, 2.)))))); 
    if (fract(p.x * 7.) < .09 || seam < .015) c *= 1. - .5 * fine;
    c = mix(c, road2, dash * .7);
  } else if (pattern < 2.5) {
    float s = noise(vec2(p.x * 9. + p.y * 3., p.y * 2. - p.x * 4.)); c = mix(c, road2, step(.48, s) * step(s, .505) * fine * .8); c = mix(c, road2, dash * .8);
  } else if (pattern < 3.5) {
    vec2 g = vec2(p.x * 3.5, p.y * 2.6); g.x += mod(floor(g.y), 2.) * .5; vec2 f = fract(g);
    c = mix(road0, road1, hash(floor(g))); if (f.x < .05 || f.y < .07) c *= 1. - .35 * fine; else if (f.x < .1 || f.y < .13) c = mix(c, road2, .35 * fine);
  } else if (pattern < 4.5) {
    c = mix(c, road2, step(.62, noise(p * vec2(5., 2.))) * .25); c = mix(c, vec3(1., .82, .35), step(abs(abs(p.x) - .02), .009) * .85);
  } else if (pattern < 5.5) {
    vec2 f = fract(vec2(p.x * 2., p.y * 1.25)); if (f.x < .03 || f.y < .03) c *= .6; else if (f.x < .05 || f.y < .05) c = mix(c, road2, .5);
    if (length((fract(vec2(p.x * 2. + .5, p.y * 1.25 + .5)) - .5) * vec2(.5, .8)) < .035) { c = mix(c, vec3(.5, 1., 1.), fine); light = .8 * fine; }
  } else if (pattern < 6.5) {
    vec2 g = p * vec2(4., 3.), i = floor(g), f = fract(g); float m1 = 9., m2 = 9.;
    for (int y = -1; y < 2; y++) for (int x = -1; x < 2; x++) { vec2 o = vec2(x, y), r = o + vec2(hash(i + o), hash(i + o + 7.3)) - f; float d = dot(r, r); if (d < m1) { m2 = m1; m1 = d; } else m2 = min(m2, d); }
    float crack = sqrt(m2) - sqrt(m1); if (crack < .07) { c = mix(c, mix(vec3(1., .75, .2), vec3(1., .3, .05), crack / .07), .6 + .4 * fine); light = .75 + .25 * pulse; } else if (crack < .14) c *= 1.5;
  } else {
    vec2 g = vec2(p.x * 2.5, p.y * 1.8), f = fract(g); float on = hash(floor(g) + floor(scroll * .6));
    vec3 hue = on < .33 ? vec3(1., .2, .6) : on < .66 ? vec3(.2, .85, 1.) : vec3(.55, .25, 1.);
    float lit = step(.45, hash(floor(g) * 1.7 + floor(scroll * .9))); c = mix(road1, hue, lit * (.34 + .3 * pulse)); light = lit * (.2 + .35 * pulse);
    if (f.x < .05 || f.y < .05) { c = road1 * .7; light = 0.; }
  }
  if (abs(abs(p.x) - .985) < .012) { c = mix(c, road2 * 1.3, .8); }
  return c;
}
void main() {
  float kind = fx.x, light = fx.y, alpha = tint.a, add = plus; vec3 c = tint.rgb;
  if (kind < .5 || kind > 9.5) {
    float l; vec4 t = kind < .5 ? take(kit, l) : take(wear, l);
    if (t.a < .5) discard;
    c *= t.rgb; light = max(light, l * (.85 + .5 * pulse));
  } else if (kind < 1.5) {
  } else if (kind < 2.5) {
    c = ground(light); float wet = noise(vec2(at.x * 2.2, (at.z + scroll) * .9));
    alpha = clamp(covers + (wet > .52 ? .1 : -.07), 0., 1.);
  } else if (kind < 3.5) {
    vec2 g = vec2(at.x * 6., (at.z + scroll) * 5.), f = fract(g); c = pave * (hash(floor(g)) > .5 ? 1.35 : 1.15); if (f.x < .08 || f.y < .1) c = pave * .7;
    alpha = min(1., covers + .1);
  } else if (kind < 4.5) {
    float s = step(fract((at.z + scroll) * 2.), .5); c = uv.x < .5 ? mix(vec3(.96, .95, 1.), leftInk, s) : mix(vec3(.96, .95, 1.), rightInk, s); light = .35;
  } else if (kind < 5.5) { // fire
    float t = fx.z; vec2 p = vec2(uv.x, 1. - uv.y); // y from the feet up
    float n = noise(vec2(p.x * 5., p.y * 5. - t * 5.5)) * .6 + noise(vec2(p.x * 11. + 3., p.y * 10. - t * 9.)) * .4;
    float body = 1. - abs(p.x) * (1.05 + .9 * p.y), v = body + (n - .5) * 1.15 - p.y * .62;
    v *= smoothstep(0., .1, p.y) * (1. - smoothstep(.5, 1., p.y)); float b = bayer(gl_FragCoord.xy) * .1;
    if (v + b < .22) discard;
    c = v + b > .62 ? vec3(1., .97, .78) : v + b > .46 ? mix(tint.rgb, vec3(1., .95, .5), .55) : v + b > .32 ? tint.rgb : tint.rgb * vec3(.85, .4, .45);
    alpha *= v + b > .32 ? .95 : .6; light = v + b > .46 ? 1. : .7;
  } else if (kind < 6.5) { float r = length(uv); alpha *= pow(max(0., 1. - r), 1.6); alpha = floor(alpha * 8. + bayer(gl_FragCoord.xy)) / 8.; add = 1.; }
  else if (kind < 7.5) { // the camera
    c = texture(camera, uv).rgb; float y = dot(c, vec3(.299, .587, .114));
    c = mix(vec3(y), c, 1.25) * gain; c = clamp((c - .5) * 1.12 + .5, 0., 1.);
    float side = gl_FragCoord.x < middle ? 0. : 1.; vec3 own = mix(leftInk, rightInk, side);
    c = mix(c, c * .55 + own * .55, .5 * mix(glow.x, glow.y, side));
    c = mix(c, c * (fog * .7 + .42) * 1.25, .5);
    float s = smoothstep(fadeFrom, fadeTo, eye.y - gl_FragCoord.y); alpha *= step(bayer(gl_FragCoord.xy), s * 1.02); light = .05;
  } else if (kind < 8.5) { float r = length(uv), w = .2 * (1. - fx.z) + .03; if (abs(r - .84) > w * .5) discard; add = 1.; }
  else { // rays
    float r = length(uv); if (r > 1.) discard; float a = atan(uv.y, uv.x) + fx.z * .35;
    float ray = step(.5, fract(a * 9. / 6.2832)); alpha *= ray * (1. - r) * 1.1; alpha = floor(alpha * 10. + bayer(gl_FragCoord.xy)) / 10.; if (alpha <= 0.) discard; add = 1.;
  }
  if (fx.z < 0. && bayer(gl_FragCoord.xy) < -fx.z) discard; // dissolves
  if (kind != 5. && kind != 9. && kind != 8.) c = mix(c, vec3(1.), clamp(fx.z, 0., 1.));
  float far = fx.w * smoothstep(3.2, 14., at.z) * .82; c = mix(c, fog, far); light *= 1. - far * .6;
  if (mirror < 0.) { c = mix(c * .9, road1, smoothstep(0., 2.3, -at.y) * .85); light *= .5; }
  color = vec4(c * alpha, add > .5 ? 0. : alpha);
  shine = vec4(c * light * alpha, add > .5 ? 0. : alpha);
}`;
const plane = `#version 300 es
out vec2 uv;
void main() { vec2 p = vec2(gl_VertexID & 1, gl_VertexID >> 1) * 2.; uv = p; gl_Position = vec4(p * 2. - 1., 0, 1); }`;
const blur = `#version 300 es
precision highp float; uniform sampler2D from; uniform vec2 step_; in vec2 uv; out vec4 color;
void main() { vec4 c = texture(from, uv) * .2; c += (texture(from, uv + step_) + texture(from, uv - step_)) * .17; c += (texture(from, uv + step_ * 2.1) + texture(from, uv - step_ * 2.1)) * .12; c += (texture(from, uv + step_ * 3.4) + texture(from, uv - step_ * 3.4)) * .075; c += (texture(from, uv + step_ * 4.8) + texture(from, uv - step_ * 4.8)) * .035; color = c; }`;
const final = `#version 300 es
precision highp float; uniform sampler2D from, near_, wide; uniform vec2 low; uniform vec3 veilInk, hole; uniform float scale, veil, dim, rage; out vec4 color;
float bayer(ivec2 q) { q &= 3; int k = q.x ^ q.y; return (float(((k & 1) << 3) | ((q.y & 1) << 2) | (k & 2) | ((q.y & 2) >> 1)) + .5) / 16.; }
void main() {
  ivec2 p = ivec2(gl_FragCoord.xy / scale); vec2 uv = (vec2(p) + .5) / low; float b = bayer(p);
  vec3 c = texelFetch(from, p, 0).rgb + texture(near_, uv).rgb * .55 + texture(wide, uv).rgb * .6;
  c = c / (1. + max(0., max(c.r, max(c.g, c.b)) - 1.) * .75);
  vec2 v = uv - .5; c *= 1. - .5 * dot(v, v); c *= 1. - dim;
  if (rage > 0.) { // nearly out of energy: everything turns red, from the edges inward
    float edge = smoothstep(.18, .62, length(v * vec2(1.05, .85))), y = dot(c, vec3(.3, .59, .11));
    c = mix(c, vec3(y * 1.15 + .05, y * .16, y * .2), rage * (.34 + .5 * edge));
    c += vec3(.6, .015, .04) * rage * edge * edge;
  }
  c = floor(c * 26. + b) / 26.;                      // few colors, like an old console
  if (hole.z >= 0.) { // the picture closes around the giant
    float d = length(vec2(float(p.x), low.y - 1. - float(p.y)) - hole.xy) - hole.z;
    if (d > 3.) c = veilInk * .6; else if (d > 0.) c = vec3(1., .16, .24);
  }
  if (b < veil) c = veilInk;
  color = vec4(c, 1);
}`;

export class Paint {
  constructor(canvas) {
    const gl = (this.gl = canvas.getContext("webgl2", {
      alpha: false,
      antialias: false,
      depth: false,
      powerPreference: "high-performance",
    }));
    if (!gl) throw new Error("No WebGL 2");
    this.canvas = canvas;
    this.sheets = {};
    canvas.addEventListener("webglcontextlost", (e) => e.preventDefault());
    canvas.addEventListener("webglcontextrestored", () => this.build());
    this.build();
  }
  build() {
    const { gl } = this;
    this.scene = this.program(vertex, fragment);
    this.blur = this.program(plane, blur);
    this.final = this.program(plane, final);
    this.array = gl.createVertexArray();
    gl.bindVertexArray(this.array);
    this.buffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, this.buffer);
    [
      [3, 0],
      [2, 3],
      [4, 5],
      [4, 9],
    ].forEach(([n, from], i) => {
      gl.enableVertexAttribArray(i);
      gl.vertexAttribPointer(i, n, gl.FLOAT, false, 52, from * 4);
    });
    const order = new Uint16Array(3000 * 6);
    for (let i = 0; i < 3000; i++)
      order.set(
        [0, 1, 2, 0, 2, 3].map((k) => 4 * i + k),
        6 * i,
      );
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, order, gl.STATIC_DRAW);
    gl.bindVertexArray(null);
    this.empty = gl.createVertexArray();
    this.camera = this.texture(gl.LINEAR);
    for (const k in this.sheets)
      this.sheets[k] = this.upload(this.sheets[k].image);
    this.low = null;
  }
  program(vs, fs) {
    const { gl } = this,
      p = gl.createProgram();
    for (const [type, text] of [
      [gl.VERTEX_SHADER, vs],
      [gl.FRAGMENT_SHADER, fs],
    ]) {
      const s = gl.createShader(type);
      gl.shaderSource(s, text);
      gl.compileShader(s);
      gl.attachShader(p, s);
    }
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS) && !gl.isContextLost())
      throw new Error(
        gl
          .getAttachedShaders(p)
          .map((s) => gl.getShaderInfoLog(s))
          .join("\n"),
      );
    const at = {};
    for (
      let i = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS) - 1;
      i >= 0;
      i--
    ) {
      const { name } = gl.getActiveUniform(p, i);
      at[name] = gl.getUniformLocation(p, name);
    }
    return { p, at };
  }
  texture(filter) {
    const { gl } = this,
      t = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texImage2D(
      gl.TEXTURE_2D,
      0,
      gl.RGBA,
      1,
      1,
      0,
      gl.RGBA,
      gl.UNSIGNED_BYTE,
      new Uint8Array(4),
    );
    for (const [k, v] of [
      ["MIN_FILTER", filter],
      ["MAG_FILTER", filter],
      ["WRAP_S", gl.CLAMP_TO_EDGE],
      ["WRAP_T", gl.CLAMP_TO_EDGE],
    ])
      gl.texParameteri(gl.TEXTURE_2D, gl["TEXTURE_" + k], v);
    return t;
  }
  upload(image) {
    const { gl } = this,
      t = this.texture(gl.NEAREST);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, image);
    return { t, image };
  }
  sheet(name, image) {
    this.sheets[name] = this.upload(image);
  }
  target(w, h, filter, depth) {
    const { gl } = this,
      f = gl.createFramebuffer(),
      pictures = [];
    gl.bindFramebuffer(gl.FRAMEBUFFER, f);
    for (let i = 0; i < (depth ? 2 : 1); i++) {
      const t = this.texture(i || !depth ? gl.LINEAR : filter);
      gl.texImage2D(
        gl.TEXTURE_2D,
        0,
        gl.RGBA8,
        w,
        h,
        0,
        gl.RGBA,
        gl.UNSIGNED_BYTE,
        null,
      );
      gl.framebufferTexture2D(
        gl.FRAMEBUFFER,
        gl.COLOR_ATTACHMENT0 + i,
        gl.TEXTURE_2D,
        t,
        0,
      );
      pictures.push(t);
    }
    let z;
    if (depth) {
      z = gl.createRenderbuffer();
      gl.bindRenderbuffer(gl.RENDERBUFFER, z);
      gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT24, w, h);
      gl.framebufferRenderbuffer(
        gl.FRAMEBUFFER,
        gl.DEPTH_ATTACHMENT,
        gl.RENDERBUFFER,
        z,
      );
      gl.drawBuffers([gl.COLOR_ATTACHMENT0, gl.COLOR_ATTACHMENT1]);
    }
    return { f, w, h, pictures, z };
  }
  // Chooses how large a pixel of the game is and returns the picture's size.
  size(width, height) {
    const density = Math.min(3, devicePixelRatio || 1),
      { gl, canvas } = this;
    const scale = Math.max(
      1,
      Math.round(Math.min((width * density) / 270, (height * density) / 585)),
    );
    const w = Math.ceil((width * density) / scale),
      h = Math.ceil((height * density) / scale);
    if (
      !this.low ||
      this.low.w !== w ||
      this.low.h !== h ||
      this.scale !== scale
    ) {
      for (const t of [this.low, ...(this.soft ?? [])]) {
        if (!t) continue;
        gl.deleteFramebuffer(t.f);
        if (t.z) gl.deleteRenderbuffer(t.z);
        t.pictures.forEach((p) => gl.deleteTexture(p));
      }
      this.scale = scale;
      canvas.width = w * scale;
      canvas.height = h * scale;
      canvas.style.width = (w * scale) / density + "px";
      canvas.style.height = (h * scale) / density + "px";
      this.low = this.target(w, h, gl.NEAREST, true);
      const half = [Math.ceil(w / 2), Math.ceil(h / 2)],
        small = [Math.ceil(w / 7), Math.ceil(h / 7)];
      this.soft = [half, half, small, small].map(([a, b]) => this.target(a, b));
    }
    return { width: w, height: h, zoom: density / scale };
  }
  draw(
    street,
    {
      view,
      world,
      sheet,
      film,
      scroll,
      pulse,
      glow,
      middle,
      fade,
      veil = 0,
      dim = 0,
      rage = 0,
      hole = null,
      left,
      right,
    },
  ) {
    const { gl, low } = this;
    if (gl.isContextLost() || !this.sheets[sheet] || !this.sheets.wear) return;
    gl.bindFramebuffer(gl.FRAMEBUFFER, low.f);
    gl.viewport(0, 0, low.w, low.h);
    gl.depthMask(true);
    gl.clearColor(...rgb(world.sky[0]), 1);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.clearBufferfv(gl.COLOR, 1, [0, 0, 0, 0]);
    const { p, at } = this.scene;
    gl.useProgram(p);
    gl.uniform4f(at.eye, low.w, low.h, view.horizon, view.unit);
    gl.uniform1f(at.high, view.high);
    gl.uniform1f(at.scroll, scroll % 960);
    gl.uniform1f(at.pattern, world.index);
    gl.uniform1f(at.covers, world.cover);
    gl.uniform1f(at.pulse, pulse);
    gl.uniform3fv(at.fog, rgb(world.sky[2]));
    for (let i = 0; i < 3; i++)
      gl.uniform3fv(at["road" + i], rgb(world.road[i]));
    gl.uniform3fv(at.pave, rgb(world.walk));
    gl.uniform3fv(at.leftInk, left);
    gl.uniform3fv(at.rightInk, right);
    gl.uniform2f(at.glow, ...(glow ?? [0, 0]));
    gl.uniform1f(at.middle, middle ?? low.w / 2);
    gl.uniform1f(at.fadeFrom, fade?.[0] ?? 0);
    gl.uniform1f(at.fadeTo, fade?.[1] ?? 1);
    gl.uniform1f(at.gain, film?.light ?? 1);
    [this.sheets[sheet].t, this.sheets.wear.t, this.camera].forEach((t, i) => {
      gl.activeTexture(gl.TEXTURE0 + i);
      gl.bindTexture(gl.TEXTURE_2D, t);
      gl.uniform1i(at[["kit", "wear", "camera"][i]], i);
    });
    if (film?.fresh)
      gl.texImage2D(
        gl.TEXTURE_2D,
        0,
        gl.RGBA,
        gl.RGBA,
        gl.UNSIGNED_BYTE,
        film.source,
      );
    gl.bindVertexArray(this.array);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.buffer);
    gl.bufferData(
      gl.ARRAY_BUFFER,
      street.data.subarray(0, street.count * 4 * street.size),
      gl.DYNAMIC_DRAW,
    );
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.enable(gl.DEPTH_TEST);
    gl.depthFunc(gl.LEQUAL);
    const cut = (name) => {
      const i = street.cuts.findIndex(([n]) => n === name);
      if (i < 0) return;
      const from = street.cuts[i][1],
        n = (street.cuts[i + 1]?.[1] ?? street.count) - from;
      if (n) gl.drawElements(gl.TRIANGLES, n * 6, gl.UNSIGNED_SHORT, from * 12);
    };
    gl.uniform1f(at.plus, 0);
    gl.uniform1f(at.mirror, 1);
    gl.disable(gl.DEPTH_TEST);
    cut("sky");
    gl.enable(gl.DEPTH_TEST);
    gl.uniform1f(at.mirror, -1); // the reflection in the wet road
    cut("solid");
    gl.uniform1f(at.mirror, 1);
    cut("ground");
    cut("solid");
    gl.depthMask(false);
    cut("light");
    gl.disable(gl.DEPTH_TEST);
    cut("game");
    gl.uniform1f(at.plus, 1);
    cut("spark");
    gl.uniform1f(at.plus, 0);
    cut("front");
    gl.disable(gl.BLEND);

    gl.bindVertexArray(this.empty);
    gl.useProgram(this.blur.p);
    gl.activeTexture(gl.TEXTURE0);
    gl.uniform1i(this.blur.at.from, 0);
    const soften = (from, to, x, y) => {
      gl.bindFramebuffer(gl.FRAMEBUFFER, to.f);
      gl.viewport(0, 0, to.w, to.h);
      gl.bindTexture(gl.TEXTURE_2D, from);
      gl.uniform2f(this.blur.at.step_, x / to.w, y / to.h);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    };
    const [a, b, c, d] = this.soft;
    soften(low.pictures[1], a, 1, 0);
    soften(a.pictures[0], b, 0, 1);
    soften(b.pictures[0], c, 1, 0);
    soften(c.pictures[0], d, 0, 1);

    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, this.canvas.width, this.canvas.height);
    const f = this.final;
    gl.useProgram(f.p);
    [
      ["from", low.pictures[0]],
      ["near_", b.pictures[0]],
      ["wide", d.pictures[0]],
    ].forEach(([n, t], i) => {
      gl.activeTexture(gl.TEXTURE0 + i);
      gl.bindTexture(gl.TEXTURE_2D, t);
      gl.uniform1i(f.at[n], i);
    });
    gl.uniform2f(f.at.low, low.w, low.h);
    gl.uniform1f(f.at.scale, this.scale);
    gl.uniform1f(f.at.veil, veil);
    gl.uniform1f(f.at.dim, dim);
    gl.uniform1f(f.at.rage, rage);
    gl.uniform3f(f.at.hole, ...(hole ?? [0, 0, -1]));
    gl.uniform3fv(f.at.veilInk, rgb(world.sky[0]));
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }
}
