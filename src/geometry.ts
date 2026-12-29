/* mesh building. Vertex = position 3, normal 3, colour 3 + material id */
const VSTRIDE = 10, ISTRIDE = 16;
/* a negative colour means "use the instance tint" scaled by its magnitude */
const TINT = (k = 1): V3 => [-k, -k, -k];

interface Mesh { vbo: WebGLBuffer; count: number; radius: number; }
type Xf = (p: V3, n: V3) => [V3, V3];

class MeshBuilder {
  d: number[] = []; col: V3 = [1, 1, 1]; mat = 0; private xf: Xf[] = [];
  set(mat: number, col: V3) { this.mat = mat; this.col = col; return this; }
  /* run fn with every vertex moved by f */
  with(f: Xf, fn: () => void) { this.xf.push(f); fn(); this.xf.pop(); return this; }
  at(x: number, y: number, z: number, fn: () => void, ry = 0, rx = 0, rz = 0) {
    const rot = (v: V3): V3 => {
      let [a, b, c] = v, s: number, k: number;
      if (rz) { s = Math.sin(rz); k = Math.cos(rz);[a, b] = [a * k - b * s, a * s + b * k]; }
      if (rx) { s = Math.sin(rx); k = Math.cos(rx);[b, c] = [b * k - c * s, b * s + c * k]; }
      if (ry) { s = Math.sin(ry); k = Math.cos(ry);[a, c] = [a * k + c * s, -a * s + c * k]; }
      return [a, b, c];
    };
    return this.with((p, n) => { const q = rot(p); return [[q[0] + x, q[1] + y, q[2] + z], rot(n)]; }, fn);
  }
  v(p: V3, n: V3, col = this.col) {
    for (let i = this.xf.length - 1; i >= 0; i--) [p, n] = this.xf[i](p, n);
    this.d.push(p[0], p[1], p[2], n[0], n[1], n[2], col[0], col[1], col[2], this.mat);
  }
  tri(a: V3, b: V3, c: V3, na?: V3, nb?: V3, nc?: V3) {
    const f = na || vnorm(vcross(vsub(b, a), vsub(c, a)));
    this.v(a, f); this.v(b, nb || f); this.v(c, nc || f);
  }
  quad(a: V3, b: V3, c: V3, d: V3) { this.tri(a, b, c); this.tri(a, c, d); }
  /* grid of points with smooth normals; wrap closes the second axis */
  grid(P: V3[][], wrap = false, flip = false, colAt?: (i: number, j: number) => V3) {
    const R = P.length, C = P[0].length;
    const nrm = P.map((row, i) => row.map((_, j) => {
      const a = P[Math.min(R - 1, i + 1)][j], b = P[Math.max(0, i - 1)][j];
      const c = row[wrap ? (j + 1) % C : Math.min(C - 1, j + 1)], d = row[wrap ? (j + C - 1) % C : Math.max(0, j - 1)];
      const n = vnorm(vcross(vsub(c, d), vsub(a, b))); return (flip ? [-n[0], -n[1], -n[2]] : n) as V3;
    }));
    for (let i = 0; i < R - 1; i++) for (let j = 0; j < (wrap ? C : C - 1); j++) {
      const k = (j + 1) % C, put = (a: number, b: number) => this.v(P[a][b], nrm[a][b], colAt ? colAt(a, b) : this.col);
      put(i, j); put(i + 1, j); put(i, k); put(i, k); put(i + 1, j); put(i + 1, k);
    }
  }
  /* box with rounded edges, so light catches them */
  box(w: number, h: number, d: number, r = 0, seg = 2) {
    const H = [w / 2, h / 2, d / 2]; r = Math.min(r, H[0] * .98, H[1] * .98, H[2] * .98);
    const axis = (half: number) => { if (r <= 0) return [-half, half]; const a: number[] = []; for (let i = 0; i <= seg; i++) a.push(-half + r * i / seg); for (let i = 0; i <= seg; i++) a.push(half - r + r * i / seg); return a; };
    for (let f = 0; f < 6; f++) {
      const ax = f >> 1, s = f & 1 ? -1 : 1, u = (ax + 1) % 3, v = (ax + 2) % 3, U = axis(H[u]), V = axis(H[v]);
      const pt = (i: number, j: number): [V3, V3] => {
        const p: V3 = [0, 0, 0]; p[ax] = s * H[ax]; p[u] = U[i]; p[v] = V[j];
        if (r <= 0) { const n: V3 = [0, 0, 0]; n[ax] = s; return [p, n]; }
        const q = p.map((x, k) => clamp(x, -H[k] + r, H[k] - r)) as V3, n = vnorm(vsub(p, q));
        return [[q[0] + n[0] * r, q[1] + n[1] * r, q[2] + n[2] * r], n];
      };
      for (let i = 0; i < U.length - 1; i++) for (let j = 0; j < V.length - 1; j++) {
        const a = pt(i, j), b = pt(i + 1, j), c = pt(i + 1, j + 1), e = pt(i, j + 1);
        for (const q of [a, b, c, a, c, e]) this.v(q[0], q[1]);
      }
    }
  }
  /* rod or cone from a to b */
  cyl(a: V3, b: V3, r0: number, r1 = r0, sides = 10, caps = true) {
    const ax = vnorm(vsub(b, a)), u = vnorm(vcross(ax, Math.abs(ax[1]) < .9 ? [0, 1, 0] : [1, 0, 0])), w = vcross(ax, u);
    const len = Math.hypot(...vsub(b, a)), slope = (r0 - r1) / (len || 1);
    const ring = (c: V3, r: number, i: number): [V3, V3] => {
      const t = i / sides * 2 * PI, n: V3 = [u[0] * Math.cos(t) + w[0] * Math.sin(t), u[1] * Math.cos(t) + w[1] * Math.sin(t), u[2] * Math.cos(t) + w[2] * Math.sin(t)];
      return [[c[0] + n[0] * r, c[1] + n[1] * r, c[2] + n[2] * r], vnorm([n[0] + ax[0] * slope, n[1] + ax[1] * slope, n[2] + ax[2] * slope])];
    };
    for (let i = 0; i < sides; i++) {
      const p = ring(a, r0, i), q = ring(a, r0, i + 1), s = ring(b, r1, i + 1), t = ring(b, r1, i);
      for (const k of [p, q, s, p, s, t]) this.v(k[0], k[1]);
      if (caps) {
        const na: V3 = [-ax[0], -ax[1], -ax[2]];
        if (r0 > 0) { this.v(a, na); this.v(q[0], na); this.v(p[0], na); }
        if (r1 > 0) { this.v(b, ax); this.v(t[0], ax); this.v(s[0], ax); }
      }
    }
  }
  /* smooth tube through control points (Catmull-Rom) */
  tube(pts: V3[], r: number, sides = 8, sub = 6) {
    const P: V3[] = [], n = pts.length;
    const at = (i: number) => pts[clamp(i, 0, n - 1)];
    for (let i = 0; i < n - 1; i++) for (let k = 0; k < (i === n - 2 ? sub + 1 : sub); k++) {
      const t = k / sub, a = at(i - 1), b = at(i), c = at(i + 1), d = at(i + 2);
      P.push([0, 1, 2].map(j => .5 * (2 * b[j] + (-a[j] + c[j]) * t + (2 * a[j] - 5 * b[j] + 4 * c[j] - d[j]) * t * t + (-a[j] + 3 * b[j] - 3 * c[j] + d[j]) * t * t * t)) as V3);
    }
    let u: V3 = null;
    const rings = P.map((p, i) => {
      const ax = vnorm(vsub(P[Math.min(P.length - 1, i + 1)], P[Math.max(0, i - 1)]));
      if (!u) u = vnorm(vcross(ax, Math.abs(ax[1]) < .9 ? [0, 1, 0] : [1, 0, 0]));
      const k = vdot(u, ax); u = vnorm([u[0] - ax[0] * k, u[1] - ax[1] * k, u[2] - ax[2] * k]);
      const w = vcross(ax, u);
      return Array.from({ length: sides }, (_, j) => { const t = j / sides * 2 * PI; return [p[0] + (u[0] * Math.cos(t) + w[0] * Math.sin(t)) * r, p[1] + (u[1] * Math.cos(t) + w[1] * Math.sin(t)) * r, p[2] + (u[2] * Math.cos(t) + w[2] * Math.sin(t)) * r] as V3; });
    });
    this.grid(rings, true, false);
  }
  /* ellipsoid, or a patch of one (lat/lon ranges in radians, lon 0 = +z) */
  ball(c: V3, rx: number, ry: number, rz: number, seg = 16, rings = 10, lat0 = -PI / 2, lat1 = PI / 2, lon0 = 0, lon1 = 2 * PI) {
    const at = (i: number, j: number): [V3, V3] => {
      const la = lat0 + (lat1 - lat0) * i / rings, lo = lon0 + (lon1 - lon0) * j / seg;
      const n: V3 = [Math.cos(la) * Math.sin(lo), Math.sin(la), Math.cos(la) * Math.cos(lo)];
      return [[c[0] + n[0] * rx, c[1] + n[1] * ry, c[2] + n[2] * rz], vnorm([n[0] / rx, n[1] / ry, n[2] / rz])];
    };
    for (let i = 0; i < rings; i++) for (let j = 0; j < seg; j++) {
      const a = at(i, j), b = at(i, j + 1), d = at(i + 1, j), e = at(i + 1, j + 1);
      for (const q of [a, b, e, a, e, d]) this.v(q[0], q[1]);
    }
  }
  /* body shell: stations of [z, half width, bottom, top], superellipse cross-section */
  loft(st: number[][], ns: number, nr: number, pow: number, x = 0) {
    const L = st.length, ey = 2 / pow, rings: V3[][] = [];
    const CR = (a: number, b: number, c: number, d: number, t: number) => .5 * (2 * b + (-a + c) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (-a + 3 * b - 3 * c + d) * t * t * t);
    for (let i = 0; i <= ns; i++) {
      const u = i / ns * (L - 1), k = Math.min(L - 2, u | 0), t = u - k;
      const v = [0, 1, 2, 3].map(j => CR(st[Math.max(0, k - 1)][j], st[k][j], st[k + 1][j], st[Math.min(L - 1, k + 2)][j], t));
      const ym = (v[2] + v[3]) / 2, hh = (v[3] - v[2]) / 2;
      rings.push(Array.from({ length: nr }, (_, j) => { const a = j / nr * 2 * PI, c = Math.cos(a), s = Math.sin(a); return [x + v[1] * Math.sign(c) * Math.abs(c) ** ey, ym + hh * Math.sign(s) * Math.abs(s) ** ey, v[0]] as V3; }));
    }
    /* stations may run towards -z; keep the normals pointing out */
    const flip = st[0][0] > st[L - 1][0];
    this.grid(rings, true, flip);
    [0, ns].forEach(r => {
      const R = rings[r], c: V3 = [x, R.reduce((s, p) => s + p[1], 0) / nr, R[0][2]], n: V3 = [0, 0, (r === 0) === flip ? 1 : -1];
      for (let j = 0; j < nr; j++) { this.v(c, n); this.v(R[j], n); this.v(R[(j + 1) % nr], n); }
    });
  }
  /* surface of revolution round the x axis; profile points are [radius, x] */
  lathe(prof: number[][], seg: number) {
    const rings = prof.map(([r, x]) => Array.from({ length: seg }, (_, j) => { const a = j / seg * 2 * PI; return [x, Math.cos(a) * r, Math.sin(a) * r] as V3; }));
    this.grid(rings, true, false);
  }
  /* wing element across x with an aerofoil section; tips curve by `lift` */
  wing(x0: number, x1: number, y: number, z: number, chord: number, thick: number, angle: number, lift = 0, segs = 12) {
    const sec: [number, number][] = [];
    for (let i = 0; i <= 12; i++) { const a = i / 12 * 2 * PI, u = .5 + .5 * Math.cos(a), th = thick * 2.6 * Math.sqrt(u) * (1 - u) * (Math.sin(a) >= 0 ? 1 : -.45); sec.push([(u - .5) * -chord, th]); }
    const rings: V3[][] = [];
    for (let i = 0; i <= segs; i++) {
      const t = i / segs, X = lerp(x0, x1, t), e = Math.abs(t - .5) * 2, up = lift * e * e * e;
      rings.push(sec.map(([cz, cy]) => [X, y + up + cy * Math.cos(angle) - cz * Math.sin(angle), z + cz * Math.cos(angle) + cy * Math.sin(angle)] as V3));
    }
    this.grid(rings, false, true);
  }
  /* flat plate from a side outline of [z, y] points, given thickness along x */
  plate(x: number, outline: number[][], th: number) {
    const n = outline.length, cz = outline.reduce((s, p) => s + p[0], 0) / n, cy = outline.reduce((s, p) => s + p[1], 0) / n;
    for (let i = 0; i < n; i++) {
      const a = outline[i], b = outline[(i + 1) % n];
      for (const s of [1, -1]) this.tri([x + s * th / 2, cy, cz], [x + s * th / 2, a[1], a[0]], [x + s * th / 2, b[1], b[0]], [s, 0, 0], [s, 0, 0], [s, 0, 0]);
      this.quad([x - th / 2, a[1], a[0]], [x + th / 2, a[1], a[0]], [x + th / 2, b[1], b[0]], [x - th / 2, b[1], b[0]]);
    }
  }
  build(): Mesh {
    const vbo = gl.createBuffer(); gl.bindVertexArray(null); gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(this.d), gl.STATIC_DRAW);
    let r = 0; for (let i = 0; i < this.d.length; i += VSTRIDE) r = Math.max(r, Math.hypot(this.d[i], this.d[i + 1], this.d[i + 2]));
    return { vbo, count: this.d.length / VSTRIDE, radius: r };
  }
}

