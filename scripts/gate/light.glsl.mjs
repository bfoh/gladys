/** The GLSL the gate is rendered with: one lit surface shader, sampled a few hundred times per picture. */
export const VERTEX = /* glsl */ `
  attribute vec2 aux;
  varying vec3 vP; varying vec3 vN; varying vec3 vO; varying vec2 vAux;
  void main() {
    vec4 w = modelMatrix * vec4(position, 1.0);
    vP = w.xyz; vO = position; vAux = aux;
    vN = normalize(mat3(modelMatrix) * normal);
    gl_Position = projectionMatrix * viewMatrix * w;
  }
`;

export const DEPTH_FRAGMENT = /* glsl */ `
  uniform int uKind; varying vec3 vO;
  bool holed(vec3 o) {
    vec2 q = o.xy / vec2(0.92, 1.6); q.x += 0.5 * mod(floor(q.y), 2.0);
    vec2 f = (fract(q) - 0.5) * vec2(0.92, 1.6);
    return dot(f, f) < 0.1;
  }
  void main() { if (uKind == 6 && holed(vO)) discard; gl_FragColor = vec4(1.0); }
`;

export const FRAGMENT = /* glsl */ `
  precision highp float; precision highp sampler2D;
  /* KIND, NIGHT, KEY, LAMP, BOUNCE and MIRROR are fixed for each compiled copy: the software renderer this
     runs on works through every branch it is given, taken or not. */
  varying vec3 vP; varying vec3 vN; varying vec3 vO; varying vec2 vAux;
  uniform vec4 uRand; uniform vec4 uRand2; uniform float uSample;
  uniform sampler2D tNoise;
  uniform sampler2D tS0, tS1, tS2, tS3, tS4;
  uniform mat4 uVP[5]; uniform vec3 uDir[3]; uniform vec3 uCol[5]; uniform vec3 uLampAt[2]; uniform vec3 uLamp[2];
  uniform mat4 uLeafInv; uniform mat4 uLeaf; uniform vec3 uGround; uniform float uFull; uniform float uPx;

  const float PI = 3.14159265;

  /* ---- noise ---- */
  vec4 tri(vec3 p, vec3 n, float s) {
    vec3 w = pow(abs(n), vec3(6.0)); w /= w.x + w.y + w.z; float l = max(0.0, log2(uPx * s * 1024.0)); vec4 c = vec4(0.0);
    if (w.x > 0.02) c += textureLod(tNoise, p.zy * s, l) * w.x;
    if (w.y > 0.02) c += textureLod(tNoise, p.xz * s, l) * w.y;
    if (w.z > 0.02) c += textureLod(tNoise, p.xy * s, l) * w.z;
    return c;
  }
  float hash(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }

  /* ---- the sky, and what stands around the gate ---- */
  vec3 sky(vec3 d) {
    float up = clamp(d.y, 0.0, 1.0);
    #if NIGHT == 0
      vec3 c = mix(vec3(0.98, 0.98, 1.0), vec3(0.30, 0.46, 0.78), pow(up, 0.55));
      vec2 q = d.xz / (0.22 + abs(d.y));
      float cl = texture2D(tNoise, q * 0.035 + 0.13).g * 0.65 + texture2D(tNoise, q * 0.011).b * 0.6;
      c = mix(c, vec3(1.25, 1.22, 1.18), smoothstep(0.52, 0.82, cl) * 0.85);
      c += vec3(1.5, 1.25, 0.9) * pow(max(dot(d, normalize(vec3(-0.55, 0.62, 0.56))), 0.0), 24.0);
      return mix(c, vec3(0.56, 0.50, 0.44), smoothstep(0.05, -0.16, d.y));
    #else
    // Blue hour: the last warmth low on the left, deep violet above, and the porch lights as soft panels.
    vec3 c = mix(vec3(0.10, 0.085, 0.17), vec3(0.045, 0.062, 0.165), pow(up, 0.5));
    c += vec3(0.42, 0.15, 0.06) * exp(-up * 7.0) * pow(0.5 + 0.5 * dot(normalize(d.xz + 1e-4), normalize(vec2(-0.9, 0.35))), 3.0);
    vec3 a = normalize(vec3(-0.62, 0.36, 0.70));
    vec3 u = normalize(cross(vec3(0, 1, 0), a)); vec3 v = cross(a, u);
    vec3 l = vec3(dot(d, u), dot(d, v), dot(d, a));
    vec2 r = abs(l.xy / max(l.z, 1e-3));
    c += vec3(2.3, 1.45, 0.78) * step(0.0, l.z) * smoothstep(0.34, 0.22, r.x) * smoothstep(0.62, 0.42, r.y);
    a = normalize(vec3(0.86, 0.30, 0.42));
    u = normalize(cross(vec3(0, 1, 0), a)); v = cross(a, u); l = vec3(dot(d, u), dot(d, v), dot(d, a));
    r = abs(l.xy / max(l.z, 1e-3));
    c += vec3(0.26, 0.36, 0.66) * step(0.0, l.z) * smoothstep(0.22, 0.12, r.x) * smoothstep(0.9, 0.6, r.y);
    return mix(c, uGround, smoothstep(0.03, -0.10, d.y));
    #endif
  }

  /* ---- shadows: one hard lookup per sample; the softness comes from moving the light ---- */
  float lookup(sampler2D t, int i, vec3 p, vec3 n, float off) {
    vec4 c = uVP[i] * vec4(p + n * off, 1.0); vec3 q = c.xyz / c.w * 0.5 + 0.5;
    if (c.w <= 0.0 || q.x < 0.0 || q.x > 1.0 || q.y < 0.0 || q.y > 1.0 || q.z > 1.0) return 1.0;
    return q.z - 0.00035 <= texture2D(t, q.xy).x ? 1.0 : 0.0;
  }

  /* ---- a coarse copy of the scene for bounced light and reflections ---- */
  bool slab(vec3 o, vec3 i, vec3 lo, vec3 hi, inout float t, out vec3 n) {
    vec3 a = (lo - o) * i, b = (hi - o) * i; vec3 mn = min(a, b), mx = max(a, b);
    float e = max(max(mn.x, mn.y), mn.z), x = min(min(mx.x, mx.y), mx.z);
    if (e > x || e < 0.002 || e > t) return false;
    t = e; n = -sign(i) * step(mn.yzx, mn.xyz) * step(mn.zxy, mn.xyz); return true;
  }
  bool trace(vec3 o, vec3 d, out vec3 P, out vec3 N, out vec3 alb) {
    vec3 i = 1.0 / (d + vec3(1e-6)); float t = 1e3; vec3 n; bool h = false;
    for (int k = 0; k < 2; k++) {
      float s = k == 0 ? -1.0 : 1.0;
      if (slab(o, i, vec3(s * 0.86 - 0.30, 0.0, -0.60), vec3(s * 0.86 + 0.30, 2.26, 0.0), t, n)) { h = true; N = n; alb = vec3(0.10, 0.118, 0.14); }
      if (slab(o, i, vec3(s * 0.86 - 0.36, 2.28, -0.66), vec3(s * 0.86 + 0.36, 2.505, 0.06), t, n)) { h = true; N = n; alb = vec3(0.10, 0.118, 0.14); }
    }
    if (slab(o, i, vec3(-2.12, 0.0, -0.43), vec3(-1.12, 1.82, -0.17), t, n)) { h = true; N = n; alb = vec3(0.32, 0.355, 0.385); }
    if (slab(o, i, vec3(1.12, 0.0, -0.43), vec3(2.22, 1.82, -0.17), t, n)) { h = true; N = n; alb = vec3(0.32, 0.355, 0.385); }
    if (slab(o, i, vec3(-2.26, -0.17, -1.76), vec3(2.36, 0.0, 0.58), t, n)) { h = true; N = n; alb = abs(o.x + d.x * t) < 0.56 ? vec3(0.24, 0.12, 0.08) : vec3(0.27, 0.25, 0.23); }
    vec3 lo = (uLeafInv * vec4(o, 1.0)).xyz, ld = (uLeafInv * vec4(d, 0.0)).xyz;
    if (slab(lo, 1.0 / (ld + vec3(1e-6)), vec3(-108.0, 0.0, -5.0), vec3(0.0, 196.0, -1.2), t, n)) { h = true; N = normalize((uLeaf * vec4(n, 0.0)).xyz); alb = vec3(0.016); }
    P = o + d * t; return h;
  }
  /** After dark the porch light falls on the gate and dies away along the walls. */
  float pool(vec3 p) { vec2 q = vec2(p.x - 0.05, (p.y - 0.95) * 0.75); return NIGHT == 0 ? 1.0 : 0.10 + 0.90 * exp(-dot(q, q) / 1.05); }
  vec3 lit(vec3 P, vec3 N) {
    vec3 e = uCol[1] * max(dot(N, uDir[1]), 0.0) * lookup(tS1, 1, P, N, 0.012);
    #if KEY == 0
      e += pool(P) * uCol[0] * max(dot(N, uDir[0]), 0.0) * lookup(tS0, 0, P, N, 0.012);
    #else
      e += uCol[4] * max(dot(N, uDir[2]), 0.0) * lookup(tS4, 4, P, N, 0.012);
    #endif
    #if NIGHT == 1
      vec3 l = uLampAt[LAMP] - P; float r2 = dot(l, l) + 0.01; l /= sqrt(r2);
      e += uLamp[LAMP] / r2 * max(dot(N, l), 0.0) * lookup(TLAMP, 2 + LAMP, P, N, 0.012);
    #endif
    return e / PI;
  }
  /** What a ray sees: the gate itself, a lit lamp, or the sky. */
  vec3 seen(vec3 o, vec3 d) {
    vec3 P, N, a; bool h = trace(o, d, P, N, a); float t = h ? distance(o, P) : 1e3; vec3 c = h ? a * lit(P, N) : sky(d);
    #if NIGHT == 1
    for (int k = 0; k < 2; k++) {
      vec3 m = o - vec3(k == 0 ? -0.86 : 0.86, 2.66, -0.30); float b = dot(m, d), q = b * b - dot(m, m) + 0.0174;
      if (q > 0.0 && -b > 0.02 && -b < t) c += vec3(5.2, 2.5, 0.72) * (0.35 + 0.65 * sqrt(max(q, 0.0)) / 0.132);
    }
    #endif
    return c;
  }

  /* ---- surfaces ---- */
  float D(float nh, float a) { float q = nh * nh * (a * a - 1.0) + 1.0; return a * a / (PI * q * q); }
  float Vis(float nv, float nl, float a) { return 0.5 / max(1e-4, mix(2.0 * nl * nv, nl + nv, a)); }
  vec3 F(float c, vec3 f0) { return f0 + (1.0 - f0) * pow(1.0 - c, 5.0); }
  void light(vec3 N, vec3 V, vec3 L, vec3 E, vec3 alb, vec3 f0, float a, inout vec3 dif, inout vec3 spc) {
    float nl = dot(N, L); if (nl <= 0.0) return;
    vec3 H = normalize(L + V); float nv = max(dot(N, V), 1e-3);
    dif += alb / PI * E * nl;
    spc += E * nl * D(max(dot(N, H), 0.0), a) * Vis(nv, nl, a) * F(max(dot(V, H), 0.0), f0);
  }
  mat3 basis(vec3 n) { vec3 a = abs(n.y) < 0.95 ? vec3(0, 1, 0) : vec3(1, 0, 0); vec3 t = normalize(cross(a, n)); return mat3(t, cross(n, t), n); }

  bool holed(vec3 o) {
    vec2 q = o.xy / vec2(0.92, 1.6); q.x += 0.5 * mod(floor(q.y), 2.0);
    vec2 f = (fract(q) - 0.5) * vec2(0.92, 1.6); return dot(f, f) < 0.1;
  }
  /** Tilts a normal by a height field read from the noise sheet. */
  vec3 bump(vec3 N, vec3 p, float s, float amt, int ch) {
    vec3 a = abs(N); vec2 q = a.x > a.y && a.x > a.z ? p.zy : a.y > a.z ? p.xz : p.xy;
    const float e = 1.0 / 1024.0;
    float l = max(0.0, log2(uPx * s * 1024.0));
    vec4 h0 = textureLod(tNoise, q * s, l), hx = textureLod(tNoise, q * s + vec2(e, 0), l), hy = textureLod(tNoise, q * s + vec2(0, e), l);
    vec2 g = ch == 0 ? vec2(hx.r - h0.r, hy.r - h0.r) : ch == 1 ? vec2(hx.g - h0.g, hy.g - h0.g) : vec2(hx.a - h0.a, hy.a - h0.a);
    g *= amt; vec3 t = a.x > a.y && a.x > a.z ? vec3(0, g.y, g.x) : a.y > a.z ? vec3(g.x, 0, g.y) : vec3(g.x, g.y, 0);
    return normalize(N - t);
  }

  void main() {
    #if KIND == 6
    if (holed(vO)) discard;
    #endif
    vec3 V = normalize(cameraPosition - vP); vec3 N = normalize(vN); if (dot(N, V) < 0.0) N = -N;
    vec3 G = N; float open = vAux.x, tint = vAux.y;
    vec4 rnd = fract(vec4(hash(gl_FragCoord.xy), hash(gl_FragCoord.yx + 17.3), hash(gl_FragCoord.xy + 91.7), hash(gl_FragCoord.yx + 43.1)) + uRand);

    /* The page the model stands on: only its shadow, and the light it spills, are drawn. */
    #if KIND == 10
      float s0 = lookup(tS0, 0, vP, N, 0.01), s1 = lookup(tS1, 1, vP, N, 0.01);
      float lost = dot(uCol[0] * max(uDir[0].y, 0.0) * (1.0 - s0) + uCol[1] * max(uDir[1].y, 0.0) * (1.0 - s1), vec3(0.333)) / uFull;
      vec3 spill = vec3(0.0);
      #if NIGHT == 1
        vec3 l = uLampAt[LAMP] - vP; float r2 = dot(l, l); spill += uLamp[LAMP] / r2 * l.y / sqrt(r2) * lookup(TLAMP, 2 + LAMP, vP, N, 0.01);
        spill += uCol[4] * max(uDir[2].y, 0.0) * lookup(tS4, 4, vP, N, 0.01);
        spill *= 0.012 * smoothstep(5.0, 1.5, length(vP.xz - vec2(0.0, 0.3)));
      #endif
      gl_FragColor = vec4(spill, lost * smoothstep(5.2, 2.2, length(vP.xz)));
    /* Amber glass: a thin tinted shell. Thicker to look through at its edges, bright where it mirrors. */
    #elif KIND == 9
      vec3 n = normalize(vN); bool back = dot(n, V) < 0.0; if (dot(n, V) < 0.0) n = -n;
      n = bump(n, vO, 0.012, 0.25, 1);
      float nv = clamp(dot(n, V), 0.03, 1.0); float low = smoothstep(0.17, 0.02, vP.y - 2.51);
      float path = 1.0 - exp(-(0.24 + 0.26 * low) / nv);
      vec3 R = reflect(-V, n); float f = 0.04 + 0.96 * pow(1.0 - nv, 5.0);
      vec3 refl = seen(vP + n * 0.004, R) * f * (back ? 0.35 : 1.0);
      vec3 body;
      #if NIGHT == 1
        // Lit from inside: the glass burns where the eye looks past the bulb and deepens to honey at the rim.
        vec3 c = vec3(vP.x < 0.0 ? -0.86 : 0.86, 2.635, -0.30); vec3 o = vP - c; float b = length(cross(V, o));
        body = vec3(0.60, 0.11, 0.0) * 0.30 + vec3(1.0, 0.33, 0.012) * 1.0 * exp(-b * b / 0.0034) + vec3(0.9, 0.22, 0.0) * 0.30 * exp(-dot(o.xz, o.xz) / 0.004);
        path = clamp(path * 1.1, 0.0, 0.92); refl *= vec3(0.5, 0.36, 0.26);
      #else
// Unlit: honey where it is thin, brown at the rim, with the sky caught as one soft window.
        vec3 o = vP - vec3(vP.x < 0.0 ? -0.86 : 0.86, 2.635, -0.30); float b = length(cross(V, o));
        body = mix(vec3(0.86, 0.36, 0.018), vec3(0.36, 0.10, 0.002), smoothstep(0.02, 0.135, b)) * (0.86 + 0.14 * n.y) * (back ? 1.0 : 0.9);
        path = clamp(path * (1.0 + 0.5 * smoothstep(0.05, 0.13, b)), 0.0, 0.95); refl *= 0.45;
        if (!back) { float s = dot(R, normalize(vec3(-0.92, 0.40, 0.2))); refl += vec3(1.0, 0.97, 0.92) * 0.42 * smoothstep(0.925, 0.965, s); }
        vec3 dd = vec3(0.0), ss = vec3(0.0); light(n, V, uDir[0], uCol[0], vec3(0.0), vec3(0.04), 0.018, dd, ss); if (!back) refl += min(ss, vec3(8.0));
      #endif
      gl_FragColor = vec4(body * path + refl, path);
    #else

    vec3 p = vP * 100.0; vec3 alb; float rough; float metal = 0.0; float f0d = 0.04;
    vec4 big = tri(p, G, 0.0019), mid = tri(p, G, 0.0093), fine = tri(p, G, 0.047);
    #if KIND == 0 || KIND == 1
      alb = KIND == 0 ? vec3(0.098, 0.117, 0.140) : vec3(0.325, 0.362, 0.392);
      // Two brushed coats over float-finished render, rained on and a little chalky.
      alb *= 0.97 + 0.13 * (big.g - 0.5) + 0.09 * (mid.b - 0.5) + 0.08 * (fine.r - 0.5);
      float streak = texture2D(tNoise, vec2((abs(G.z) > 0.5 ? p.x : p.z) * 0.013, p.y * 0.0011)).g;
      float top = KIND == 0 ? 226.0 : 158.0;
      alb *= 1.0 - 0.09 * smoothstep(0.5, 0.85, streak) * smoothstep(90.0, 0.0, top - p.y) * step(abs(G.y), 0.6);
      // Red dust thrown up by the rain along the foot.
      float dust = smoothstep(34.0, 0.0, p.y + (mid.g - 0.5) * 34.0) * 0.26;
      alb = mix(alb, vec3(0.235, 0.135, 0.085), dust);
      // Chalk and dust lying on upward faces.
      alb = mix(alb, vec3(0.30, 0.285, 0.265), smoothstep(0.55, 1.0, G.y) * (0.30 + 0.35 * mid.g));
      rough = 0.66 + 0.2 * mid.g; f0d = 0.035;
      N = bump(N, p, 0.0075, 3.2, 1); N = bump(N, p, 0.031, 3.0, 3); N = bump(N, p, 0.10, 1.9, 0);
      // Where a brush or a ladder has knocked the paint off a raised edge.
      float chip = smoothstep(0.80, 0.84, fine.g * 0.55 + mid.r * 0.2 + big.b * 0.42) * step(p.y, 252.0) * smoothstep(KIND == 0 ? 226.0 : 166.0, KIND == 0 ? 240.0 : 178.0, p.y);
      alb = mix(alb, vec3(0.34, 0.335, 0.32), chip * 0.3);
      alb *= mix(0.45, 1.0, open);
    #elif KIND == 2 || KIND == 6 || KIND == 7
      alb = vec3(0.0105, 0.0105, 0.0118); rough = 0.34 + 0.16 * mid.g; f0d = 0.05;
      float dust = smoothstep(0.25, 1.0, G.y) * 0.5 + (1.0 - open) * 0.18 + smoothstep(0.55, 0.85, big.g) * 0.10;
      alb = mix(alb, vec3(0.16, 0.12, 0.095), dust * (0.35 + 0.65 * fine.g)); rough = mix(rough, 0.85, dust);
      if (KIND == 7) { alb = vec3(0.014); rough = 0.5; }
      N = bump(N, vO, 0.06, 0.55, 1); N = bump(N, vO, 0.21, 0.10, 0);
    #elif KIND == 3
      metal = 1.0; alb = vec3(1.0, 0.655, 0.215); rough = 0.23 + 0.16 * fine.g;
      N = bump(N, vO, 0.055, 0.8, 1);
      alb = mix(vec3(0.30, 0.14, 0.035), alb, smoothstep(0.05, 0.72, open)); rough = mix(0.6, rough, smoothstep(0.1, 0.6, open));
    #elif KIND == 4
      alb = mix(vec3(0.235, 0.098, 0.062), vec3(0.33, 0.165, 0.105), tint) * (0.78 + 0.5 * mid.g) * (0.86 + 0.34 * fine.r);
      alb = mix(alb, vec3(0.30, 0.22, 0.16), 0.22 * big.g + 0.25 * smoothstep(0.6, 0.9, mid.b));
      if (p.y < -0.7) alb = vec3(0.12, 0.085, 0.06);
      rough = 0.78; N = bump(N, p, 0.05, 2.6, 1); N = bump(N, p, 0.16, 1.5, 0);
    #elif KIND == 8
      alb = NIGHT == 1 ? vec3(1.0) : vec3(0.93, 0.60, 0.16); rough = 0.35;
    #else
      alb = KIND == 11 ? mix(vec3(0.30, 0.285, 0.265), vec3(0.37, 0.35, 0.325), tint) : vec3(0.265, 0.245, 0.225);
      alb *= 0.74 + 0.34 * big.g + 0.22 * (mid.b - 0.3) + 0.18 * (fine.r - 0.5);
      alb = mix(alb, vec3(0.25, 0.155, 0.10), 0.30 * smoothstep(0.45, 0.8, big.b));
      rough = 0.80; N = bump(N, p, 0.017, 2.4, 1); N = bump(N, p, 0.11, 2.2, 0);
    #endif
    vec3 f0 = mix(vec3(f0d), alb, metal); vec3 dalb = alb * (1.0 - metal); float a = max(0.02, rough * rough);
    vec3 dif = vec3(0.0), spc = vec3(0.0);

    #if KEY == 0
      light(N, V, uDir[0], pool(vP) * uCol[0] * lookup(tS0, 0, vP, G, 0.004), dalb, f0, max(a, 0.06), dif, spc);
    #else
      light(N, V, uDir[2], uCol[4] * lookup(tS4, 4, vP, G, 0.004), dalb, f0, max(a, 0.06), dif, spc);
    #endif
    dif += dalb / PI * uCol[1] * max(dot(N, uDir[1]), 0.0) * lookup(tS1, 1, vP, G, 0.004);
    #if NIGHT == 1
    {
      vec3 l = uLampAt[LAMP] - vP; float r2 = dot(l, l) + 0.02; l /= sqrt(r2);
      light(N, V, l, uLamp[LAMP] / r2 * lookup(TLAMP, 2 + LAMP, vP, G, 0.004), dalb, f0, max(a, 0.05), dif, spc);
    }
    // The lit air around each lamp, washing down over the caps and posts.
    for (int k = 0; k < 2; k++) {
      vec3 l = vec3(k == 0 ? -0.86 : 0.86, 2.70, -0.02) - vP; float r2 = dot(l, l); float w = 0.5 + 0.5 * dot(N, l / sqrt(r2));
      dif += dalb / PI * vec3(1.0, 0.46, 0.14) * 1.25 * w * w / (0.10 + r2 * r2 * 0.75);
    }
    #endif
    // One bounce of light off everything around it.
    #if BOUNCE == 1 && KIND != 3
    {
      float ph = 6.2831853 * rnd.x, r = sqrt(rnd.y); vec3 d = basis(N) * vec3(r * cos(ph), r * sin(ph), sqrt(1.0 - rnd.y));
      vec3 P2, N2, a2; if (dot(d, G) > 0.0 && trace(vP + G * 0.004, d, P2, N2, a2)) dif += 2.0 * dalb * a2 * lit(P2, N2);
    }
    #endif
    // One mirrored ray, scattered by how rough the surface is. Matt ones are asked one time in four.
    #if MIRROR > 0
    {
      float ph = 6.2831853 * rnd.z, c = sqrt((1.0 - rnd.w) / (1.0 + (a * a - 1.0) * rnd.w)), s = sqrt(max(0.0, 1.0 - c * c));
      vec3 H = basis(N) * vec3(s * cos(ph), s * sin(ph), c); vec3 L = reflect(-V, H);
      float nl = dot(N, L), nv = max(dot(N, V), 1e-3), vh = max(dot(V, H), 1e-3), nh = max(dot(N, H), 1e-3);
      if (nl > 0.0 && dot(L, G) > 0.0) spc += float(MIRROR) * min(vec3(MIRROR > 1 ? 0.9 : 6.0), seen(vP + G * 0.004, L)) * F(vh, f0) * min(4.0, Vis(nv, nl, a) * 4.0 * vh * nl / nh);
    }
    #endif
    spc *= mix(0.25, 1.0, smoothstep(0.1, 0.8, open));
    vec3 c = dif * mix(0.6, 1.0, open) + spc;
    if (KIND == 8) c = NIGHT == 1 ? vec3(12.0, 6.3, 1.6) * (0.12 + 0.88 * pow(max(dot(N, V), 0.0), 1.5)) : c + alb * 0.12;
    if (any(isnan(c)) || any(isinf(c))) c = vec3(0.0);
    gl_FragColor = vec4(min(c, vec3(40.0)), 1.0);
    #endif
  }
`;

