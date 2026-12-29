/* smoke, dust, sparks, rubber, debris, flames and floating motes; and the tyre marks left on the road */
const PK = { SMOKE: 0, SPARK: 1, CHUNK: 2, GLOW: 3 };
interface Particle { x: number; y: number; z: number; vx: number; vy: number; vz: number; t: number; life: number; s0: number; s1: number; col: V3; a: number; kind: number; grav: number; drag: number; seed: number; }

const Particles = {
  MAX: 3000, list: [] as Particle[], buf: null as WebGLBuffer, vao: null as WebGLVertexArrayObject, data: new Float32Array(3000 * 12),
  init() {
    this.vao = gl.createVertexArray(); this.buf = gl.createBuffer(); gl.bindVertexArray(this.vao); gl.bindBuffer(gl.ARRAY_BUFFER, this.buf);
    gl.bufferData(gl.ARRAY_BUFFER, this.data.byteLength, gl.DYNAMIC_DRAW);
    for (let i = 0; i < 3; i++) { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, 4, gl.FLOAT, false, 48, i * 16); gl.vertexAttribDivisor(i, 1); }
    gl.bindVertexArray(null);
  },
  clear() { this.list.length = 0; },
  emit(kind: number, x: number, y: number, z: number, vx: number, vy: number, vz: number, life: number, s0: number, s1: number, col: V3, a: number, grav = 0, drag = 0) {
    if (this.list.length >= this.MAX) this.list.shift();
    this.list.push({ x, y, z, vx, vy, vz, t: 0, life, s0, s1, col, a, kind, grav, drag, seed: Math.random() * .999 });
  },
  update(dt: number) {
    const L = this.list as Particle[]; let n = 0;
    for (const p of L) {
      p.t += dt; if (p.t >= p.life) continue;
      const k = Math.exp(-p.drag * dt); p.vx *= k; p.vy = p.vy * k - p.grav * dt; p.vz *= k;
      p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
      if (p.y < .03 && p.grav > 0) { p.y = .03; p.vy = Math.abs(p.vy) > 1 ? -p.vy * .35 : 0; p.vx *= .7; p.vz *= .7; }
      if (p.kind === PK.CHUNK && p.y > .04) p.seed = (p.seed + dt * 2) % .999;
      L[n++] = p;
    }
    L.length = n;
  },
  draw(eye: V3) {
    const L = this.list as Particle[], n = L.length; if (!n) return;
    const d = (p: Particle) => (p.x - eye[0]) ** 2 + (p.y - eye[1]) ** 2 + (p.z - eye[2]) ** 2;
    L.sort((a, b) => d(b) - d(a));
    const D = this.data;
    L.forEach((p, i) => {
      const u = p.t / p.life, o = i * 12, fade = p.kind === PK.SMOKE ? Math.min(1, u * 8) * (1 - u) : p.kind === PK.CHUNK ? Math.min(1, (1 - u) * 4) : Math.min(1, (1 - u) * 1.8) * Math.min(1, u * 12 + .4);
      D[o] = p.x; D[o + 1] = p.y; D[o + 2] = p.z; D[o + 3] = lerp(p.s0, p.s1, Math.sqrt(u));
      D[o + 4] = p.col[0]; D[o + 5] = p.col[1]; D[o + 6] = p.col[2]; D[o + 7] = p.a * fade;
      D[o + 8] = p.vx; D[o + 9] = p.vy; D[o + 10] = p.vz; D[o + 11] = p.kind + p.seed;
    });
    gl.bindVertexArray(this.vao); gl.bindBuffer(gl.ARRAY_BUFFER, this.buf); gl.bufferSubData(gl.ARRAY_BUFFER, 0, D, 0, n * 12);
    gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, n);
  }
};

const Skids = {
  MAX: 3200, i: 0, used: 0, buf: null as WebGLBuffer, vao: null as WebGLVertexArrayObject, quad: new Float32Array(24),
  init() {
    this.vao = gl.createVertexArray(); this.buf = gl.createBuffer(); gl.bindVertexArray(this.vao); gl.bindBuffer(gl.ARRAY_BUFFER, this.buf);
    gl.bufferData(gl.ARRAY_BUFFER, this.MAX * 96, gl.DYNAMIC_DRAW); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 4, gl.FLOAT, false, 16, 0); gl.bindVertexArray(null);
  },
  clear() { this.i = this.used = 0; },
  /* one stretch of mark from a to b, half width w */
  add(ax: number, az: number, bx: number, bz: number, w: number, alpha: number) {
    const dx = bx - ax, dz = bz - az, l = Math.hypot(dx, dz) || 1, px = -dz / l * w, pz = dx / l * w, q = this.quad, y = .03;
    [[ax - px, az - pz], [ax + px, az + pz], [bx - px, bz - pz], [bx - px, bz - pz], [ax + px, az + pz], [bx + px, bz + pz]].forEach((p, k) => { q[k * 4] = p[0]; q[k * 4 + 1] = y; q[k * 4 + 2] = p[1]; q[k * 4 + 3] = alpha; });
    gl.bindBuffer(gl.ARRAY_BUFFER, this.buf); gl.bufferSubData(gl.ARRAY_BUFFER, this.i * 96, q);
    this.i = (this.i + 1) % this.MAX; this.used = Math.min(this.MAX, this.used + 1);
  },
  draw() { if (!this.used) return; gl.bindVertexArray(this.vao); gl.drawArrays(gl.TRIANGLES, 0, this.used * 6); }
};
