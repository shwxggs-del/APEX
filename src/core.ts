/* Apex Rush – maths and WebGL 2 helpers. All files share one global scope (no modules). */
type V3 = [number, number, number];
type M4 = Float32Array;

const PI = Math.PI;
const clamp = (v: number, a: number, b: number) => v < a ? a : v > b ? b : v;
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const smooth = (a: number, b: number, x: number) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const wrapAngle = (a: number) => { while (a > PI) a -= 2 * PI; while (a < -PI) a += 2 * PI; return a; };
/* seeded random, so every load of a track builds the same world */
function makeRng(seed: number) {
  return () => { seed = seed + 0x6d2b79f5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
}
/* sRGB hex to linear rgb */
const lin = (hex: number): V3 => [hex >> 16 & 255, hex >> 8 & 255, hex & 255].map(c => { const s = c / 255; return s <= .04045 ? s / 12.92 : ((s + .055) / 1.055) ** 2.4; }) as V3;
const mulC = (c: V3, k: number): V3 => [c[0] * k, c[1] * k, c[2] * k];

const vadd = (a: V3, b: V3): V3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const vsub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const vdot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const vcross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const vnorm = (a: V3): V3 => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };

const m4 = {
  create: (): M4 => new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]),
  mul(a: M4, b: M4, o: M4 = new Float32Array(16)): M4 {
    for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++)
      o[c * 4 + r] = a[r] * b[c * 4] + a[4 + r] * b[c * 4 + 1] + a[8 + r] * b[c * 4 + 2] + a[12 + r] * b[c * 4 + 3];
    return o;
  },
  perspective(fovDeg: number, asp: number, n: number, f: number): M4 {
    const t = 1 / Math.tan(fovDeg * PI / 360), o = new Float32Array(16);
    o[0] = t / asp; o[5] = t; o[10] = (f + n) / (n - f); o[11] = -1; o[14] = 2 * f * n / (n - f); return o;
  },
  ortho(l: number, r: number, b: number, t: number, n: number, f: number): M4 {
    const o = m4.create(); o[0] = 2 / (r - l); o[5] = 2 / (t - b); o[10] = -2 / (f - n);
    o[12] = -(r + l) / (r - l); o[13] = -(t + b) / (t - b); o[14] = -(f + n) / (f - n); return o;
  },
  lookAt(e: V3, c: V3, up: V3): M4 {
    const z = vnorm(vsub(e, c)), x = vnorm(vcross(up, z)), y = vcross(z, x);
    return new Float32Array([x[0], y[0], z[0], 0, x[1], y[1], z[1], 0, x[2], y[2], z[2], 0, -vdot(x, e), -vdot(y, e), -vdot(z, e), 1]);
  },
  invert(a: M4): M4 {
    const [a00, a01, a02, a03, a10, a11, a12, a13, a20, a21, a22, a23, a30, a31, a32, a33] = a as unknown as number[];
    const b00 = a00 * a11 - a01 * a10, b01 = a00 * a12 - a02 * a10, b02 = a00 * a13 - a03 * a10, b03 = a01 * a12 - a02 * a11,
      b04 = a01 * a13 - a03 * a11, b05 = a02 * a13 - a03 * a12, b06 = a20 * a31 - a21 * a30, b07 = a20 * a32 - a22 * a30,
      b08 = a20 * a33 - a23 * a30, b09 = a21 * a32 - a22 * a31, b10 = a21 * a33 - a23 * a31, b11 = a22 * a33 - a23 * a32;
    const d = 1 / (b00 * b11 - b01 * b10 + b02 * b09 + b03 * b08 - b04 * b07 + b05 * b06);
    return new Float32Array([
      (a11 * b11 - a12 * b10 + a13 * b09) * d, (a02 * b10 - a01 * b11 - a03 * b09) * d, (a31 * b05 - a32 * b04 + a33 * b03) * d, (a22 * b04 - a21 * b05 - a23 * b03) * d,
      (a12 * b08 - a10 * b11 - a13 * b07) * d, (a00 * b11 - a02 * b08 + a03 * b07) * d, (a32 * b02 - a30 * b05 - a33 * b01) * d, (a20 * b05 - a22 * b02 + a23 * b01) * d,
      (a10 * b10 - a11 * b08 + a13 * b06) * d, (a01 * b08 - a00 * b10 - a03 * b06) * d, (a30 * b04 - a31 * b02 + a33 * b00) * d, (a21 * b02 - a20 * b04 - a23 * b00) * d,
      (a11 * b07 - a10 * b09 - a12 * b06) * d, (a00 * b09 - a01 * b07 + a02 * b06) * d, (a31 * b01 - a30 * b03 - a32 * b00) * d, (a20 * b03 - a21 * b01 + a22 * b00) * d]);
  },
  /* 6 frustum planes of a view-projection matrix, for culling */
  planes(m: M4): number[][] {
    const P: number[][] = [];
    for (let i = 0; i < 3; i++) for (const s of [1, -1]) {
      const p = [m[3] + s * m[i], m[7] + s * m[4 + i], m[11] + s * m[8 + i], m[15] + s * m[12 + i]], l = Math.hypot(p[0], p[1], p[2]);
      P.push(p.map(v => v / l));
    }
    return P;
  }
};