/* a mesh plus its own instance buffer */
class Batch {
  vao = gl.createVertexArray(); buf = gl.createBuffer(); n = 0; data: Float32Array;
  cx = 0; cy = 0; cz = 0; r = 1e9; gi = true;
  constructor(public mesh: Mesh, capacity: number) {
    this.data = new Float32Array(capacity * ISTRIDE);
    gl.bindVertexArray(this.vao); gl.bindBuffer(gl.ARRAY_BUFFER, mesh.vbo);
    const attr = (loc: number, size: number, stride: number, off: number, div: number) => { gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, size, gl.FLOAT, false, stride * 4, off * 4); gl.vertexAttribDivisor(loc, div); };
    attr(0, 3, VSTRIDE, 0, 0); attr(1, 3, VSTRIDE, 3, 0); attr(2, 4, VSTRIDE, 6, 0);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.buf); gl.bufferData(gl.ARRAY_BUFFER, this.data.byteLength, gl.DYNAMIC_DRAW);
    for (let i = 0; i < 4; i++) attr(3 + i, 4, ISTRIDE, i * 4, 1);
    gl.bindVertexArray(null);
  }
  /* rows of a 3x4 matrix, then tint rgb + a */
  push(m: M4, tint: V3, a = 0) {
    const o = this.n++ * ISTRIDE, d = this.data;
    d[o] = m[0]; d[o + 1] = m[4]; d[o + 2] = m[8]; d[o + 3] = m[12];
    d[o + 4] = m[1]; d[o + 5] = m[5]; d[o + 6] = m[9]; d[o + 7] = m[13];
    d[o + 8] = m[2]; d[o + 9] = m[6]; d[o + 10] = m[10]; d[o + 11] = m[14];
    d[o + 12] = tint[0]; d[o + 13] = tint[1]; d[o + 14] = tint[2]; d[o + 15] = a;
  }
  upload() { gl.bindBuffer(gl.ARRAY_BUFFER, this.buf); gl.bufferSubData(gl.ARRAY_BUFFER, 0, this.data, 0, this.n * ISTRIDE); }
  draw() { if (!this.n) return; gl.bindVertexArray(this.vao); gl.drawArraysInstanced(gl.TRIANGLES, 0, this.mesh.count, this.n); }
  dispose() { gl.deleteVertexArray(this.vao); gl.deleteBuffer(this.buf); }
}

/* translation, yaw (then optional pitch and roll) and scale */
function place(x: number, y: number, z: number, ry = 0, sx = 1, sy = sx, sz = sx, rx = 0, rz = 0): M4 {
  const cy = Math.cos(ry), s = Math.sin(ry), cx = Math.cos(rx), sn = Math.sin(rx), cr = Math.cos(rz), sr = Math.sin(rz);
  return new Float32Array([
    (cy * cr + s * sn * sr) * sx, cx * sr * sx, (-s * cr + cy * sn * sr) * sx, 0,
    (-cy * sr + s * sn * cr) * sy, cx * cr * sy, (s * sr + cy * sn * cr) * sy, 0,
    s * cx * sz, -sn * sz, cy * cx * sz, 0, x, y, z, 1]);
}