/** Blends each sample into the running mean. */
export const MEAN = /* glsl */ `
  precision highp float; uniform sampler2D tNew, tOld; uniform float uN; varying vec2 vUv;
  void main() { gl_FragColor = mix(texture2D(tOld, vUv), texture2D(tNew, vUv), 1.0 / uN); }
`;

/** Film: the lamps' halo, a filmic curve, and straight alpha for the page to show through. */
export const FINISH = /* glsl */ `
  precision highp float; uniform sampler2D tNew; uniform float uExposure, uNight; uniform vec4 uCrop; uniform vec2 uLampPx[2]; uniform float uAspect; varying vec2 vUv;
  float hash(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
  vec3 film(vec3 x) {
    const mat3 A = mat3(0.59719, 0.07600, 0.02840, 0.35458, 0.90834, 0.13383, 0.04823, 0.01566, 0.83777);
    const mat3 B = mat3(1.60475, -0.10208, -0.00327, -0.53108, 1.10813, -0.07276, -0.07367, -0.00605, 1.07602);
    x = A * x; x = (x * (x + 0.0245786) - 0.000090537) / (x * (0.983729 * x + 0.4329510) + 0.238081); return clamp(B * x, 0.0, 1.0);
  }
  void main() {
    vec4 c = texture2D(tNew, vUv); float al = clamp(c.a, 0.0, 1.0);
    vec2 f = vec2(uCrop.x + vUv.x * uCrop.z, uCrop.y + (1.0 - vUv.y) * uCrop.w);
    vec3 halo = vec3(0.0);
    if (uNight > 0.5) for (int k = 0; k < 2; k++) {
      float d = length((f - uLampPx[k]) * vec2(uAspect, 1.0));
      halo += vec3(1.0, 0.42, 0.10) * (0.10 * exp(-d * d / 0.0030) + 0.085 * exp(-d / 0.05));
    }
    halo *= 1.0 - 0.72 * al; // the haze is in the air behind, not in front
    vec3 rgb = film((c.rgb + halo) * uExposure); rgb = mix(12.92 * rgb, 1.055 * pow(max(rgb, 1e-5), vec3(1.0 / 2.4)) - 0.055, step(0.0031308, rgb));
    // Light added over the page has to carry some cover of its own once it leaves as a picture.
    float glow = max(rgb.r, max(rgb.g, rgb.b)); float cover = al + (1.0 - al) * glow;
    vec3 straight = cover > 0.001 ? mix(rgb / max(glow, 0.001), rgb, clamp(al / cover, 0.0, 1.0)) : vec3(0.0);
    float n = (hash(gl_FragCoord.xy) + hash(gl_FragCoord.xy + 37.0) - 1.0) / 255.0;
    gl_FragColor = vec4(clamp(straight + n, 0.0, 1.0), clamp(cover + n * step(0.001, cover), 0.0, 1.0));
  }
`;
