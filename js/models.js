"use strict";
/* every mesh in the game: the car and the trackside objects */
const WHEEL = { fr: .40, fw: .36, rr: .43, rw: .46, fz: 1.55, rz: -1.45, fx: .84, rx: .82 };
const Models = {
    M: {},
    build() {
        const M = this.M;
        const mesh = (name, f) => { const b = new MeshBuilder(); f(b); M[name] = b.build(); };
        const rng = makeRng(7);
        const carbon = [.022, .023, .026], dark = [.008, .008, .01], steel = [.45, .46, .5];
        /* ---------- open-wheel car (forward = +z) ---------- */
        mesh('car', b => {
            const paint = () => b.set(MAT.PAINT, TINT()), cf = () => b.set(MAT.CARBON, carbon);
            paint();
            b.loft([[2.55, .06, .23, .31], [2.2, .11, .23, .39], [1.7, .17, .22, .5], [1.15, .25, .2, .6], [.65, .33, .17, .68], [.2, .39, .15, .66], [-.4, .4, .15, .66], [-.8, .35, .16, .7], [-1.35, .23, .18, .6], [-1.85, .13, .22, .48], [-2.1, .08, .26, .4]], 56, 32, 3);
            b.loft([[-.42, .11, .66, 1.1], [-.62, .15, .6, 1.09], [-.95, .13, .52, .94], [-1.4, .08, .45, .78], [-1.95, .03, .38, .56]], 24, 20, 2.6);
            for (const s of [-1, 1]) {
                paint();
                b.loft([[.62, .2, .24, .54], [.35, .26, .19, .6], [-.2, .27, .17, .57], [-.85, .22, .17, .46], [-1.5, .09, .18, .32]], 30, 24, 3.4, s * .55);
                b.set(MAT.CARBON, dark);
                b.at(s * .55, .41, .63, () => b.box(.34, .2, .05, .02));
                /* paint flash on the nose and a number plate */
                b.set(MAT.PAINT, [.75, .76, .78]);
                b.at(s * .55, .605, -.05, () => b.box(.13, .012, .62, .005), 0, .03);
                /* light strips along the body: the "frame" that blooms */
                b.set(MAT.LED, [1, 1, 1]);
                b.at(s * .825, .43, -.12, () => b.box(.012, .018, 1.15, .004), s * .03);
                b.at(s * .8, .175, -.3, () => b.box(.012, .012, 2.3, .004));
                b.set(MAT.HEADLAMP, [1, 1, 1]);
                b.at(s * .55, .545, .615, () => b.box(.24, .028, .03, .01), s * .12);
                b.at(s * .075, .34, 2.34, () => b.box(.03, .02, .14, .006), s * .15, .28);
            }
            cf();
            b.at(0, .13, -.35, () => b.box(1.56, .04, 2.55, .018));
            b.at(0, .13, 1.2, () => b.box(.5, .03, .9, .012));
            for (const s of [-1, 1]) {
                b.at(s * .79, .155, -.35, () => b.box(.04, .05, 2.3, .015));
                /* bargeboards and turning vanes */
                b.plate(s * .47, [[.98, .14], [.98, .42], [.72, .52], [.7, .14]], .015);
                b.plate(s * .6, [[.92, .14], [.92, .34], [.72, .4], [.7, .14]], .012);
            }
            /* front wing: main plane, two flaps a side, endplates, pylons */
            b.wing(-.98, .98, .14, 2.45, .36, .035, .06, .03, 24);
            for (const s of [-1, 1]) {
                cf();
                b.wing(s * .2, s * .96, .215, 2.26, .24, .025, .32, .02);
                b.set(MAT.PAINT, TINT());
                b.wing(s * .24, s * .96, .29, 2.12, .18, .02, .55, .02);
                cf();
                b.plate(s * .99, [[2.66, .08], [2.62, .24], [2.2, .42], [2.02, .4], [2.04, .08]], .025);
                b.set(MAT.PAINT, TINT());
                b.at(s * 1.008, .2, 2.32, () => b.box(.008, .09, .32, .003), 0, .28);
                cf();
                b.plate(s * .09, [[2.5, .15], [2.3, .27], [2.14, .27], [2.3, .15]], .022);
            }
            /* rear wing, beam wing, pylon */
            cf();
            b.wing(-.56, .56, .93, -2.27, .36, .05, .2);
            b.wing(-.54, .54, .53, -2.2, .2, .025, .25);
            b.set(MAT.PAINT, TINT());
            b.wing(-.56, .56, 1.04, -2.47, .2, .028, .62);
            for (const s of [-1, 1]) {
                cf();
                b.plate(s * .575, [[-2.02, .9], [-2.1, 1.15], [-2.62, 1.16], [-2.6, .8], [-2.36, .38], [-2.14, .4]], .022);
                b.set(MAT.PAINT, TINT());
                b.at(s * .589, 1.04, -2.36, () => b.box(.006, .11, .4, .002));
                b.set(MAT.BRAKE, [1, 0, 0]);
                b.at(s * .575, .83, -2.605, () => b.box(.03, .2, .025, .008), 0, -.1);
            }
            cf();
            b.cyl([0, .4, -2.05], [0, .93, -2.3], .03, .022, 8);
            /* diffuser strakes and rain light */
            for (const x of [-.48, -.24, 0, .24, .48])
                b.plate(x, [[-1.65, .12], [-2.18, .14], [-2.18, .31], [-1.95, .24]], .016);
            b.set(MAT.BRAKE, [1, 0, 0]);
            b.at(0, .3, -2.19, () => b.box(.13, .09, .05, .015));
            b.at(0, .39, -2.14, () => b.box(.3, .018, .03, .006));
            /* exhausts */
            for (const s of [-1, 1]) {
                b.set(MAT.METAL, [.5, .42, .34]);
                b.cyl([s * .15, .46, -1.75], [s * .16, .47, -2.22], .075, .082, 18, false);
                b.set(MAT.MATTE, dark);
                b.cyl([s * .159, .47, -2.17], [s * .16, .47, -2.18], .068, .068, 16);
            }
            /* suspension: wishbones, push rods, track rods, drive shafts */
            for (const s of [-1, 1]) {
                const FU = [s * .72, .55, WHEEL.fz], FL = [s * .72, .27, WHEEL.fz], RU = [s * .66, .57, WHEEL.rz], RL = [s * .66, .29, WHEEL.rz];
                cf();
                for (const [a, c] of [[[s * .2, .52, 1.82], FU], [[s * .27, .57, 1.22], FU], [[s * .14, .25, 1.86], FL], [[s * .24, .2, 1.22], FL],
                    [[s * .16, .48, -1.1], RU], [[s * .1, .48, -1.8], RU], [[s * .18, .22, -1.05], RL], [[s * .1, .24, -1.82], RL]])
                    b.cyl(a, c, .019, .019, 6, false);
                b.cyl([s * .66, .29, WHEEL.fz + .02], [s * .22, .6, WHEEL.fz - .1], .022, .022, 6, false);
                b.cyl([s * .2, .42, 1.75], [s * .72, .42, WHEEL.fz + .17], .016, .016, 6, false);
                b.set(MAT.METAL, steel);
                b.cyl([s * .15, .42, WHEEL.rz], [s * .66, .43, WHEEL.rz], .035, .035, 10);
                b.cyl([s * .2, .41, -1.9], [s * .66, .43, -1.6], .016, .016, 6, false);
            }
            /* cockpit, halo */
            b.set(MAT.CARBON, dark);
            b.at(0, .655, -.02, () => b.ball([0, 0, 0], .27, .035, .5, 24, 6));
            cf();
            for (const s of [-1, 1])
                b.tube([[s * .06, .68, .5], [s * .27, .71, .25], [s * .3, .72, -.2], [s * .2, .76, -.46], [0, .77, -.5]], .035, 8);
            b.tube([[0, .66, .62], [0, .82, .55], [0, .99, .4]], .03, 10);
            for (const s of [-1, 1])
                b.tube([[0, .995, .4], [s * .2, 1.0, .3], [s * .33, .985, .02], [s * .36, .93, -.28], [s * .31, .72, -.52]], .032, 10);
            /* driver: shoulders, wheel, helmet with visor */
            b.set(MAT.CLOTH, [.03, .03, .035]);
            b.at(0, .66, -.18, () => b.box(.42, .14, .24, .07));
            b.set(MAT.CARBON, dark);
            b.at(0, .7, .22, () => b.box(.24, .12, .05, .02), 0, -.3);
            b.set(MAT.METAL, [.02, .02, .02]);
            b.at(0, .735, -.1, () => b.box(.24, .05, .2, .02));
            const hc = [0, .855, -.1];
            b.set(MAT.PAINT, [.78, .79, .8]);
            b.ball(hc, .145, .155, .165, 28, 18);
            b.set(MAT.PAINT, TINT());
            b.ball(hc, .1475, .1575, .1675, 6, 14, -.55, PI / 2, -.2, .2);
            b.ball(hc, .1475, .1575, .1675, 6, 12, -.5, 1.3, PI - .3, PI + .3);
            b.ball(hc, .1478, .1578, .1678, 28, 3, -.62, -.34);
            b.set(MAT.VISOR, [.5, .36, .14]);
            b.ball(hc, .151, .161, .172, 24, 6, -.12, .3, -1.25, 1.25);
            b.set(MAT.CARBON, dark);
            b.ball(hc, .153, .163, .174, 24, 1, .3, .37, -1.3, 1.3);
            /* mirrors */
            for (const s of [-1, 1]) {
                cf();
                b.cyl([s * .33, .66, .52], [s * .56, .75, .45], .014, .014, 6, false);
                b.set(MAT.PAINT, TINT());
                b.at(s * .6, .76, .45, () => b.box(.17, .09, .1, .04));
                b.set(MAT.CHROME, [.8, .82, .85]);
                b.at(s * .6, .76, .396, () => b.box(.14, .065, .006, .002));
            }
            /* camera pod and aerials */
            b.set(MAT.MATTE, dark);
            b.at(0, 1.135, -.6, () => b.box(.22, .045, .07, .018));
            b.cyl([0, 1.08, -.6], [0, 1.13, -.6], .015);
            b.cyl([0, .5, 1.72], [0, .66, 1.7], .006);
        });
        /* wheels: axle along x, outer face towards +x */
        const wheel = (name, R, W) => mesh(name, b => {
            const h = W / 2;
            b.set(MAT.RUBBER, [.012, .012, .013]);
            b.lathe([[.255, -h + .045], [.3, -h + .01], [R - .06, -h], [R - .022, -h + .018], [R - .004, -h + .055], [R, -h + .1], [R, h - .1], [R - .004, h - .055], [R - .022, h - .018], [R - .06, h], [.3, h - .01], [.255, h - .045]], 48);
            b.set(MAT.METAL, [.03, .032, .036]);
            b.lathe([[.258, -h + .045], [.235, -h + .08], [.235, h - .09], [.258, h - .045]], 32);
            b.lathe([[0, -h + .1], [.24, -h + .1]], 24);
            b.set(MAT.CHROME, [.55, .57, .6]);
            b.lathe([[.258, h - .045], [.262, h - .03], [.243, h - .028], [.232, h - .05]], 40);
            b.set(MAT.METAL, [.05, .052, .058]);
            for (let k = 0; k < 10; k++)
                b.at(0, 0, 0, () => { b.at(h - .055, .14, .012, () => b.box(.022, .19, .026, .008), .0, -.08); b.at(h - .055, .14, -.022, () => b.box(.022, .19, .016, .006), 0, .14); }, 0, k * PI / 5);
            b.cyl([h - .1, 0, 0], [h - .035, 0, 0], .068, .062, 18);
            b.set(MAT.PAINT, TINT());
            b.cyl([h - .035, 0, 0], [h + .012, 0, 0], .038, .028, 6);
        });
        wheel('wheelF', WHEEL.fr, WHEEL.fw);
        wheel('wheelR', WHEEL.rr, WHEEL.rw);
        /* brake assembly: steers with the wheel but does not spin */
        const hub = (name, W) => mesh(name, b => {
            const x = W / 2 - .12;
            b.set(MAT.DISC, [.09, .09, .095]);
            b.cyl([x - .03, 0, 0], [x + .012, 0, 0], .2, .2, 32);
            b.set(MAT.METAL, [.3, .3, .32]);
            b.cyl([x, 0, 0], [x + .03, 0, 0], .08, .08, 18);
            b.set(MAT.PAINT, TINT());
            for (const a of [-.5, -.1, .3])
                b.at(x - .008, 0, 0, () => b.at(0, .18, 0, () => b.box(.085, .075, .1, .028)), 0, -1.1 + a);
            b.set(MAT.CARBON, carbon);
            b.cyl([-W / 2 + .06, 0, 0], [x - .03, 0, 0], .13, .12, 18);
        });
        hub('hubF', WHEEL.fw);
        hub('hubR', WHEEL.rw);
        /* ---------- vegetation and rocks ---------- */
        mesh('pine', b => {
            b.set(MAT.BARK, lin(0x5a3d28));
            b.cyl([0, 0, 0], [0, 3.6, 0], .3, .16, 8, false);
            b.cyl([0, 3.6, 0], [0, 9.2, 0], .16, .04, 6, false);
            const levels = 11;
            for (let l = 0; l < levels; l++) {
                const t = l / (levels - 1), y = 2.1 + t * 7.6, R = lerp(3.1, .55, t ** .85), n = 9;
                for (let k = 0; k < n; k++) {
                    const a = k / n * 2 * PI + l * 1.7 + rng() * .5, r = R * (.78 + rng() * .42), w = r * .36, c = Math.cos(a), s = Math.sin(a), droop = r * (.28 + rng() * .14);
                    const root = [0, y + .55, 0], tip = [c * r, y - droop, s * r];
                    const L = [c * r * .55 - s * w, y - droop * .7, s * r * .55 + c * w], Rr = [c * r * .55 + s * w, y - droop * .7, s * r * .55 - c * w], ridge = [c * r * .55, y - droop * .15, s * r * .55];
                    b.set(MAT.FOLIAGE, mulC(lin(0x2c5a33), .75 + t * .5 + rng() * .25));
                    const n1 = vnorm([c * .5 - s * .5, .85, s * .5 + c * .5]), n2 = vnorm([c * .5 + s * .5, .85, s * .5 - c * .5]), nt = vnorm([c, .7, s]);
                    b.tri(root, L, ridge, [c * .2, 1, s * .2], n1, nt);
                    b.tri(ridge, L, tip, nt, n1, nt);
                    b.tri(root, ridge, Rr, [c * .2, 1, s * .2], nt, n2);
                    b.tri(ridge, tip, Rr, nt, nt, n2);
                }
            }
            b.tri([-.18, 9.4, 0], [.18, 9.4, 0], [0, 10.6, 0]);
            b.tri([0, 9.4, -.18], [0, 9.4, .18], [0, 10.6, 0]);
        });
        mesh('pineFar', b => {
            b.set(MAT.BARK, lin(0x4a3220));
            b.cyl([0, 0, 0], [0, 2.4, 0], .3, .22, 5, false);
            [[1.5, 5.5, 2.5], [3.8, 8, 1.9], [6.2, 10.6, 1.25]].forEach(([y0, y1, r], i) => { b.set(MAT.FOLIAGE, mulC(lin(0x2c5a33), .8 + i * .2)); b.cyl([0, y0, 0], [0, y1, 0], r, 0, 9, false); });
        });
        /* a clump of single leaves round a centre */
        const leaves = (b, c, r, n, size, col) => {
            for (let i = 0; i < n; i++) {
                const d = vnorm([rng() * 2 - 1, rng() * 2 - 1, rng() * 2 - 1]), k = r * (.55 + rng() * .45);
                const p = [c[0] + d[0] * k, c[1] + d[1] * k * .8, c[2] + d[2] * k];
                const t = vnorm(vcross(d, [rng() - .5, rng() - .5, rng() - .5])), u = vnorm(vcross(d, t)), nn = vnorm([d[0], d[1] + .5, d[2]]);
                b.set(MAT.FOLIAGE, mulC(col, .65 + rng() * .55 + d[1] * .25));
                const q = (a, e) => [p[0] + t[0] * a * size + u[0] * e * size, p[1] + t[1] * a * size + u[1] * e * size, p[2] + t[2] * a * size + u[2] * e * size];
                b.tri(q(-1, 0), q(0, -.55), q(1, 0), nn, nn, nn);
                b.tri(q(-1, 0), q(1, 0), q(0, .55), nn, nn, nn);
            }
        };
        mesh('oak', b => {
            const bark = lin(0x5b4330);
            b.set(MAT.BARK, bark);
            b.cyl([0, 0, 0], [.15, 3, .05], .36, .22, 9, false);
            const C = [[[0, 6.1, 0], 2.1], [[1.7, 4.8, .5], 1.6], [[-1.6, 5, -.4], 1.7], [[.3, 4.9, -1.7], 1.5], [[-.4, 4.6, 1.6], 1.5]];
            C.forEach(([c, r]) => { b.set(MAT.BARK, bark); b.cyl([.1, 2.7, 0], [c[0] * .8, c[1] - .4, c[2] * .8], .14, .05, 6, false); leaves(b, c, r, 130, .32, lin(0x4f7a2c)); });
        });
        mesh('oakFar', b => {
            b.set(MAT.BARK, lin(0x5b4330));
            b.cyl([0, 0, 0], [0, 4, 0], .34, .2, 5, false);
            b.set(MAT.FOLIAGE, lin(0x456b28));
            for (const [c, r] of [[[0, 6, 0], 2.2], [[1.5, 4.9, .4], 1.6], [[-1.4, 5, -.6], 1.7]])
                b.ball(c, r, r * .8, r, 9, 6);
        });
        mesh('bush', b => { leaves(b, [0, .45, 0], .75, 110, .19, lin(0x48702e)); leaves(b, [.55, .3, .2], .45, 45, .15, lin(0x5b7f30)); });
        mesh('shrub', b => {
            for (let i = 0; i < 42; i++) {
                const a = rng() * 2 * PI, t = rng() * .9, l = .5 + rng() * .6, tip = [Math.cos(a) * t * l, l * (1 - t * .4), Math.sin(a) * t * l];
                b.set(MAT.FOLIAGE, mulC(lin(0x8a8a52), .6 + rng() * .6));
                b.tri([-.025, 0, 0], [.025, 0, 0], tip);
                b.tri(tip, [tip[0] * .7 + .08, tip[1] * .8, tip[2] * .7], [tip[0] * .6, tip[1] * .9, tip[2] * .6 + .08]);
            }
        });
        const tuft = (name, col, height) => mesh(name, b => {
            for (let i = 0; i < 9; i++) {
                const a = rng() * 2 * PI, r = rng() * .22, x = Math.cos(a) * r, z = Math.sin(a) * r, h = height * (.55 + rng() * .6), lx = (rng() - .5) * .25 + x * .6, lz = (rng() - .5) * .25 + z * .6, w = .022;
                const n = vnorm([lx, .8, lz]);
                b.set(MAT.GRASS, mulC(col, .75 + rng() * .5));
                const m0 = [x - w * .7 + lx * .4, h * .6, z + lz * .4], m1 = [x + w * .7 + lx * .4, h * .6, z + lz * .4];
                b.tri([x - w, 0, z], [x + w, 0, z], m1, n, n, n);
                b.tri([x - w, 0, z], m1, m0, n, n, n);
                b.tri(m0, m1, [x + lx, h, z + lz], n, n, n);
            }
        });
        tuft('grass', lin(0x6f9438), .42);
        tuft('dryGrass', lin(0xc2a65e), .34);
        const rock = (name, sub, col, jag) => mesh(name, b => {
            const seed = rng() * 100, R = (d) => 1 + jag * (Math.sin(d[0] * 3.1 + seed) * Math.sin(d[1] * 2.7 + seed * 2) + .6 * Math.sin(d[2] * 5.3 + d[0] * 4.1 + seed));
            b.set(MAT.ROCK, col);
            const nl = sub ? 10 : 3, ns = sub ? 14 : 5;
            const P = Array.from({ length: nl + 1 }, (_, i) => { const la = -PI / 2 + PI * i / nl; return Array.from({ length: ns }, (_, j) => { const lo = j / ns * 2 * PI, d = [Math.cos(la) * Math.sin(lo), Math.sin(la), Math.cos(la) * Math.cos(lo)], k = R(d); return [d[0] * k, d[1] * k, d[2] * k]; }); });
            /* flat facets */
            for (let i = 0; i < nl; i++)
                for (let j = 0; j < ns; j++) {
                    const k = (j + 1) % ns;
                    b.tri(P[i][j], P[i][k], P[i + 1][k]);
                    b.tri(P[i][j], P[i + 1][k], P[i + 1][j]);
                }
        });
        rock('rockF', 1, lin(0x8a847b), .2);
        rock('rockD', 1, lin(0xb07a50), .22);
        rock('pebble', 0, [1, 1, 1], .3);
        mesh('cactus', b => {
            b.set(MAT.MATTE, lin(0x4f7048));
            const limb = (p, r) => { b.tube(p, r, 10, 5); b.ball(p[p.length - 1], r, r, r, 10, 5); };
            limb([[0, 0, 0], [0, 2, 0], [0, 4.2, 0]], .34);
            limb([[0, 1.7, 0], [.9, 1.85, 0], [1.05, 2.5, 0], [1.05, 3.4, 0]], .21);
            limb([[0, 2.4, 0], [-.75, 2.55, .1], [-.9, 3.1, .12], [-.9, 3.6, .12]], .18);
        });
        mesh('mesa', b => {
            const ns = 40, levels = [[1.45, 0], [1.2, .09], [.98, .2], [.93, .42], [1.0, .45], [.86, .5], [.82, .78], [.88, .8], [.8, .86], [.77, 1], [.5, 1.03], [.001, 1.05]];
            const P = levels.map(([r, y]) => Array.from({ length: ns }, (_, j) => { const a = j / ns * 2 * PI, k = r * (1 + .14 * Math.sin(a * 3 + 1) + .09 * Math.sin(a * 7 + y * 4) + .05 * Math.sin(a * 17 + y * 11)); return [Math.cos(a) * k, y, Math.sin(a) * k]; }));
            b.set(MAT.ROCK, lin(0xb0623c));
            for (let i = 0; i < P.length - 1; i++)
                for (let j = 0; j < ns; j++) {
                    const k = (j + 1) % ns;
                    b.tri(P[i][j], P[i + 1][k], P[i][k]);
                    b.tri(P[i][j], P[i + 1][j], P[i + 1][k]);
                }
        });
        mesh('mountain', b => {
            const ns = 56, nl = 18;
            const P = Array.from({ length: nl + 1 }, (_, i) => { const t = i / nl; return Array.from({ length: ns }, (_, j) => { const a = j / ns * 2 * PI, ridge = 1 + (1 - t) * (.42 * Math.sin(a * 3 + t * 4) + .22 * Math.sin(a * 7 - t * 9) + .12 * Math.sin(a * 17 + t * 21)) + .12 * Math.sin(a * 2 + t * 13), r = (1 - t) ** 1.2 * ridge * 1.08 + .1 * t + .02; return [Math.cos(a) * r + .12 * t, t * (1 + .2 * Math.sin(a * 2 + 1) * t + .08 * Math.sin(a * 5 + 2)) - smooth(.7, 1, t) * (.1 * Math.abs(Math.sin(a * 2.5)) + .05 * Math.sin(a * 7)), Math.sin(a) * r]; }); });
            b.set(MAT.ROCK, lin(0x67788c));
            b.grid(P, true, true, (i, j) => i > nl * .8 + 1.6 * Math.sin(j * 1.7) ? lin(0xaab1bf) : i < nl * .4 ? lin(0x34503c) : lin(0x56616e));
            /* a broken summit instead of a needle point */
            b.col = lin(0xaab1bf);
            for (let j = 0; j < ns; j++)
                b.tri(P[nl][j], [.1, .99, 0], P[nl][(j + 1) % ns]);
        });
        /* ---------- people ---------- */
        mesh('fan', b => {
            b.set(MAT.CLOTH, [.035, .04, .06]);
            for (const s of [-1, 1])
                b.at(s * .09, .3, 0, () => b.box(.13, .6, .15));
            b.set(MAT.CLOTH, TINT());
            b.at(0, .84, 0, () => b.box(.38, .5, .23));
            b.set(MAT.SKIN, lin(0xc68e6a));
            b.ball([0, 1.26, 0], .12, .14, .125, 6, 4);
            b.set(MAT.MATTE, [.03, .018, .012]);
            b.ball([0, 1.29, -.012], .128, .13, .134, 6, 2, .2, PI / 2);
            for (const s of [-1, 1]) {
                b.set(MAT.ARM, TINT(.85));
                b.at(s * .25, .84, 0, () => b.box(.09, .4, .11));
                b.set(MAT.ARM, lin(0xc68e6a));
                b.at(s * .25, .6, 0, () => b.box(.07, .09, .08));
            }
        });
        /* ---------- trackside ---------- */
        /* barrier segment of length 1 along z; the instance scales it */
        mesh('rail', b => {
            b.set(MAT.CONCRETE, TINT());
            b.at(0, .19, 0, () => b.box(.46, .38, .985));
            b.set(MAT.METAL, [.42, .44, .48]);
            for (const y of [.58, .94])
                for (const [dx, dy] of [[0, .09], [.04, 0], [0, -.09]])
                    b.at(dx - .02, y + dy, 0, () => b.box(.035, .085, 1.0));
        });
        mesh('railPost', b => { b.set(MAT.METAL, [.2, .21, .23]); b.at(.07, .6, 0, () => b.box(.1, 1.2, .12)); });
        mesh('fence', b => {
            b.set(MAT.FENCE, [.25, .26, .28]);
            b.quad([0, 1.2, -.5], [0, 1.2, .5], [0, 3.8, .5], [0, 3.8, -.5]);
            b.set(MAT.METAL, [.25, .26, .28]);
            for (const y of [1.2, 2.5, 3.8])
                b.at(0, y, 0, () => b.box(.04, .04, 1));
        });
        mesh('fencePost', b => { b.set(MAT.METAL, [.2, .21, .23]); b.cyl([0, 0, 0], [0, 3.9, 0], .06, .05, 8); b.cyl([0, 3.85, 0], [0, 4.4, -.45], .045, .04, 8); });
        mesh('tyres', b => {
            for (let i = 0; i < 4; i++) {
                b.set(i === 3 ? MAT.MATTE : MAT.RUBBER, i === 3 ? TINT() : [.012, .012, .012]);
                b.at(0, .15 + i * .29, 0, () => b.lathe([[.19, -.13], [.34, -.14], [.4, -.08], [.4, .08], [.34, .14], [.19, .13], [.19, -.13]], 18), 0, 0, PI / 2);
            }
        });
        mesh('lamp', b => {
            b.set(MAT.METAL, [.16, .17, .19]);
            b.cyl([0, 0, 0], [0, 8.6, 0], .14, .09, 10, false);
            b.cyl([0, 8.4, 0], [0, 8.9, 1.3], .06, .05, 8);
            b.at(0, 8.92, 1.45, () => b.box(1.1, .16, .46, .05), 0, .18);
            b.set(MAT.LED, TINT());
            for (const x of [-.36, 0, .36])
                b.at(x, 8.825, 1.47, () => b.box(.28, .045, .3, .015), 0, .18);
        });
        mesh('billboard', b => {
            b.set(MAT.SIGN, [1, 1, 1]);
            b.quad([-3, .55, .02], [3, .55, .02], [3, 2.05, .02], [-3, 2.05, .02]);
            b.set(MAT.METAL, [.12, .13, .15]);
            b.at(0, 1.3, -.05, () => b.box(6.1, 1.58, .08, .02));
            for (const x of [-2.4, 2.4])
                b.at(x, .3, -.05, () => b.box(.12, .62, .12, .02));
        });
        mesh('flag', b => {
            b.set(MAT.METAL, [.5, .52, .55]);
            b.cyl([0, 0, 0], [0, 6, 0], .045, .03, 8);
            b.set(MAT.FLAG, TINT());
            const P = Array.from({ length: 3 }, (_, i) => Array.from({ length: 13 }, (_, j) => [j / 12 * 1.9, 4.75 + i * .6, 0]));
            b.grid(P);
        });
        mesh('marshal', b => {
            b.set(MAT.CONCRETE, lin(0xc8c4bc));
            b.at(0, .6, 0, () => b.box(2.4, 1.2, 1.8, .05));
            b.set(MAT.METAL, [.2, .21, .23]);
            for (const x of [-1.1, 1.1])
                for (const z of [-.8, .8])
                    b.cyl([x, 1.2, z], [x, 3, z], .05);
            b.set(MAT.MATTE, lin(0xd8661c));
            b.at(0, 3.08, 0, () => b.box(2.8, .16, 2.2, .05), 0, .06);
            b.set(MAT.CLOTH, lin(0xf0760a));
            b.at(.3, 1.75, .2, () => b.box(.42, .62, .26, .1));
            b.set(MAT.SKIN, lin(0xb9825e));
            b.ball([.3, 2.22, .2], .13, .15, .13, 10, 8);
        });
        /* grandstand, 24 m wide, front faces +z */
        mesh('stand', b => {
            const concrete = lin(0x9a9a96), steel2 = [.14, .16, .2];
            for (let i = 0; i < 9; i++) {
                b.set(MAT.CONCRETE, mulC(concrete, i & 1 ? .9 : 1));
                b.at(0, (.6 + i * .5) / 2, -i * .85, () => b.box(24, .6 + i * .5, .85));
                b.set(MAT.PAINT, i % 3 === 1 ? lin(0xc1121f) : lin(0x1d4e89));
                for (let x = -11.4; x < 11.5; x += 2.85)
                    b.at(x, .63 + i * .5, -i * .85 - .24, () => b.box(2.6, .07, .2));
            }
            b.set(MAT.CONCRETE, concrete);
            b.at(0, 3.2, -7.45, () => b.box(24.4, 6.4, .3));
            for (const x of [-12.1, 12.1])
                b.plate(x, [[.45, 0], [.45, 1.2], [-7.4, 6], [-7.4, 0]], .25);
            b.set(MAT.METAL, steel2);
            for (const x of [-11.8, -4, 4, 11.8]) {
                b.cyl([x, 0, -7.7], [x, 8.3, -7.7], .14);
                b.cyl([x, 7.3, -7.7], [x, 8.2, -.5], .07);
            }
            b.set(MAT.PAINT, lin(0x20242e));
            b.at(0, 8.35, -3.9, () => b.box(25, .16, 8.2, .05), 0, -.07);
            b.set(MAT.LED, [1, .82, .55]);
            b.at(0, 8.0, .1, () => b.box(23.5, .09, .09, .02));
            b.set(MAT.METAL, [.4, .42, .45]);
            b.cyl([-12, 1.25, .5], [12, 1.25, .5], .04);
            for (let x = -12; x <= 12; x += 2)
                b.cyl([x, .5, .5], [x, 1.25, .5], .025, .025, 6, false);
        });
    }
};