/* ---------- WebGL ---------- */
let gl: WebGL2RenderingContext;

class Program {
  p: WebGLProgram; private loc: Record<string, WebGLUniformLocation> = {};
  constructor(vs: string, fs: string, label = '') {
    const sh = (type: number, src: string) => {
      const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) {
        const log = gl.getShaderInfoLog(s), line = +(log.match(/0:(\d+)/) || [])[1];
        throw new Error('Shader ' + label + ': ' + log + (line ? '\n> ' + src.split('\n')[line - 1] : ''));
      }
      return s;
    };
    this.p = gl.createProgram();
    gl.attachShader(this.p, sh(gl.VERTEX_SHADER, vs)); gl.attachShader(this.p, sh(gl.FRAGMENT_SHADER, fs));
    gl.linkProgram(this.p);
    if (!gl.getProgramParameter(this.p, gl.LINK_STATUS)) throw new Error('Link ' + label + ': ' + gl.getProgramInfoLog(this.p));
  }
  use() { gl.useProgram(this.p); return this; }
  at(n: string) { return n in this.loc ? this.loc[n] : (this.loc[n] = gl.getUniformLocation(this.p, n)); }
  i(n: string, v: number) { gl.uniform1i(this.at(n), v); return this; }
  f(n: string, x: number, y?: number, z?: number, w?: number) {
    const l = this.at(n);
    if (y === undefined) gl.uniform1f(l, x); else if (z === undefined) gl.uniform2f(l, x, y); else if (w === undefined) gl.uniform3f(l, x, y, z); else gl.uniform4f(l, x, y, z, w);
    return this;
  }
  v3(n: string, v: V3) { gl.uniform3f(this.at(n), v[0], v[1], v[2]); return this; }
  m(n: string, v: M4 | M4[]) {
    if (Array.isArray(v)) { const a = new Float32Array(16 * v.length); v.forEach((x, i) => a.set(x, i * 16)); gl.uniformMatrix4fv(this.at(n), false, a); }
    else gl.uniformMatrix4fv(this.at(n), false, v);
    return this;
  }
  t(n: string, unit: number, tex: WebGLTexture, target: number = gl.TEXTURE_2D) {
    gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(target, tex); gl.uniform1i(this.at(n), unit); return this;
  }
}

function makeTex(w: number, h: number, fmt: number, filter: number = gl.LINEAR, wrap: number = gl.CLAMP_TO_EDGE): WebGLTexture {
  const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); gl.texStorage2D(gl.TEXTURE_2D, 1, fmt, w, h);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, filter); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, filter);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, wrap); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, wrap);
  return t;
}
function makeFbo(color: WebGLTexture, depth?: WebGLTexture): WebGLFramebuffer {
  const f = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, f);
  if (color) gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, color, 0);
  if (depth) gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, depth, 0);
  return f;
}
function bindTarget(fbo: WebGLFramebuffer, w: number, h: number) { gl.bindFramebuffer(gl.FRAMEBUFFER, fbo); gl.viewport(0, 0, w, h); }
/* one triangle that covers the screen; the vertex shader builds it from gl_VertexID */
let emptyVao: WebGLVertexArrayObject;
function fullscreen() { gl.bindVertexArray(emptyVao); gl.drawArrays(gl.TRIANGLES, 0, 3); }
