// The giants and the sneakers, as shapes that a ray can walk along. render.mjs
// draws them large, pixel.py turns the drawings into pixel art.
precision highp float;
uniform vec2 size;
// WHO is set by render.mjs:
// 0-7 a giant, 8 a sneaker seen from behind and above, 9 one from the side
uniform float phase;  // 0-1, one dance step to the left and one to the right
uniform float hype;   // 0 dances, 1 has the arms in the air
uniform float rage;   // 1 is furious
uniform int pass;     // 0 colors, 1 material and depth
out vec4 color;

const float PI = 3.14159265;
mat2 rot(float a) { float c = cos(a), s = sin(a); return mat2(c, -s, s, c); }
float smin(float a, float b, float k) { float h = clamp(.5 + .5 * (b - a) / k, 0., 1.); return mix(b, a, h) - k * h * (1. - h); }
float ball(vec3 p, vec3 r) { float k = length(p / r); return k < .0001 ? -min(r.x, r.y) : k * (k - 1.) / length(p / (r * r)); }
float box(vec3 p, vec3 b, float r) { vec3 q = abs(p) - b + r; return length(max(q, 0.)) + min(max(q.x, max(q.y, q.z)), 0.) - r; }
float rod(vec3 p, vec3 a, vec3 b, float r) { vec3 pa = p - a, ba = b - a; return length(pa - ba * clamp(dot(pa, ba) / dot(ba, ba), 0., 1.)) - r; }
float cone(vec3 p, vec3 a, vec3 b, float r1, float r2) { vec3 pa = p - a, ba = b - a; float h = clamp(dot(pa, ba) / dot(ba, ba), 0., 1.); return (length(pa - ba * h) - mix(r1, r2, h)) * .9; }
float ring(vec3 p, float a, float b) { return length(vec2(length(p.xy) - a, p.z)) - b; }
float tube(vec3 p, float r, float h) { vec2 d = abs(vec2(length(p.xy), p.z)) - vec2(r, h); return min(max(d.x, d.y), 0.) + length(max(d, 0.)); }
float hash(vec3 p) { p = fract(p * .3183 + .1); p *= 17.; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float noise(vec3 x) {
  vec3 i = floor(x), f = fract(x); f = f * f * (3. - 2. * f);
  return mix(mix(mix(hash(i), hash(i + vec3(1,0,0)), f.x), mix(hash(i + vec3(0,1,0)), hash(i + vec3(1,1,0)), f.x), f.y),
             mix(mix(hash(i + vec3(0,0,1)), hash(i + vec3(1,0,1)), f.x), mix(hash(i + vec3(0,1,1)), hash(i + vec3(1,1,1)), f.x), f.y), f.z);
}

// Where the joints are. x to the right of the picture, y up, z to the viewer.
vec3 hip, chest, head, sh[2], el[2], ha[2], hp[2], kn[2], an[2];
float lean, lift[2];
void pose() {
  float s = sin(2. * PI * phase), bounce = abs(cos(2. * PI * phase));
  lift[0] = max(0., s); lift[1] = max(0., -s);
  if (rage > .5) { lift[0] *= 1.25; lift[1] *= 1.25; }
  lean = .1 * s;
  hip = vec3(.13 * s, 1.5 - .07 * bounce, 0.);
  chest = hip + vec3(-.05 * s, .95, .02);
  head = chest + vec3(.07 * s, .98 - .05 * bounce, .05);
  // Furious giants duck their heads and lean towards the player.
  if (rage > .5) { chest += vec3(0., -.1, .22); head += vec3(0., -.28, .5); }
  for (int i = 0; i < 2; i++) {
    float d = i == 0 ? -1. : 1., up = lift[i];
    hp[i] = hip + vec3(.3 * d, -.1, 0.);
    an[i] = vec3(.46 * d + .1 * d * up, .3 + .55 * up, .12 + .5 * up);
    kn[i] = mix(hp[i], an[i], .5) + vec3(.1 * d, .04, .2 + .25 * up);
    sh[i] = chest + vec3(.58 * d, .3, 0.);
    float swing = d * s;
    vec3 low = sh[i] + vec3(d * (.34 + .1 * swing), -.5 + .1 * swing, .12), lowHand = low + vec3(d * .06, .28 + .3 * swing, .42);
    vec3 high = sh[i] + vec3(d * .42, .34 + .12 * swing, .1), highHand = high + vec3(-d * .06, .62 + .2 * swing, .12);
    el[i] = mix(low, high, hype);
    ha[i] = mix(lowHand, highHand, hype);
    if (rage > .5) {  // fists up, shaking
      float shake = .07 * sin(8. * PI * phase + d);
      sh[i] += vec3(d * .04, .08, 0.);
      el[i] = sh[i] + vec3(d * .5, -.26 + .12 * swing, .2);
      ha[i] = el[i] + vec3(d * .02 + shake, .46 + .16 * swing, .34);
    }
  }
}

vec2 near(vec2 a, float d, float m) { return d < a.x ? vec2(d, m) : a; }
// Materials 1-6 belong to the sneaker.
// A foot seen from above: two circles and what lies between them.
float last(vec2 p, float heel, float ball_, float len) {
  p.y += .3; p.x = abs(p.x);
  float b = (heel - ball_) / len, a = sqrt(1. - b * b), k = dot(p, vec2(-b, a));
  if (k < 0.) return length(p) - heel;
  if (k > a * len) return length(p - vec2(0., len)) - ball_;
  return dot(p, vec2(a, b)) - heel;
}
float slab(float d, float y, float h, float r) { vec2 w = vec2(d + r, abs(y) - h + r); return min(max(w.x, w.y), 0.) + length(max(w, 0.)) - r; }
vec2 shoe(vec3 p, float side) {
  // Toes point to z, the middle of the sole is at the origin.
  p.x *= side;
  vec3 q = p; q.x -= .07 * smoothstep(-.1, .7, q.z);
  float foot = last(q.xz, .215, .275, .66);
  float sole = slab(foot - .035, q.y, .095, .05);
  float toe = ball(q - vec3(0., .1, .4), vec3(.275, .22, .265));
  float body = ball(q - vec3(0., .15, .14), vec3(.255, .29, .52));
  float heel = ball(q - vec3(0., .25, -.27), vec3(.215, .34, .24));
  float collar = tube((q - vec3(0., .46, -.2)).xzy, .19, .1) - .035;
  float upper = smin(smin(body, heel, .1), collar, .12);
  upper = max(upper, -(q.y - .02));
  float hole = max(tube((q - vec3(0., .62, -.2)).xzy, .15, .3), 0.) - .005;
  vec2 r = vec2(max(upper, -hole), 1.);
  if (hole < .03 && q.y < .585) r.y = 7.;
  if (q.z < -.3 && q.y < .44) r.y = 2.;                       // the heel cap
  float swoosh = abs(q.y - .2 - .16 * smoothstep(.25, -.3, q.z)) - .04;
  if (abs(q.x) > .12 && q.z < .28 && q.z > -.3 && swoosh < 0.) r.y = 2.;
  float tongue = box(q - vec3(0., .36, .16), vec3(.1, .05, .22), .04); // below the laces
  if (abs(q.x) < .115 && q.z > -.02 && q.z < .36 && r.y == 1.) r.y = 2.;
  r = near(r, max(toe, -(q.y - .03)), 3.);
  r = near(r, sole, abs(q.y + .03) < .024 ? 5. : 4.);
  for (int i = 0; i < 4; i++) {                                // laces
    float f = float(i), z = .3 - .105 * f, y = .345 + .045 * f;
    r = near(r, rod(q, vec3(-.12, y - .02, z), vec3(.12, y - .02, z), .03), 6.);
  }
  return r;
}
vec2 feet(vec3 p, vec2 r) {
  for (int i = 0; i < 2; i++) {
    float d = i == 0 ? -1. : 1.;
    vec3 q = p - an[i] + vec3(0., .22, 0.);
    q.xz = rot(d * .32) * q.xz;
    q.yz = rot(-.5 * lift[i]) * q.yz;
    q /= 1.18;
    vec2 s = shoe(q, d); s.x *= 1.18;
    if (s.x < r.x) r = s;
  }
  return r;
}
// Slanted eyes that glow, heavy brows and clenched teeth. `e` is where the right
// eye is, `s` its size, `m` the middle of the mouth.
vec2 mad(vec2 r, vec3 h, vec3 e, float s, vec3 m, float wide) {
  for (int i = 0; i < 2; i++) {
    float d = i == 0 ? -1. : 1.;
    vec3 q = h - e * vec3(d, 1., 1.); q.x *= d;
    float eye = max(ball(q, vec3(1.25, .95, .5) * s), q.y - .1 * s - .5 * q.x);
    r = near(r, eye, 20.);
    r = near(r, rod(q, vec3(-1.35, -.35, .3) * s, vec3(1.5, 1.15, .1) * s, .34 * s), 21.);
  }
  vec3 q = h - m;
  float d = box(q, vec3(wide, .085, .05), .03);
  float tooth = abs(fract(q.x * 8.5) - .5);
  return near(r, d, tooth < .36 && abs(abs(q.y) - .038) < .027 && q.z > .0 ? 22. : 21.);
}
vec2 phones(vec3 q, vec2 r, float wide, float m) {
  r = near(r, max(ring(q * vec3(1., 1., 1.) - vec3(0., .02, -.02), wide + .03, .05), -q.y - .02), m);
  for (int i = 0; i < 2; i++) {
    float d = i == 0 ? -1. : 1.;
    vec3 c = (q - vec3(d * (wide + .03), -.05, 0.)).yzx;
    r = near(r, tube(c, .19, .07) - .03, m);
    r = near(r, tube(c - vec3(0., 0., d * .09), .11, .03), 19.);
  }
  return r;
}

vec2 map(vec3 p) {
  if (WHO == 8) { return shoe(p, 1.); }
  if (WHO == 9) { return shoe(p, 1.); }
  vec2 r = feet(p, vec2(9., 0.));
  vec3 t = p - chest; t.xy = rot(-lean) * t.xy;
  vec3 h = p - head; h.xy = rot(-lean * 1.3) * h.xy;
#if WHO == 0
  {          // Bolt, a robot with a boom box for a chest
    r = near(r, box(t, vec3(.56, .46, .34), .08), 10.);
    r = near(r, box(t - vec3(0., -.28, .33), vec3(.3, .1, .04), .02), 12.);
    for (int i = 0; i < 2; i++) {
      float d = i == 0 ? -1. : 1.;
      vec3 c = t - vec3(d * .28, .12, .34);
      r = near(r, tube(c, .22, .05), 11.); r = near(r, tube(c - vec3(0., 0., .05), .15, .03), 12.); r = near(r, ball(c - vec3(0., 0., .07), vec3(.07)), 13.);
      r = near(r, ball(p - sh[i], vec3(.2)), 11.);
      r = near(r, rod(p, sh[i], el[i], .1), 12.); r = near(r, ball(p - el[i], vec3(.13)), 11.);
      r = near(r, cone(p, el[i], ha[i], .14, .19), 10.); r = near(r, ball(p - ha[i] - vec3(0., .05, 0.), vec3(.19)), 11.);
      r = near(r, rod(p, hp[i], kn[i], .11), 12.); r = near(r, ball(p - kn[i], vec3(.16)), 11.); r = near(r, cone(p, kn[i], an[i], .15, .2), 10.);
    }
    r = near(r, box(p - hip, vec3(.36, .18, .26), .06), 11.);
    r = near(r, tube((p - mix(hip, chest, .36)).xzy, .2, .14), 12.);
    r = near(r, tube((p - mix(chest, head, .6)).xzy, .13, .14), 12.);
    r = near(r, box(h, vec3(.45, .34, .34), .09), 10.);
    r = near(r, box(h - vec3(0., .03, .3), vec3(.37, .18, .08), .06), 12.);
    for (int i = 0; i < 2; i++) { float d = i == 0 ? -1. : 1.; if (rage < .5) r = near(r, box(h - vec3(d * .17, .04, .385), vec3(.075, .1, .02), .02), 13.); r = near(r, tube((h - vec3(d * .47, 0., 0.)).yzx, .13, .07), 11.); }
    if (rage < .5) r = near(r, box(h - vec3(0., -.25, .33), vec3(.16, .035, .03), .01), 13.);
    else r = mad(r, h, vec3(.19, .05, .4), .125, vec3(0., -.22, .35), .24);
    r = near(r, rod(h, vec3(.2, .3, 0.), vec3(.28, .62, 0.), .03), 12.); r = near(r, ball(h - vec3(.28, .66, 0.), vec3(.09)), 13.);
  }
#elif WHO == 1
  {   // an octopus with sunglasses
    float dome = ball(h - vec3(0., .12, -.05), vec3(.68, .66, .58));
    float body = smin(smin(dome, ball(t - vec3(0., .1, 0.), vec3(.5, .6, .4)), .25), ball(p - hip - vec3(0., .12, 0.), vec3(.46, .42, .36)), .22);
    r = near(r, body, 10.);
    if (r.y == 10. && h.y > .3 && noise(h * 5.) > .62) r.y = 14.;
    for (int k = 0; k < 2; k++) { float d = k == 0 ? -1. : 1.;
      float leg = smin(cone(p, hp[k] + vec3(0., .2, 0.), kn[k], .26, .18), cone(p, kn[k], an[k], .18, .17), .1);
      r = near(r, leg, 10.);
      float arm = smin(cone(p, sh[k], el[k], .2, .15), cone(p, el[k], ha[k], .15, .09), .12);
      vec3 c = p - ha[k] - vec3(d * .1, .05, .0); arm = smin(arm, ring(c, .13, .07), .06);
      r = near(r, arm, 10.);
      vec3 e2 = sh[k] + vec3(d * .55, -.55 - .14 * sin(2. * PI * phase + d), -.05), h2 = e2 + vec3(d * .3, .22 + .16 * sin(2. * PI * phase), .05);
      float low = smin(cone(p, sh[k] - vec3(0., .3, 0.), e2, .18, .13), cone(p, e2, h2, .13, .07), .12);
      low = smin(low, ring(p - h2 - vec3(-d * .08, .1, 0.), .11, .06), .06);
      r = near(r, low, 11.);
      if (rage < .5) { r = near(r, box(h - vec3(d * .25, -.02, .5), vec3(.22, .15, .05), .05), 12.);
      r = near(r, box(h - vec3(d * .3, .03, .55), vec3(.05, .05, .015), .01), 16.); }
      r = near(r, ball(h - vec3(d * .42, -.24, .41), vec3(.1, .06, .05)), 15.);
    }
    if (rage < .5) { r = near(r, rod(h, vec3(-.1, .03, .54), vec3(.1, .03, .54), .03), 12.);
    r = near(r, ball(h - vec3(0., -.27, .48), vec3(.1, .05 + .05 * hype, .06)), 12.); }
    else r = mad(r, h, vec3(.25, .02, .49), .16, vec3(0., -.29, .46), .26);
    for (int k = 0; k < 5; k++) { float a = float(k) * 1.2566; r = near(r, ball(h - vec3(.46 + .1 * cos(a), .5 + .1 * sin(a), .28), vec3(.075)), 17.); }
    r = near(r, ball(h - vec3(.46, .5, .34), vec3(.06)), 13.);
  }
#elif WHO == 2
  {   // a yeti
    float fur = .05 * noise(p * 9.) + .035 * noise(p * vec3(20., 7., 20.));
    float b = smin(ball(t - vec3(0., -.1, -.05), vec3(.72, .78, .52)), ball(h - vec3(0., -.02, -.08), vec3(.52, .52, .46)), .22);
    for (int i = 0; i < 2; i++) {
      b = smin(b, cone(p, sh[i], el[i], .27, .23), .12); b = smin(b, cone(p, el[i], ha[i], .23, .2), .08);
      b = smin(b, cone(p, hp[i], kn[i], .32, .25), .12); b = smin(b, cone(p, kn[i], an[i], .25, .26), .08);
    }
    r = near(r, (b - fur) * .8, 10.);
    r = near(r, ball(h - vec3(0., -.06, .24), vec3(.33, .3, .22)), 11.);
    r = near(r, ball(t - vec3(0., -.22, .3), vec3(.4, .42, .2)), 14.);
    for (int i = 0; i < 2; i++) { float d = i == 0 ? -1. : 1.;
      r = near(r, ball(p - ha[i] - vec3(0., .1, .06), vec3(.17)), 11.);
      if (rage < .5) { r = near(r, ball(h - vec3(d * .13, .04, .43), vec3(.065, .085, .04)), 12.); r = near(r, ball(h - vec3(d * .115, .07, .47), vec3(.024)), 16.); }
      r = near(r, cone(h, vec3(d * .3, .34, 0.), vec3(d * .5, .62, .02), .1, .03), 15.);
    }
    if (rage < .5) { r = near(r, box(h - vec3(0., -.17, .44), vec3(.14, .035 + .04 * hype, .03), .02), 12.);
    r = near(r, box(h - vec3(-.07, -.15, .47), vec3(.03, .03, .01), .0), 16.); r = near(r, box(h - vec3(.07, -.15, .47), vec3(.03, .03, .01), .0), 16.); }
    else r = mad(r, h, vec3(.16, .06, .45), .125, vec3(0., -.2, .45), .2);
    r = phones(h, r, .5, 17.);
  }
#elif WHO == 3
  {   // a cat in a hoodie
    h /= 1.28; h.y -= .06;
    float b = ball(h, vec3(.58, .48, .46)); 
    r = near(r, smin(ball(p - hip - vec3(0., .02, 0.), vec3(.4, .3, .33)), ball(p - hip - vec3(0., .2, 0.), vec3(.36)), .1), 18.);
    for (int i = 0; i < 2; i++) { float d = i == 0 ? -1. : 1.;
      vec3 e = h - vec3(d * .35, .44, -.02); e.xy = rot(-d * .3) * e.xy;
      float ear = max(box(e, vec3(.2, .24, .08), .03), dot(vec2(abs(e.x), e.y), normalize(vec2(1.25, .8))) - .12);
      r = near(r, ear, 10.); r = near(r, max(ear + .05, -(e.z - .0)) - .012, 15.);
    }
    r = near(r, b, 10.);
    if (r.x == b && h.y > .18 && abs(fract(h.x * 4.6 + .5) - .5) < .2 && abs(h.x) < .3) r.y = 14.;
    r = near(r, smin(ball(h - vec3(-.1, -.17, .38), vec3(.16, .12, .13)), ball(h - vec3(.1, -.17, .38), vec3(.16, .12, .13)), .04), 16.);
    r = near(r, ball(h - vec3(0., -.08, .5), vec3(.05, .035, .04)), 15.);
    if (rage > .5) r = mad(r, h, vec3(.23, .08, .41), .125, vec3(0., -.24, .49), .17);
    for (int i = 0; i < 2; i++) { float d = i == 0 ? -1. : 1.;
      if (rage < .5) { r = near(r, ball(h - vec3(d * .23, .05, .4), vec3(.1, .125, .07)), 12.); r = near(r, ball(h - vec3(d * .2, .1, .47), vec3(.036)), 16.); }
      r = near(r, rod(h, vec3(d * .3, -.12, .4), vec3(d * .62, -.06, .34), .014), 16.); r = near(r, rod(h, vec3(d * .3, -.18, .4), vec3(d * .6, -.2, .34), .014), 16.);
      float sleeve = smin(cone(p, sh[i], el[i], .22, .2), cone(p, el[i], mix(el[i], ha[i], .7), .2, .18), .06);
      r = near(r, sleeve, 17.); r = near(r, ball(p - ha[i], vec3(.18)), 10.);
      r = near(r, cone(p, hp[i], kn[i], .24, .2), 18.); r = near(r, cone(p, kn[i], an[i], .2, .18), 18.);
      r = near(r, rod(t, vec3(d * .1, .4, .36), vec3(d * .12, .08, .42), .022), 16.);
    }
    r = near(r, smin(ball(t - vec3(0., -.1, 0.), vec3(.56, .68, .43)), ring((t - vec3(0., .46, .02)).xzy, .3, .12), .1), 17.);
    r = near(r, box(t - vec3(0., -.28, .36), vec3(.24, .13, .05), .05), 19.);
    vec3 a = hip + vec3(.35, .05, -.3), bb = a + vec3(.55, .25 + .2 * sin(2. * PI * phase), 0.), c = bb + vec3(.12, .5, 0.);
    r = near(r, smin(rod(p, a, bb, .1), rod(p, bb, c, .1), .1), p.y > c.y - .12 ? 14. : 10.);
  }
#elif WHO == 4
  {   // a cactus with a hat
    float a = atan(t.x, t.z), rib = .035 * cos(a * 12.);
    float b = rod(p, hip + vec3(0., .05, 0.), head + vec3(0., .05, 0.), .5 + rib);
    for (int i = 0; i < 2; i++) { float d = i == 0 ? -1. : 1.;
      b = smin(b, rod(p, sh[i] - vec3(d * .12, .1, 0.), el[i], .17), .06); b = smin(b, rod(p, el[i], ha[i], .17), .08);
      b = smin(b, rod(p, hp[i], kn[i], .2), .1); b = smin(b, rod(p, kn[i], an[i], .18), .08);
    }
    r = near(r, b * .85, 10.);
    vec3 g = p * 5.2; if (r.y == 10. && length(fract(g) - .5) < .17 && hash(floor(g)) > .35) r.y = 16.;
    r = near(r, tube((h - vec3(0., .36, 0.)).xzy, .82, .03) - .03 - .0, 14.);
    r = near(r, smin(ball(h - vec3(0., .58, 0.), vec3(.4, .32, .38)), ball(h - vec3(0., .78, 0.), vec3(.3, .14, .2)), .05), 14.);
    r = near(r, tube((h - vec3(0., .46, 0.)).xzy, .41, .055), 15.);
    for (int i = 0; i < 2; i++) { float d = i == 0 ? -1. : 1.;
      if (rage < .5) { r = near(r, ball(h - vec3(d * .18, .07, .47), vec3(.075, .1, .05)), 12.); r = near(r, ball(h - vec3(d * .16, .11, .52), vec3(.028)), 16.);
      r = near(r, cone(h, vec3(0., -.14, .54), vec3(d * .3, -.1, .46), .085, .03), 12.); }
    }
    if (rage > .5) r = mad(r, h, vec3(.19, .1, .48), .13, vec3(0., -.18, .5), .22);
    r = near(r, ring((h - vec3(0., -.36, 0.)).xzy, .5, .09), 15.);
    r = near(r, max(box(h - vec3(0., -.52, .5), vec3(.22, .18, .03), .02), dot(vec2(abs(h.x), -(h.y + .4)), normalize(vec2(1., .9))) - .2), 15.);
    r = near(r, ball(h - vec3(-.3, .78, .3), vec3(.09)), 17.);
  }
#elif WHO == 5
  {   // an astronaut
    r = near(r, smin(ball(t, vec3(.56, .56, .42)), ball(p - hip - vec3(0., .1, 0.), vec3(.44, .36, .36)), .18), 10.);
    r = near(r, box(t - vec3(0., .1, -.42), vec3(.46, .5, .18), .1), 11.);
    r = near(r, box(t - vec3(0., -.02, .4), vec3(.22, .15, .05), .03), 11.);
    r = near(r, box(t - vec3(-.1, .03, .46), vec3(.045, .045, .02), .01), 13.); r = near(r, box(t - vec3(.06, .03, .46), vec3(.045, .045, .02), .01), 15.); r = near(r, box(t - vec3(0., -.1, .46), vec3(.14, .025, .02), .01), 17.);
    for (int i = 0; i < 2; i++) { float d = i == 0 ? -1. : 1.;
      r = near(r, smin(cone(p, sh[i], el[i], .23, .2), cone(p, el[i], ha[i], .2, .17), .05), 10.);
      r = near(r, ball(p - ha[i], vec3(.2)), 11.); r = near(r, ball(p - mix(sh[i], el[i], .55), vec3(.222)), 15.);
      r = near(r, smin(cone(p, hp[i], kn[i], .28, .24), cone(p, kn[i], an[i], .24, .24), .05), 10.);
      r = near(r, ball(p - kn[i] - vec3(0., 0., .08), vec3(.2)), 11.);
      r = near(r, tube((h - vec3(d * .55, 0., 0.)).yzx, .17, .08) - .02, 15.);
    }
    r = near(r, ring((p - mix(chest, head, .46)).xzy, .33, .08), 11.);
    r = near(r, ball(h, vec3(.56, .54, .52)), 10.);
    r = near(r, ball(h - vec3(0., .0, .17), vec3(.44, .36, .42)), 12.);
    if (rage < .5) r = near(r, box(h - vec3(.17, .14, .53), vec3(.07, .045, .03), .02), 16.);
    else r = mad(r, h, vec3(.18, .06, .56), .13, vec3(0., -.16, .55), .18);
    r = near(r, rod(h, vec3(.45, .3, 0.), vec3(.55, .66, 0.), .03), 11.); r = near(r, ball(h - vec3(.55, .7, 0.), vec3(.08)), 13.);
  }
#elif WHO == 6
  {   // a lava golem
    vec3 w = p + .05 * vec3(noise(p * 4.), noise(p * 4. + 7.), noise(p * 4. + 13.));
    float b = box(t, vec3(.7, .5, .42), .16);
    b = min(b, box(h - vec3(0., -.06, .02), vec3(.4, .34, .34), .12));
    b = min(b, box(p - hip, vec3(.46, .26, .32), .1)); b = min(b, box(p - mix(hip, chest, .5), vec3(.46, .3, .34), .12));
    for (int i = 0; i < 2; i++) { float d = i == 0 ? -1. : 1.;
      b = min(b, ball(p - sh[i] - vec3(d * .08, .05, 0.), vec3(.34))); b = min(b, cone(p, sh[i], el[i], .2, .2)); b = min(b, cone(p, el[i], ha[i], .24, .3)); b = min(b, ball(p - ha[i], vec3(.31)));
      b = min(b, cone(p, hp[i], kn[i], .27, .24)); b = min(b, cone(p, kn[i], an[i], .27, .29));
      r = near(r, cone(h, vec3(d * .3, .2, 0.), vec3(d * .55, .58, .05), .12, .03), 15.);
      if (rage < .5) r = near(r, box(h - vec3(d * .17, .03, .36), vec3(.1, .05, .03), .01), 13.);
    }
    b += .06 * noise(w * 3.5) - .03;
    r = near(r, b * .7, 10.);
    vec3 c = w * 3.1; vec3 fc = abs(fract(c) - .5); float crack = min(min(abs(fc.x - fc.y), abs(fc.y - fc.z)), abs(fc.x - fc.z));
    if (r.y == 10. && crack < .03 && noise(p * 2.3) > .5) r.y = 13.;
    if (rage < .5) r = near(r, box(h - vec3(0., -.2, .36), vec3(.2, .04 + .05 * hype, .04), .01), 13.);
    else r = mad(r, h, vec3(.19, .06, .38), .13, vec3(0., -.2, .38), .24);
    r = near(r, ball(t - vec3(0., .05, .4), vec3(.17)), 13.);
  }
#elif WHO == 7
  {                 // a dancer with a mirror ball for a head
    float sway = .5;
    r = near(r, smin(ball(t - vec3(0., .05, 0.), vec3(.52, .56, .33)), ball(p - hip - vec3(0., .1, 0.), vec3(.34, .34, .28)), .12), 10.);
    float v = abs(t.x) - .05 - .3 * smoothstep(-.35, .5, t.y);
    if (r.y == 10. && t.z > .05 && v < 0. && t.y > -.32) r.y = 16.;
    for (int i = 0; i < 2; i++) { float d = i == 0 ? -1. : 1.;
      vec3 l = t - vec3(d * .25, .27, .3); l.xy = rot(-d * .55) * l.xy; r = near(r, box(l, vec3(.11, .26, .035), .02), 14.);
      r = near(r, smin(cone(p, sh[i], el[i], .19, .15), cone(p, el[i], ha[i], .15, .17), .04), 10.); r = near(r, ball(p - ha[i], vec3(.15)), 16.);
      r = near(r, cone(p, hp[i], kn[i], .22, .17), 10.); r = near(r, cone(p, kn[i], an[i] - vec3(0., .02, 0.), .17, .37), 10.);
    }
    r = near(r, tube((p - hip - vec3(0., .12, 0.)).xzy, .36, .055), 14.); r = near(r, box(p - hip - vec3(0., .12, .34), vec3(.1, .08, .04), .02), 15.);
    r = near(r, rod(p, chest, head, .12), 16.);
    r = near(r, ball(h - vec3(0., .08, 0.), vec3(.58)), 12.);
    if (rage > .5) r = mad(r, h, vec3(.22, .13, .55), .14, vec3(0., -.16, .54), .22);
    r = near(r, ball(t - vec3(0., .02, .37), vec3(.07)), 15.);
  }
#endif
  return r;
}

uniform vec3 inks[24];
vec3 paint(float m) { return inks[int(m + .5)]; }
void main() {
  pose();
  vec2 uv = (gl_FragCoord.xy - .5 * size) / size.y;
  vec3 eye, aim; float zoom;
  if (WHO < 8) { eye = vec3(0., 1.6, 11.); aim = vec3(0., 2.02, 0.); zoom = 2.28; }
  else if (WHO == 8) { eye = vec3(.0, 5.2, -1.5); aim = vec3(0., .16, .08); zoom = 3.75; }
  else { eye = vec3(4.4, 1.7, 1.9); aim = vec3(0., .22, .07); zoom = 3.9; }
  vec3 f = normalize(aim - eye), s = normalize(cross(f, vec3(0., 1., 0.))), u = cross(s, f);
  vec3 d = normalize(uv.x * s + uv.y * u + zoom * f);
  float z = WHO < 8 ? 7. : 2.5; vec2 hit = vec2(1., 0.); bool found = false;
  for (int i = 0; i < 110; i++) {
    hit = map(eye + d * z);
    if (hit.x < .0025) { found = true; break; }
    z += hit.x * .85; if (z > 15.) break;
  }
  if (!found) { color = vec4(0.); return; }
  float m = hit.y;
  if (pass == 1) { color = vec4(m / 32., clamp((z - 2.) / 13., 0., 1.), 0., 1.); return; }
  vec3 p = eye + d * z; vec2 e = vec2(.004, 0.);
  vec3 n = vec3(0.);
  for (int i = 0; i < 4; i++) { vec3 k = .5773 * (2. * vec3(((i + 3) >> 1) & 1, (i >> 1) & 1, i & 1) - 1.); n += k * map(p + k * e.x).x; }
  n = normalize(n);
  // Light comes from the front left. The signs of the street shine from both sides.
  mat3 view = mat3(s, u, -f); vec3 v = transpose(view) * n;
  float l = dot(v, normalize(vec3(-.45, .75, .6)));
  float ao = clamp(map(p + n * .16).x / .16, 0., 1.) * .5 + .5;
  l = (l * .5 + .5) * ao;
  vec3 base = paint(m);
  if (WHO == 7 && m == 12.) { // mirrors
    vec3 q = normalize(p - head - vec3(0., .08, 0.)); vec2 g = vec2(atan(q.x, q.z) * 4.6, asin(q.y) * 5.2);
    float k = hash(vec3(floor(g + vec2(phase * 4., 0.)), 3.)); vec2 w = abs(fract(g) - .5);
    base = k > .82 ? vec3(1.) : mix(base * .55, mix(base, k > .5 ? vec3(.3, .9, 1.) : vec3(1., .4, .8), .45), k);
    if (max(w.x, w.y) > .42) base *= .45;
  }
  if (WHO == 5 && m == 12.) base = mix(base, vec3(1., .95, .7), smoothstep(.1, .75, v.y + .5 * v.x + .2) * .8) * (v.y < -.15 ? .62 : 1.);
  bool lit = m == 13. || m == 20.;
  float tone = l > .8 ? 1.16 : l > .58 ? 1. : l > .38 ? .74 : .5;
  vec3 dark = mix(base * tone, base * tone * vec3(.72, .62, 1.18) + vec3(.03, .0, .07), tone < 1. ? (tone < .6 ? .8 : .5) : 0.);
  vec3 c = lit ? base * (v.z > .55 ? 1.12 : .95) : dark;
  float edge = pow(1. - max(0., v.z), 2.6);
  if (!lit && edge > .28 && v.x > .35) c = mix(c, vec3(.35, .92, 1.), .55);
  if (!lit && edge > .28 && v.x < -.45 && v.y < .6) c = mix(c, vec3(1., .3, .62), .5);
  if (!lit && pow(max(0., dot(v, normalize(vec3(-.3, .55, .8)))), 40.) > .6 && (m < 7. || WHO == 0 || WHO == 1 || WHO == 5)) c = mix(c, vec3(1.), .55);
  color = vec4(clamp(c, 0., 1.), 1.);
}
