"use strict";
/* tracks, road, terrain and everything that stands beside the road */
const N = 480, LAPS = 3, CPN = 5, CP = [1, 2, 3, 4, 5].map(k => k * N / 6 | 0);
const sunFrom = (azDeg, elDeg) => { const a = azDeg * PI / 180, e = elDeg * PI / 180; return [Math.sin(a) * Math.cos(e), Math.sin(e), Math.cos(a) * Math.cos(e)]; };
const TR = [
    {
        n: 'Sunset Forest', d: 'Flowing bends', W: 11, kind: 'forest',
        pts: [[0, 0], [120, -10], [240, 10], [320, 80], [300, 180], [200, 230], [120, 190], [60, 240], [-40, 280], [-140, 240], [-170, 140], [-110, 60], [-40, 30]],
        zenith: [.07, .14, .36], horizon: [.55, .38, .42], haze: [.72, .34, .2], sun: [10.5, 6.2, 3.1], sunDir: sunFrom(-62, 17), ground: [.09, .08, .05],
        road: [.078, .076, .078], grass: [.1, .15, .042], wet: .45, fog: .0026, hazeK: .00085, cover: .66, exposure: 1.08, night: .6, sat: 1.06
    },
    {
        n: 'Desert Canyon', d: 'Fast and long', W: 10, kind: 'desert',
        pts: [[0, 0], [200, -20], [380, 30], [460, 140], [400, 240], [280, 230], [230, 300], [300, 380], [200, 440], [60, 400], [40, 300], [-60, 240], [-80, 120], [-30, 50]],
        zenith: [.06, .17, .5], horizon: [.3, .48, .78], haze: [.82, .68, .48], sun: [10, 8.4, 6.2], sunDir: sunFrom(-48, 36), ground: [.3, .19, .09],
        road: [.068, .063, .058], grass: [.5, .31, .14], wet: 0, fog: .0014, hazeK: .0009, cover: .58, exposure: .72, night: 0, sat: 1.05
    }
];
/* closed centripetal Catmull-Rom, sampled evenly: the same road as the original three.js curve */
function sampleTrack(pts) {
    const l = pts.length;
    const point = (t) => {
        const p = l * t;
        let i = Math.floor(p);
        const w = p - i;
        const q = [-1, 0, 1, 2].map(k => pts[((i + k) % l + l) % l]);
        const d = (a, b) => Math.max(1e-4, ((a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2) ** .25);
        const dt1 = d(q[1], q[2]), dt0 = d(q[0], q[1]), dt2 = d(q[2], q[3]);
        return [0, 1].map(c => {
            const x0 = q[0][c], x1 = q[1][c], x2 = q[2][c], x3 = q[3][c];
            const t1 = ((x1 - x0) / dt0 - (x2 - x0) / (dt0 + dt1) + (x2 - x1) / dt1) * dt1, t2 = ((x2 - x1) / dt1 - (x3 - x1) / (dt1 + dt2) + (x3 - x2) / dt2) * dt1;
            return x1 + t1 * w + (-3 * x1 + 3 * x2 - 2 * t1 - t2) * w * w + (2 * x1 - 2 * x2 + t1 + t2) * w * w * w;
        });
    };
    const D = 200, len = [0];
    let prev = point(0);
    for (let i = 1; i <= D; i++) {
        const c = point(i / D);
        len.push(len[i - 1] + Math.hypot(c[0] - prev[0], c[1] - prev[1]));
        prev = c;
    }
    const total = len[D], P = [];
    for (let k = 0; k < N; k++) {
        const target = k / N * total;
        let i = 0;
        while (i < D - 1 && len[i + 1] <= target)
            i++;
        P.push(point((i + (target - len[i]) / ((len[i + 1] - len[i]) || 1)) / D));
    }
    const S = P.map((a, k) => { const b = P[(k + 1) % N], p = P[(k + N - 1) % N]; let x = b[0] - p[0], z = b[1] - p[1]; const h = Math.hypot(x, z); x /= h; z /= h; return { x: a[0], z: a[1], tx: x, tz: z, rx: z, rz: -x }; });
    return { S, length: total };
}
const World = {
    S: [], SP: 3, W: 11, theme: null, cx: 0, cz: 0, rad: 0, bounds: [0, 0, 0, 0],
    layers: {}, statics: [], lampsBatch: null, gridLamps: null,
    meshes: [],
    dispose() {
        Object.values(this.layers).forEach(l => l.chunks.forEach(c => { c.near.dispose(); if (c.far)
            c.far.dispose(); }));
        this.statics.forEach(b => b.dispose());
        this.meshes.forEach(m => gl.deleteBuffer(m.vbo));
        if (this.gridLamps) {
            this.gridLamps.dispose();
            this.gridLamps = null;
        }
        this.layers = {};
        this.statics = [];
        this.meshes = [];
    },
    /* distance from the road centre line, using a coarse grid of the samples */
    hash: new Map(),
    roadDist(x, z, limit = 200) {
        const C = 40, gx = Math.floor(x / C), gz = Math.floor(z / C);
        let best = limit * limit;
        for (let r = 0; r * C - C < Math.sqrt(best) && r < 12; r++) {
            for (let i = -r; i <= r; i++)
                for (let j = -r; j <= r; j++) {
                    if (Math.max(Math.abs(i), Math.abs(j)) !== r)
                        continue;
                    const a = this.hash.get((gx + i) * 4096 + gz + j);
                    if (!a)
                        continue;
                    for (const k of a) {
                        const s = this.S[k], d = (s.x - x) ** 2 + (s.z - z) ** 2;
                        if (d < best)
                            best = d;
                    }
                }
        }
        return Math.sqrt(best);
    },
    noise2(x, z) {
        const h = (i, j) => { const v = Math.sin(i * 127.1 + j * 311.7) * 43758.5453; return v - Math.floor(v); };
        const i = Math.floor(x), j = Math.floor(z), fx = x - i, fz = z - j, u = fx * fx * (3 - 2 * fx), v = fz * fz * (3 - 2 * fz);
        return lerp(lerp(h(i, j), h(i + 1, j), u), lerp(h(i, j + 1), h(i + 1, j + 1), u), v);
    },
    /* flat wherever a car can go; rolling hills or dunes further out */
    groundY(x, z, d = World.roadDist(x, z)) {
        const near = smooth(this.W + 16, this.W + 75, d);
        if (near <= 0)
            return 0;
        const n = this.noise2(x / 46, z / 46) * .65 + this.noise2(x / 17 + 9, z / 17) * .2 + this.noise2(x / 150, z / 150 + 4) * .9;
        const far = smooth(90, 200, d);
        return this.theme.kind === 'forest' ? near * n * (5 + far * 17) : near * n * (3 + far * 12);
    },
    layer(name, mesh, o = {}) {
        this.layers[name] = { mesh, lodAt: 1e9, maxAt: 1e9, shadow: true, reflect: true, cells: new Map(), chunks: [], ...o };
    },
    add(name, x, y, z, ry = 0, sx = 1, sy = sx, sz = sx, tint = [1, 1, 1], a = Math.random()) {
        const L = this.layers[name], key = Math.floor(x / 70) + ',' + Math.floor(z / 70);
        let c = L.cells.get(key);
        if (!c)
            L.cells.set(key, c = []);
        const m = place(x, y, z, ry, sx, sy, sz);
        c.push(m[0], m[4], m[8], m[12], m[1], m[5], m[9], m[13], m[2], m[6], m[10], m[14], tint[0], tint[1], tint[2], a);
    },
    finish() {
        for (const L of Object.values(this.layers)) {
            for (const data of L.cells.values()) {
                const n = data.length / ISTRIDE, mk = (mesh) => { const b = new Batch(mesh, n); b.data.set(data); b.n = n; b.upload(); return b; };
                let x = 0, y = 0, z = 0;
                for (let i = 0; i < n; i++) {
                    x += data[i * ISTRIDE + 3] / n;
                    y += data[i * ISTRIDE + 7] / n;
                    z += data[i * ISTRIDE + 11] / n;
                }
                let r = 0;
                for (let i = 0; i < n; i++) {
                    const o = i * ISTRIDE, s = Math.hypot(data[o], data[o + 4], data[o + 8]) + Math.hypot(data[o + 1], data[o + 5], data[o + 9]) * .5;
                    r = Math.max(r, Math.hypot(data[o + 3] - x, data[o + 7] - y, data[o + 11] - z) + L.mesh.radius * Math.max(1, s));
                }
                const near = mk(L.mesh);
                near.cx = x;
                near.cy = y;
                near.cz = z;
                near.r = r;
                L.chunks.push({ near, far: L.far ? mk(L.far) : null });
            }
            L.cells.clear();
        }
    },
    addStatic(b) {
        if (!b.d.length)
            return;
        const mesh = b.build();
        this.meshes.push(mesh);
        /* bounding sphere from the vertices, for culling */
        let x0 = 1e9, y0 = 1e9, z0 = 1e9, x1 = -1e9, y1 = -1e9, z1 = -1e9;
        for (let i = 0; i < b.d.length; i += VSTRIDE) {
            const x = b.d[i], y = b.d[i + 1], z = b.d[i + 2];
            x0 = Math.min(x0, x);
            x1 = Math.max(x1, x);
            y0 = Math.min(y0, y);
            y1 = Math.max(y1, y);
            z0 = Math.min(z0, z);
            z1 = Math.max(z1, z);
        }
        const bt = new Batch(mesh, 1);
        bt.push(m4.create(), [1, 1, 1]);
        bt.upload();
        bt.cx = (x0 + x1) / 2;
        bt.cy = (y0 + y1) / 2;
        bt.cz = (z0 + z1) / 2;
        bt.r = Math.hypot(x1 - x0, y1 - y0, z1 - z0) / 2;
        this.statics.push(bt);
    },
    /* density 0..1 thins the small dressing on slow machines */
    build(def, density) {
        this.dispose();
        this.theme = def;
        const W = this.W = def.W, forest = def.kind === 'forest', M = Models.M;
        const rng = makeRng(forest ? 1234 : 987), rr = (a, b) => a + rng() * (b - a);
        const { S, length } = sampleTrack(def.pts);
        this.S = S;
        this.SP = length / N;
        this.hash = new Map();
        S.forEach((s, i) => { const k = Math.floor(s.x / 40) * 4096 + Math.floor(s.z / 40); let a = this.hash.get(k); if (!a)
            this.hash.set(k, a = []); a.push(i); });
        let cx = 0, cz = 0;
        S.forEach(s => { cx += s.x / N; cz += s.z / N; });
        this.cx = cx;
        this.cz = cz;
        this.rad = Math.max(...S.map(s => Math.hypot(s.x - cx, s.z - cz)));
        const xs = S.map(s => s.x), zs = S.map(s => s.z);
        this.bounds = [Math.min(...xs), Math.min(...zs), Math.max(...xs), Math.max(...zs)];
        const at = (i, lat, y) => { const s = S[(i % N + N) % N]; return [s.x + s.rx * lat, y, s.z + s.rz * lat]; };
        const yaw = (i) => Math.atan2(S[(i % N + N) % N].tx, S[(i % N + N) % N].tz);
        const up = [0, 1, 0];
        /* road surface: colour channels carry the side offset and distance along the track */
        const lats = [-W, -W * .66, -W * .33, 0, W * .33, W * .66, W];
        for (let part = 0; part < 12; part++) {
            const b = new MeshBuilder();
            b.mat = MAT.ROAD;
            for (let i = part * 40; i < part * 40 + 40; i++)
                for (let j = 0; j < lats.length - 1; j++) {
                    const put = (k, l) => b.v(at(k, lats[l], .02), up, [lats[l], k * this.SP, 0]);
                    put(i, j);
                    put(i + 1, j);
                    put(i, j + 1);
                    put(i, j + 1);
                    put(i + 1, j);
                    put(i + 1, j + 1);
                }
            this.addStatic(b);
            /* kerbs and gravel verge */
            const k = new MeshBuilder(), v = new MeshBuilder();
            const red = lin(0xc4161c), white = lin(0xd9d9d4), gravel = mulC(def.grass, forest ? .9 : .72), gravelC = forest ? [.12, .1, .07] : gravel;
            for (let i = part * 40; i < part * 40 + 40; i++)
                for (const sg of [-1, 1]) {
                    const col = i & 1 ? red : white;
                    k.set(MAT.KERB, col);
                    const prof = [[0, .022], [.35, .075], [1.15, .085], [1.5, .012]];
                    for (let p = 0; p < 3; p++)
                        k.quad(at(i, sg * (W + prof[p][0]), prof[p][1]), at(i + 1, sg * (W + prof[p][0]), prof[p][1]), at(i + 1, sg * (W + prof[p + 1][0]), prof[p + 1][1]), at(i, sg * (W + prof[p + 1][0]), prof[p + 1][1]));
                    v.set(MAT.TERRAIN, gravelC);
                    const a = at(i, sg * (W + 1.5), .012), c = at(i + 1, sg * (W + 1.5), .012), d = at(i + 1, sg * (W + 3.6), .006), e = at(i, sg * (W + 3.6), .006);
                    for (const q of [a, c, d, a, d, e])
                        v.v(q, up);
                }
            this.addStatic(k);
            this.addStatic(v);
        }
        /* terrain in tiles */
        const m = 330, x0 = this.bounds[0] - m, z0 = this.bounds[1] - m, x1 = this.bounds[2] + m, z1 = this.bounds[3] + m, cell = 4.5, T = 24;
        const nx = Math.ceil((x1 - x0) / cell / T), nz = Math.ceil((z1 - z0) / cell / T), GW = nx * T + 1, GH = nz * T + 1;
        const H = new Float32Array(GW * GH);
        for (let j = 0; j < GH; j++)
            for (let i = 0; i < GW; i++) {
                const x = x0 + i * cell, z = z0 + j * cell, d = this.roadDist(x, z);
                H[j * GW + i] = this.groundY(x, z, d) - (d < W + 6 ? .06 : .02);
            }
        const hAt = (i, j) => H[clamp(j, 0, GH - 1) * GW + clamp(i, 0, GW - 1)];
        for (let tz = 0; tz < nz; tz++)
            for (let tx = 0; tx < nx; tx++) {
                const b = new MeshBuilder();
                b.mat = MAT.TERRAIN;
                const put = (i, j) => {
                    const x = x0 + i * cell, z = z0 + j * cell, n = vnorm([hAt(i - 1, j) - hAt(i + 1, j), 2 * cell, hAt(i, j - 1) - hAt(i, j + 1)]);
                    const k = .8 + .4 * this.noise2(x / 31, z / 31);
                    b.v([x, hAt(i, j), z], n, mulC(def.grass, k));
                };
                for (let j = tz * T; j < (tz + 1) * T; j++)
                    for (let i = tx * T; i < (tx + 1) * T; i++) {
                        put(i, j);
                        put(i, j + 1);
                        put(i + 1, j);
                        put(i + 1, j);
                        put(i, j + 1);
                        put(i + 1, j + 1);
                    }
                this.addStatic(b);
                this.statics[this.statics.length - 1].gi = false;
            }
        /* ---------- instanced layers ---------- */
        this.layer('rail', M.rail, {});
        this.layer('railPost', M.railPost, { maxAt: 130, reflect: false });
        this.layer('fence', M.fence, { maxAt: 110, reflect: false });
        this.layer('fencePost', M.fencePost, { maxAt: 220 });
        this.layer('tyres', M.tyres, { maxAt: 250 });
        this.layer('lamp', M.lamp, {});
        this.layer('billboard', M.billboard, {});
        this.layer('flag', M.flag, { maxAt: 260 });
        this.layer('marshal', M.marshal, {});
        this.layer('stand', M.stand, {});
        this.layer('fan', M.fan, { maxAt: 190, shadow: true, reflect: false });
        this.layer('grass', forest ? M.grass : M.dryGrass, { maxAt: 75, shadow: false, reflect: false });
        this.layer('pebble', M.pebble, { maxAt: 60, shadow: false, reflect: false });
        this.layer('rock', forest ? M.rockF : M.rockD, {});
        if (forest) {
            this.layer('pine', M.pine, { far: M.pineFar, lodAt: 70 });
            this.layer('oak', M.oak, { far: M.oakFar, lodAt: 55 });
            this.layer('bush', M.bush, { maxAt: 140, reflect: false });
            this.layer('mountain', M.mountain, { shadow: false });
        }
        else {
            this.layer('cactus', M.cactus, {});
            this.layer('shrub', M.shrub, { maxAt: 130, reflect: false });
            this.layer('mesa', M.mesa, { shadow: false });
        }
        /* barriers both sides, alternating red and white, exactly on the old wall line */
        const red = lin(0xb8161c), white = lin(0xc9c9c4);
        for (let i = 0; i < N; i += 2)
            for (const sg of [-1, 1]) {
                const a = at(i, sg * (W + 6.45), 0), c = at(i + 2, sg * (W + 6.45), 0), dx = c[0] - a[0], dz = c[2] - a[2], len = Math.hypot(dx, dz);
                const ry = Math.atan2(dx, dz) + (sg * (dx * S[i].tx + dz * S[i].tz) < 0 ? PI : 0);
                /* the rail's face (-x) must look at the road */
                const face = Math.cos(ry) * S[i].rx * sg - Math.sin(ry) * S[i].rz * sg > 0 ? ry : ry + PI;
                this.add('rail', (a[0] + c[0]) / 2, 0, (a[2] + c[2]) / 2, face, 1, 1, len + .05, (i >> 2) & 1 ? red : white);
                this.add('railPost', a[0], 0, a[2], face);
            }
        /* grandstands on the straightest stretches, outside the barriers */
        const bend = (i) => Math.abs(wrapAngle(yaw(i + 6) - yaw(i - 6)));
        const stands = [];
        const roomFor = (i, side) => {
            for (let u = -13; u <= 13; u += 6.5)
                for (let v = 8.5; v <= 17.5; v += 4.5) {
                    const p = at(i, side * (W + v), 0), s = S[(i % N + N) % N];
                    if (this.roadDist(p[0] + s.tx * u, p[2] + s.tz * u) < W + 7.6)
                        return false;
                }
            return true;
        };
        const order = Array.from({ length: N }, (_, i) => i).sort((a, b) => (Math.abs(a - 14) < 3 ? -1 : bend(a)) - (Math.abs(b - 14) < 3 ? -1 : bend(b)));
        for (const i of [8, N - 8, 24, ...order]) {
            if (stands.length >= 9)
                break;
            for (const side of [1, -1]) {
                if (stands.length >= 9)
                    break;
                if (bend(i) > .45 || stands.some(q => q.side === side && Math.min(Math.abs(q.i - i), N - Math.abs(q.i - i)) * this.SP < 27) || !roomFor(i, side))
                    continue;
                stands.push({ i: (i + N) % N, side });
            }
        }
        const shirts = [0xd62828, 0x1d4ed8, 0xffc300, 0xf5f5f5, 0x2a9d8f, 0xff7b00, 0x7b2cbf, 0x222831, 0x8ecae6, 0xe5383b].map(lin);
        const shirt = () => shirts[rng() * shirts.length | 0];
        for (const { i, side } of stands) {
            const p = at(i, side * (W + 9), 0), s = S[i], ry = Math.atan2(-s.rx * side, -s.rz * side);
            this.add('stand', p[0], 0, p[2], ry);
            const fx = Math.sin(ry), fz = Math.cos(ry), ux = Math.cos(ry), uz = -Math.sin(ry);
            for (let row = 0; row < 9; row++)
                for (let u = -11.6; u <= 11.6; u += .56) {
                    if (rng() > .93)
                        continue;
                    const uu = u + rr(-.1, .1), back = -row * .85 + rr(-.04, .08), h = rr(.92, 1.08);
                    this.add('fan', p[0] + ux * uu + fx * back, .6 + row * .5 - .34, p[2] + uz * uu + fz * back, ry + rr(-.3, .3), h, h, h, shirt(), rng() * 100);
                }
            for (let u = -12; u <= 12; u += 3)
                for (const [layer, off] of [['fence', 0], ['fencePost', 1.5]]) {
                    const q = at(i + Math.round((u + off) / this.SP), side * (W + 7.4), 0);
                    this.add(layer, q[0], 0, q[2], yaw(i + Math.round((u + off) / this.SP)) + (side > 0 ? PI : 0), 1, 1, layer === 'fence' ? 3.1 : 1);
                }
            for (const u of [-13.4, 13.4])
                this.add('flag', p[0] + ux * u, 0, p[2] + uz * u, ry, 1, 1, 1, shirt());
        }
        const nearStand = (x, z, d) => stands.some(q => { const p = at(q.i, q.side * (W + 13), 0); return (p[0] - x) ** 2 + (p[2] - z) ** 2 < d * d; });
        /* standing crowds behind the barrier */
        for (let i = 3; i < N; i += 2) {
            const side = (i >> 5) & 1 ? 1 : -1;
            if ((i >> 4) % 3 === 0)
                continue;
            for (let k = 0; k < 7; k++) {
                const p = at(i, side * rr(W + 7.6, W + 10.5), 0);
                p[0] += S[i].tx * rr(-3, 3);
                p[2] += S[i].tz * rr(-3, 3);
                if (this.roadDist(p[0], p[2]) < W + 7.2 || nearStand(p[0], p[2], 16))
                    continue;
                const h = rr(.95, 1.14);
                this.add('fan', p[0], 0, p[2], Math.atan2(-S[i].rx * side, -S[i].rz * side) + rr(-.5, .5), h, h, h, shirt(), rng() * 100);
            }
        }
        /* track lights, marshal posts, advertising, tyre walls */
        const warm = forest ? [1, .72, .4] : [.85, .9, 1];
        for (let i = 10; i < N; i += 24) {
            const side = (i / 24 | 0) & 1 ? 1 : -1, p = at(i, side * (W + 7.9), 0);
            if (this.roadDist(p[0], p[2]) > W + 7.2 && !nearStand(p[0], p[2], 14))
                this.add('lamp', p[0], 0, p[2], Math.atan2(-S[i].rx * side, -S[i].rz * side), 1, 1, 1, warm);
        }
        for (let i = 40; i < N; i += 67) {
            const side = i & 1 ? 1 : -1, p = at(i, side * (W + 9), 0);
            if (this.roadDist(p[0], p[2]) > W + 8.2 && !nearStand(p[0], p[2], 17))
                this.add('marshal', p[0], 0, p[2], yaw(i) + (side > 0 ? -PI / 2 : PI / 2));
        }
        let panel = 0;
        for (let i = 20; i < N; i += 13) {
            const side = bend(i) > .2 ? (wrapAngle(yaw(i + 6) - yaw(i - 6)) > 0 ? -1 : 1) * (S[i].rx * S[i].tz - S[i].rz * S[i].tx > 0 ? -1 : 1) : ((i / 13 | 0) & 1 ? 1 : -1);
            const p = at(i, side * (W + 7.7), 0);
            if (this.roadDist(p[0], p[2]) < W + 7.2 || nearStand(p[0], p[2], 16))
                continue;
            this.add('billboard', p[0], 0, p[2], Math.atan2(-S[i].rx * side - S[i].tx * .35, -S[i].rz * side - S[i].tz * .35), 1, 1, 1, [1, 1, 1], panel++ % 8);
        }
        const bright = [lin(0xd62828), lin(0xf5f5f5), lin(0x1d4ed8)];
        for (let i = 0; i < N; i++) {
            const turn = wrapAngle(yaw(i + 5) - yaw(i - 5));
            if (Math.abs(turn) < .42)
                continue;
            /* outside of the corner */
            const probe = at(i, 1, 0), mx = (S[(i + 5) % N].x + S[(i + N - 5) % N].x) / 2, mz = (S[(i + 5) % N].z + S[(i + N - 5) % N].z) / 2;
            const side = (probe[0] - mx) ** 2 + (probe[2] - mz) ** 2 > (S[i].x - mx) ** 2 + (S[i].z - mz) ** 2 ? 1 : -1;
            for (const k of [0, .5]) {
                const p = at(i, side * (W + 5.95), 0);
                p[0] += S[i].tx * this.SP * k;
                p[2] += S[i].tz * this.SP * k;
                this.add('tyres', p[0], 0, p[2], rr(0, 6), .9, 1, .9, bright[(i >> 2) % 3]);
            }
        }
        /* ---------- nature ---------- */
        const clear = (x, z, d) => this.roadDist(x, z, d + 20) > d;
        const scatter = (n, d0, d1, f, spread = 2) => {
            let made = 0, tries = 0;
            while (made < n && tries++ < n * 12) {
                const s = S[rng() * N | 0], a = rng() * PI * 2, d = d0 + Math.pow(rng(), spread) * (d1 - d0), x = s.x + Math.cos(a) * d, z = s.z + Math.sin(a) * d;
                const rd = this.roadDist(x, z, d0 + 40);
                if (rd < d0)
                    continue;
                made++;
                f(x, z, this.groundY(x, z, rd), rd);
            }
        };
        const open = (x, z, r = 15) => !nearStand(x, z, r);
        if (forest) {
            scatter(2400, W + 12, 190, (x, z, y) => { if (!open(x, z, 20))
                return; const h = rr(.7, 1.45); this.add(this.noise2(x / 60, z / 60) > .62 ? 'oak' : 'pine', x, y - .15, z, rr(0, 6.3), h, h * rr(.85, 1.2), h, [1, 1, 1], rng()); }, 1.4);
            scatter(1100, 190, 300, (x, z, y) => { const h = rr(1.1, 1.9); this.add('pine', x, y - .3, z, rr(0, 6.3), h); }, 1);
            scatter(1800, W + 8.2, 70, (x, z, y) => { if (!open(x, z))
                return; const h = rr(.6, 1.5); this.add('bush', x, y - .12, z, rr(0, 6.3), h); });
            scatter(260, W + 9, 90, (x, z, y) => { if (!open(x, z))
                return; const h = rr(.35, 1.5); this.add('rock', x, y + h * .2, z, rr(0, 6.3), h * rr(.8, 1.6), h * rr(.5, .9), h); });
            for (let k = 0; k < 26; k++) {
                const a = k / 26 * PI * 2 + rng() * .25, r = rr(.8, 1.6);
                let d = this.rad + rr(330, 470);
                this.add('mountain', cx + Math.cos(a) * d, -8, cz + Math.sin(a) * d, rr(0, 6.3), r * rr(100, 210), r * rr(45, 120), r * rr(70, 130));
            }
        }
        else {
            scatter(380, W + 10, 160, (x, z, y) => { if (!open(x, z, 18))
                return; const h = rr(.6, 1.35); this.add('cactus', x, y - .1, z, rr(0, 6.3), h); });
            scatter(2600, W + 8, 140, (x, z, y) => { if (!open(x, z))
                return; const h = rr(.5, 1.6); this.add('shrub', x, y - .05, z, rr(0, 6.3), h); });
            scatter(420, W + 9, 170, (x, z, y) => { if (!open(x, z, 17))
                return; const h = rng() < .1 ? rr(2.5, 5.5) : rr(.4, 1.8); if (!clear(x, z, W + 7 + h * 1.8))
                return; this.add('rock', x, y + h * .25, z, rr(0, 6.3), h * rr(.8, 1.5), h * rr(.6, 1.3), h); });
            for (let k = 0; k < 34; k++) {
                const a = k / 34 * PI * 2 + rng() * .2, r = rr(.6, 1.4), sx = r * 48;
                let d = this.rad * .55 + rr(90, 300);
                while (!clear(cx + Math.cos(a) * d, cz + Math.sin(a) * d, sx * 1.6 + 45))
                    d += 15;
                this.add('mesa', cx + Math.cos(a) * d, -3, cz + Math.sin(a) * d, rr(0, 6.3), sx, r * rr(35, 85), sx);
            }
        }
        /* tufts of grass, pebbles and rubber crumbs along the verge */
        const tufts = (forest ? 46000 : 12000) * density;
        for (let k = 0; k < tufts; k++) {
            const i = rng() * N | 0, side = rng() < .5 ? 1 : -1, lat = W + 3 + Math.pow(rng(), 1.7) * (forest ? 30 : 36);
            const p = at(i, side * lat, 0);
            p[0] += rr(-2, 2);
            p[2] += rr(-2, 2);
            const rd = this.roadDist(p[0], p[2]);
            if (rd < W + 2.9 || nearStand(p[0], p[2], 12.5))
                continue;
            const h = rr(.6, 1.35) * (lat < W + 6.5 ? .6 : 1);
            this.add('grass', p[0], this.groundY(p[0], p[2], rd) - .04, p[2], rr(0, 6.3), h, h, h, [1, 1, 1], rng());
        }
        const stone = forest ? lin(0x6f685c) : lin(0x9c7452);
        for (let k = 0; k < 14000 * density; k++) {
            const i = rng() * N | 0, side = rng() < .5 ? 1 : -1, rubber = rng() < .35, lat = rubber ? W - .6 + rng() * rng() * 3 : W + 1.6 + rng() * 4.5;
            const p = at(i, side * lat, 0);
            p[0] += rr(-1.6, 1.6);
            p[2] += rr(-1.6, 1.6);
            if (this.roadDist(p[0], p[2]) < W - 1.4)
                continue;
            const h = rubber ? rr(.012, .035) : rr(.025, .09);
            this.add('pebble', p[0], .012 + h * .4, p[2], rr(0, 6.3), h * rr(1, 2.2), h * .7, h, rubber ? [.006, .006, .006] : mulC(stone, rr(.5, 1.3)));
        }
        this.finish();
        /* ---------- start gantry and checkpoint arches ---------- */
        for (const [ci, i] of [0, ...CP].entries()) {
            const b = new MeshBuilder(), s = S[i], start = ci === 0, half = W + 2.4;
            b.at(s.x, 0, s.z, () => {
                for (const k of [-1, 1]) {
                    b.set(MAT.METAL, [.2, .22, .26]);
                    b.at(k * half, 4.3, 0, () => b.box(.55, 8.6, .55, .08));
                    b.set(MAT.CONCRETE, lin(0x8d8d88));
                    b.at(k * half, .35, 0, () => b.box(1, .7, 1, .08));
                    if (!start) {
                        b.set(MAT.LED, [.1, .75, 1]);
                        b.at(k * (half - .3), 4.6, -.1, () => b.box(.07, 7, .07, .02));
                    }
                }
                b.set(MAT.METAL, [.2, .22, .26]);
                for (const y of [8.2, 9.3])
                    for (const z of [-.3, .3])
                        b.cyl([-half, y, z], [half, y, z], .07, .07, 8);
                for (let x = -half; x < half - .1; x += 1.6) {
                    b.cyl([x, 8.2, -.3], [x + .8, 9.3, -.3], .04, .04, 6);
                    b.cyl([x + .8, 9.3, -.3], [x + 1.6, 8.2, -.3], .04, .04, 6);
                    b.cyl([x, 8.2, .3], [x + .8, 9.3, .3], .04, .04, 6);
                }
                if (start) {
                    const n = Math.floor(2 * half / .55);
                    for (let c = 0; c < n; c++)
                        for (let r = 0; r < 4; r++) {
                            b.set(MAT.MATTE, (c + r) & 1 ? [.008, .008, .008] : [.75, .75, .73]);
                            b.at(-half + (c + .5) * 2 * half / n, 9.45 + r * .42, 0, () => b.box(2 * half / n, .42, .14));
                        }
                    b.set(MAT.MATTE, [.01, .01, .012]);
                    b.at(0, 7.6, -.05, () => b.box(5.4, .9, .3, .08));
                }
                else {
                    b.set(MAT.LED, [.1, .75, 1]);
                    b.at(0, 8.05, -.3, () => b.box(2 * half - .6, .09, .09, .02));
                }
            }, Math.atan2(s.tx, s.tz));
            this.addStatic(b);
        }
        /* the five start lamps are drawn from a dynamic batch so they can switch on one by one */
        const lamp = new MeshBuilder();
        lamp.set(MAT.BRAKE, [1, 0, 0]);
        lamp.ball([0, 0, 0], .27, .27, .1, 14, 8);
        const lm = lamp.build();
        this.meshes.push(lm);
        this.gridLamps = new Batch(lm, 5);
        this.startLamps(0);
    },
    startLamps(lit) {
        const s = this.S[0], b = this.gridLamps, ry = Math.atan2(s.tx, s.tz);
        b.n = 0;
        for (let i = 0; i < 5; i++) {
            const x = (i - 2) * 1.0;
            b.push(place(s.x + Math.cos(ry) * x - Math.sin(ry) * .24, 7.6, s.z - Math.sin(ry) * x - Math.cos(ry) * .24, ry), [1, 1, 1], i < lit ? .9 : -.06);
        }
        b.upload();
        b.cx = s.x;
        b.cy = 7.6;
        b.cz = s.z;
        b.r = 4;
    }
};
