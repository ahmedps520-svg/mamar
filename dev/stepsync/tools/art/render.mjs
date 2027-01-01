// Draws the giants and the sneakers large. node render.mjs out-folder [who ...]
import { createRequire } from "node:module";
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
const { chromium } = createRequire(import.meta.url)("playwright");
const [out, ...only] = process.argv.slice(2);
mkdirSync(out, { recursive: true });
const here = new URL("./", import.meta.url);
const glsl = readFileSync(new URL("giants.glsl", here), "utf8");
const { giants, shoes } = JSON.parse(
  readFileSync(new URL("inks.json", here), "utf8"),
);
const jobs = [];
giants.forEach((g, who) => {
  for (const mood of [0, 1, 2])
    // dances, celebrates, is furious
    for (let k = 0; k < 8; k++)
      jobs.push({
        name: `g${who}-${mood}${k}`,
        who,
        hype: +(mood === 1),
        rage: +(mood === 2),
        phase: k / 8,
        inks: g.inks,
        w: 160,
        h: 176,
      });
});
shoes.forEach((s) => {
  jobs.push({
    name: `top-${s.id}`,
    who: 8,
    hype: 0,
    phase: 0,
    inks: s.inks,
    w: 64,
    h: 96,
  });
  jobs.push({
    name: `side-${s.id}`,
    who: 9,
    hype: 0,
    phase: 0,
    inks: s.inks,
    w: 128,
    h: 96,
  });
});
const mine = jobs.filter(
  (j) => !only.length || only.some((o) => j.name.startsWith(o)),
);
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH,
  args: [
    "--use-angle=swiftshader",
    "--enable-unsafe-swiftshader",
    "--ignore-gpu-blocklist",
  ],
});
const page = await browser.newPage();
await page.evaluate((glsl) => {
  const c = (window.c = document.createElement("canvas"));
  const gl = (window.gl = c.getContext("webgl2", {
    preserveDrawingBuffer: true,
    premultipliedAlpha: false,
    antialias: false,
  }));
  const programs = {};
  const program = (who) => {
    if (programs[who]) return programs[who];
    const p = (programs[who] = gl.createProgram());
    for (const [type, text] of [
      [
        gl.VERTEX_SHADER,
        "#version 300 es\nvoid main(){vec2 v=vec2(gl_VertexID%2,gl_VertexID/2)*4.-1.;gl_Position=vec4(v,0.,1.);}",
      ],
      [gl.FRAGMENT_SHADER, "#version 300 es\n#define WHO " + who + "\n" + glsl],
    ]) {
      const s = gl.createShader(type);
      gl.shaderSource(s, text);
      gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS))
        throw new Error(gl.getShaderInfoLog(s));
      gl.attachShader(p, s);
    }
    gl.linkProgram(p);
    return p;
  };
  window.draw = (j, pass) => {
    const p = program(j.who);
    gl.useProgram(p);
    c.width = j.w * 3;
    c.height = j.h * 3;
    gl.viewport(0, 0, c.width, c.height);
    const u = (n) => gl.getUniformLocation(p, n);
    gl.uniform2f(u("size"), c.width, c.height);
    gl.uniform1i(u("pass"), pass);
    gl.uniform1f(u("phase"), j.phase);
    gl.uniform1f(u("hype"), j.hype);
    gl.uniform1f(u("rage"), j.rage ?? 0);
    gl.uniform3fv(
      u("inks"),
      j.inks.flatMap((h) =>
        [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255),
      ),
    );
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    return c.toDataURL("image/png").split(",")[1];
  };
}, glsl);
for (const j of mine)
  for (const pass of [0, 1])
    writeFileSync(
      `${out}/${j.name}${pass ? "-id" : ""}.png`,
      Buffer.from(
        await page.evaluate(([j, pass]) => draw(j, pass), [j, pass]),
        "base64",
      ),
    );
await browser.close();
console.log(mine.length, "drawings");
