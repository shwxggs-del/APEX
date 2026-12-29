"use strict";
/* Apex Rush – game flow, physics, AI, input, camera and HUD */
const $ = (i) => document.getElementById(i);
const rn = () => Math.random() - .5;
const fmt = (t) => (t / 60 | 0) + ':' + (t % 60).toFixed(2).padStart(5, '0');
const OR = ['1st', '2nd', '3rd', '4th', '5th', '6th'];
const CL = [0xd90429, 0x0353e8, 0xffb700, 0x0aa844, 0x7b1fd6, 0xeceff4], DF = [.9, .97, 1.04];
const URLQ = new URLSearchParams(location.search);
const STEP = 1 / 120;
const mobile = matchMedia('(pointer:coarse)').matches;
let ti = 0, pc = 0, df = 1, cars = [], P = null, state = 'menu', paused = false, cdT = 0, cdN = 9, tR = 0, cmode = 0, built = '';
let ft, rank0 = 9, excite = .25, simTime = 0, acc = 0, shake = 0, wrongT = 0;
let gq = mobile ? 2 : 1, chose = false;
try {
    const s = localStorage.getItem('apexGfx2');
    if (s !== null) {
        gq = clamp(+s | 0, 0, 2);
        chose = true;
    }
}
catch (e) { }
if (URLQ.has('gfx')) {
    gq = clamp(+URLQ.get('gfx') | 0, 0, 2);
    chose = true;
}
const cm = { h: 0, x: 0, y: 3, z: 0, fov: 65, tx: 0, ty: 1, tz: 0, lift: 0 };
/* ---------- lap comparison ---------- */
let trace = [], bestTrace = null, bestLap = 0;
function loadBest() { bestTrace = null; bestLap = 0; try {
    const o = JSON.parse(localStorage.getItem('apexBest' + ti));
    if (o && o.trace) {
        bestTrace = o.trace;
        bestLap = o.t;
    }
}
catch (e) { } }
/* ---------- track + grid ---------- */
function load(i) {
    ti = i;
    const key = i + ':' + QUALITY[gq].density;
    if (key !== built) {
        built = key;
        World.build(TR[i], QUALITY[gq].density);
        Gfx.setTheme();
        makeMap();
    }
    loadBest();
    spawn();
}
function spawn() {
    cars = [];
    Particles.clear();
    Skids.clear();
    const col = CL.filter((_, i) => i !== pc), NM = ['Vortex', 'Blaze', 'Nova', 'Drifter', 'Ghost'], W = World.W;
    for (let k = 0; k < 6; k++) {
        const me = k === 3, j = k < 3 ? k : k - 1, idx = (N - 3 - (k >> 1) * 2 + N) % N, s = World.S[idx], side = (k & 1 ? 1 : -1) * 3.4;
        const x = s.x + s.rx * side, z = s.z + s.rz * side, h = Math.atan2(s.tx, s.tz);
        cars.push({
            x, z, h, vx: 0, vz: 0, sp: 0, vf: 0, vl: 0, steer: 0, thr: 0, brk: 0, hb: 0, nos: 0, nit: 50, nOn: false, drift: false, idx, first: true, lap: -1, cp: 0, d: 0, prog: 0,
            ai: !me, skill: DF[df] * (.95 + Math.random() * .07), lo: side, tl: side, lc: 2 + Math.random() * 3, rb: 1, fin: 0, best: 1e9, lt0: 0, stuck: 0, col: me ? CL[pc] : col[j], name: me ? 'You' : NM[j], hit: 0,
            px: x, pz: z, ph: h, roll: 0, pitch: 0, spin: 0, heat: 0, draft: 0, boost: 0, driftT: 0, marks: [null, null]
        });
    }
    P = cars[3];
    cars.forEach(c => loc(c));
    trace = [];
    wrongT = 0;
    rank0 = 9;
    cm.h = P.h;
}
function makeMap() {
    const S = World.S, [x0, z0, x1, z1] = World.bounds, q = 92 / Math.max(x1 - x0, z1 - z0), ox = 60 - (x0 + x1) / 2 * q, oz = 60 - (z0 + z1) / 2 * q;
    mp = (x, z) => [x * q + ox, z * q + oz];
    mm0 = document.createElement('canvas');
    mm0.width = mm0.height = 120;
    const g = mm0.getContext('2d');
    g.lineJoin = 'round';
    g.beginPath();
    S.forEach((s, i) => { const [a, b] = mp(s.x, s.z); i ? g.lineTo(a, b) : g.moveTo(a, b); });
    g.closePath();
    g.strokeStyle = '#000a';
    g.lineWidth = 8;
    g.stroke();
    g.strokeStyle = '#fff';
    g.lineWidth = 4;
    g.stroke();
}
let mm0, mp;
/* ---------- physics ---------- */
function step(c, dt) {
    const W = World.W, sn = Math.sin(c.h), cs = Math.cos(c.h);
    let vf = c.vx * sn + c.vz * cs, vl = c.vx * cs - c.vz * sn;
    const off = Math.abs(c.d) > W + 1.8;
    c.nOn = !!c.nos && c.nit > 0;
    const vm = (off ? 28 : 58) * c.rb * (c.nOn ? 1.3 : 1) * (c.draft > 0 ? 1.06 : 1) * (c.boost > 0 ? 1.15 : 1), th2 = c.nOn ? 1 : c.thr;
    vf += (th2 * (c.nOn ? 48 : 30) + (c.boost > 0 ? 24 : 0) + (c.draft > 0 ? 3 * th2 : 0)) * Math.max(0, 1 - vf / vm) * dt;
    if (c.brk) {
        if (vf > 1)
            vf -= 55 * dt;
        else
            vf = Math.max(-14, vf - 20 * dt);
    }
    vf -= vf * (c.thr || c.nOn ? .05 : .35) * dt;
    if (vf > vm)
        vf -= (vf - vm) * 1.2 * dt;
    if (off)
        vf -= vf * 1.2 * dt;
    if (c.hb)
        vf -= vf * .25 * dt;
    vl *= Math.exp(-(c.hb ? 2.4 : off ? 3.5 : 8) * dt);
    const yr = -c.steer * 2.4 / (1 + Math.abs(vf) / 32) * Math.min(1, Math.abs(vf) / 7) * (vf < 0 ? -1 : 1) * (c.hb ? 1.3 : 1);
    c.vl = vl;
    c.vf = vf;
    c.vx = sn * vf + cs * vl;
    c.vz = cs * vf - sn * vl;
    c.h += yr * dt;
    c.x += c.vx * dt;
    c.z += c.vz * dt;
    c.sp = Math.hypot(c.vx, c.vz);
    c.drift = Math.abs(vl) > (c.hb ? 3.5 : 7.5) && c.sp > 14;
    c.nit = c.nOn ? Math.max(0, c.nit - 30 * dt) : Math.min(100, c.nit + (c.drift ? 16 : c.draft > 0 ? 9 : 3.5) * dt);
    c.hit = Math.max(0, c.hit - dt * 3);
    c.boost = Math.max(0, c.boost - dt);
    c.draft = Math.max(0, c.draft - dt);
}
function loc(c) {
    const S = World.S, W = World.W, f = c.first;
    let b = c.idx, bd = 1e9;
    for (let k = f ? 0 : -8, e = f ? N : 26; k < e; k++) {
        const i = f ? k : (c.idx + k + N) % N, s = S[i], d = (s.x - c.x) ** 2 + (s.z - c.z) ** 2;
        if (d < bd) {
            bd = d;
            b = i;
        }
    }
    c.first = false;
    const dl = b - c.idx;
    if (!f) {
        if (dl < -N / 2) {
            if (c.lap < 0)
                c.lap = 0;
            else if (c.cp >= CPN) {
                c.lap++;
                lapDone(c);
            }
            c.cp = 0;
        }
        else if (dl > N / 2) {
            c.lap = Math.max(-1, c.lap - 1);
            c.cp = CPN;
        }
    }
    c.idx = b;
    if (c.cp < CPN) {
        const q = CP[c.cp];
        if (b >= q && b < q + N / 4) {
            c.cp++;
            if (c === P && state === 'race')
                flash('CHECKPOINT ' + c.cp + '/' + CPN, 900);
        }
    }
    const s = S[b], dx = c.x - s.x, dz = c.z - s.z;
    c.d = dx * s.rx + dz * s.rz;
    c.prog = c.lap * N + b + (dx * s.tx + dz * s.tz) / World.SP;
    const L = W + 5.5;
    if (Math.abs(c.d) > L) {
        const sg = c.d > 0 ? 1 : -1, o = c.d - sg * L;
        c.x -= s.rx * o;
        c.z -= s.rz * o;
        const vo = c.vx * s.rx + c.vz * s.rz;
        if (vo * sg > 0) {
            c.vx -= s.rx * vo * 1.2;
            c.vz -= s.rz * vo * 1.2;
        }
        c.vx *= .97;
        c.vz *= .97;
        c.hit = 1;
        if (c.sp > 8)
            sparks(c.x + s.rx * sg, .45, c.z + s.rz * sg, c.vx * .5 - s.rx * sg * 3, c.vz * .5 - s.rz * sg * 3, 3);
    }
}
function lapDone(c) {
    const lt = tR - c.lt0;
    c.lt0 = tR;
    if (lt > 5 && lt < c.best)
        c.best = lt;
    if (c === P) {
        if (lt > 5 && (!bestLap || lt < bestLap) && trace.length) {
            bestLap = lt;
            bestTrace = trace.slice();
            try {
                localStorage.setItem('apexBest' + ti, JSON.stringify({ t: lt, trace: Array.from({ length: N }, (_, i) => bestTrace[i] == null ? null : +bestTrace[i].toFixed(2)) }));
            }
            catch (e) { }
        }
        trace = [];
        if (c.lap < LAPS)
            flash('LAP ' + c.lap + '/' + LAPS + '  ' + fmt(lt), 2000);
    }
    if (c.lap >= LAPS && !c.fin) {
        c.fin = tR;
        c.ai = true;
        if (c === P) {
            state = 'fin';
            excite = 1;
            flash('FINISH!', 3000);
            setTimeout(() => hooks.results(), 2600);
        }
    }
}
function resetCar(c) { const s = World.S[c.idx]; c.x = c.px = s.x; c.z = c.pz = s.z; c.h = c.ph = Math.atan2(s.tx, s.tz); c.vx = c.vz = 0; c.stuck = 0; c.marks = [null, null]; }
function ai(c, dt) {
    const S = World.S, L = (c.idx + 4 + (c.sp * .13 | 0)) % N, s = S[L];
    c.lc -= dt;
    if (c.lc < 0) {
        c.lc = 3 + Math.random() * 4;
        c.tl = (Math.random() * 2 - 1) * (World.W - 4);
    }
    c.lo += (c.tl - c.lo) * dt * .8;
    c.rb = clamp(c.skill * (1 + (P.prog - c.prog) * .0006), .8, 1.1);
    const df2 = wrapAngle(Math.atan2(s.x + s.rx * c.lo - c.x, s.z + s.rz * c.lo - c.z) - c.h);
    c.steer = -clamp(df2 * 2.2, -1, 1);
    const a0 = Math.atan2(S[c.idx].tx, S[c.idx].tz), ag = (j) => { const e = S[(c.idx + j) % N]; return Math.abs(wrapAngle(Math.atan2(e.tx, e.tz) - a0)); }, ang = Math.max(ag(22), ag(9) * 1.5);
    const vl = 62 * c.skill * (1 - Math.min(.62, ang * .5)) * (c.nos ? 1.15 : 1);
    c.thr = c.sp < vl ? 1 : 0;
    c.brk = c.sp > vl + 5 ? 1 : 0;
    c.hb = 0;
    c.nos = ang < .12 && c.nit > 40 ? 1 : 0;
    if (c.sp < 3) {
        c.stuck += dt;
        if (c.stuck > 2)
            resetCar(c);
    }
    else
        c.stuck = 0;
}
function collide() {
    for (let i = 0; i < cars.length; i++)
        for (let j = i + 1; j < cars.length; j++) {
            const a = cars[i], b = cars[j], dx = b.x - a.x, dz = b.z - a.z, d = Math.hypot(dx, dz);
            if (d < 2.8 && d > .01) {
                const o = (2.8 - d) / 2, nx = dx / d, nz = dz / d;
                a.x -= nx * o;
                a.z -= nz * o;
                b.x += nx * o;
                b.z += nz * o;
                const rv = (b.vx - a.vx) * nx + (b.vz - a.vz) * nz;
                if (rv < 0) {
                    const k = rv * .5;
                    a.vx += nx * k;
                    a.vz += nz * k;
                    b.vx -= nx * k;
                    b.vz -= nz * k;
                    if (a === P || b === P)
                        P.hit = .6;
                    if (rv < -2)
                        sparks((a.x + b.x) / 2, .5, (a.z + b.z) / 2, (a.vx + b.vx) / 2, (a.vz + b.vz) / 2, Math.min(24, -rv * 2));
                }
            }
        }
}
/* tucking in behind a car ahead gives more speed and refills nitro */
function slipstream() {
    for (const c of cars) {
        if (c.sp < 28 || c.net)
            continue;
        const sn = Math.sin(c.h), cs = Math.cos(c.h);
        for (const o of cars) {
            if (o === c)
                continue;
            const dx = o.x - c.x, dz = o.z - c.z, ahead = dx * sn + dz * cs, lat = Math.abs(dx * cs - dz * sn);
            if (ahead > 4 && ahead < 22 && lat < 2.2) {
                c.draft = .25;
                break;
            }
        }
    }
}
/* drift for a while and let go: a short push out of the corner */
function driftBoost(c, dt) {
    if (c.drift)
        c.driftT += dt;
    else if (c.driftT > 0) {
        if (c.driftT > .8 && state === 'race' && c === P) {
            c.boost = Math.max(c.boost, Math.min(.9, c.driftT * .35));
            flash('DRIFT BOOST', 900);
        }
        c.driftT = 0;
    }
}
/* ---------- effects ---------- */
function sparks(x, y, z, vx, vz, n) {
    for (let i = 0; i < n; i++)
        Particles.emit(PK.SPARK, x, y, z, vx * (.4 + Math.random() * .5) + rn() * 7, Math.random() * 4, vz * (.4 + Math.random() * .5) + rn() * 7, .25 + Math.random() * .45, .035, .02, [14, 3.6 + Math.random() * 2.4, .6], 1, 14, .8);
}
function puffColor(base) { const th = World.theme, k = .045; return [base[0] * (th.sun[0] * k + th.horizon[0] * .4 + .1), base[1] * (th.sun[1] * k + th.horizon[1] * .4 + .1), base[2] * (th.sun[2] * k + th.horizon[2] * .4 + .1)]; }
function effects(c, dt) {
    if ((c.x - cm.x) ** 2 + (c.z - cm.z) ** 2 > 160 * 160) {
        c.marks = [null, null];
        return;
    }
    const W = World.W, th = World.theme, sn = Math.sin(c.h), cs = Math.cos(c.h), at = (lx, lz) => [c.x + cs * lx + sn * lz, c.z - sn * lx + cs * lz];
    const chance = (perSecond) => Math.random() < perSecond * dt;
    const offRoad = Math.abs(c.d) > W + 1.5, hardBrake = c.brk && c.vf > 24, wheelspin = c.boost > .5 && c.sp < 28;
    const smoke = puffColor([.75, .75, .78]), dust = puffColor(mulC(th.grass, 2.2));
    [-1, 1].forEach((s, k) => {
        const [x, z] = at(s * WHEEL.rx, WHEEL.rz);
        if (c.drift || wheelspin) {
            if (chance(30))
                Particles.emit(PK.SMOKE, x, .3, z, c.vx * .12 + rn() * 2, .5 + Math.random(), c.vz * .12 + rn() * 2, .8 + Math.random() * .9, .45, 2.2 + Math.random(), smoke, .5, -.3, 1.3);
            if (chance(14))
                Particles.emit(PK.CHUNK, x, .2, z, c.vx * .4 + rn() * 7, 1 + Math.random() * 4, c.vz * .4 + rn() * 7, .9 + Math.random(), .035 + Math.random() * .045, .03, [.008, .008, .008], 1, 14, .7);
        }
        if (offRoad && c.sp > 6) {
            if (chance(c.sp * .7))
                Particles.emit(PK.SMOKE, x, .2, z, c.vx * .2 + rn() * 3, .5 + Math.random() * 1.5, c.vz * .2 + rn() * 3, .7 + Math.random() * .9, .4, 2.6, dust, .42, -.2, 1.4);
            if (chance(c.sp * .5))
                Particles.emit(PK.CHUNK, x, .15, z, c.vx * .35 + rn() * 6, 2 + Math.random() * 4, c.vz * .35 + rn() * 6, .7 + Math.random() * .7, .05, .04, mulC(th.grass, .7), 1, 14, .6);
        }
        const marking = !offRoad && (c.drift || hardBrake || wheelspin);
        if (marking) {
            const last = c.marks[k];
            if (!last)
                c.marks[k] = [x, z];
            else if (Math.hypot(x - last[0], z - last[1]) > .7) {
                Skids.add(last[0], last[1], x, z, .2, c.drift ? .6 : .34);
                c.marks[k] = [x, z];
            }
        }
        else
            c.marks[k] = null;
        /* crumbs of rubber and grit thrown up at speed */
        if (c.sp > 34 && chance(3))
            Particles.emit(PK.CHUNK, x, .12, z, c.vx * .5 + rn() * 3, 1 + Math.random() * 2, c.vz * .5 + rn() * 3, .5 + Math.random() * .5, .025, .02, [.02, .016, .012], 1, 14, .5);
        const [fx, fz] = at(s * WHEEL.fx, WHEEL.fz);
        if (hardBrake && chance(16))
            Particles.emit(PK.SMOKE, fx, .36, fz, c.vx * .4 + rn(), .3 + Math.random() * .4, c.vz * .4 + rn(), .35 + Math.random() * .25, .12, .6, puffColor([.3, .2, .14]), .4, 0, 2);
    });
    /* the floor touches down at high speed and throws sparks */
    if (c.sp > 50 && chance(c.nOn ? 4 : 1.2)) {
        const [x, z] = at(rn(), -1.7);
        sparks(x, .08, z, c.vx * .55, c.vz * .55, 9);
    }
    if (c.nOn)
        for (const s of [-.15, .15]) {
            const [x, z] = at(s, -2.33);
            Particles.emit(PK.GLOW, x, .47, z, c.vx - sn * 9 + rn(), rn() * .6, c.vz - cs * 9 + rn(), .07 + Math.random() * .05, .24, .07, Math.random() < .5 ? [3, 7, 16] : [16, 6, 1.2], 1);
        }
}
/* dust motes, and leaves in the forest, drifting round the camera */
let moteT = 0;
function atmosphere(dt) {
    moteT += dt * 40;
    const th = World.theme, forest = th.kind === 'forest';
    while (moteT > 1) {
        moteT--;
        const a = cm.h + rn() * 2.4, d = 4 + Math.random() * 30, x = cm.x + Math.sin(a) * d, z = cm.z + Math.cos(a) * d;
        if (forest && Math.random() < .12)
            Particles.emit(PK.CHUNK, x, 2 + Math.random() * 5, z, rn() * 2, -.2, rn() * 2, 4, .07, .07, Math.random() < .5 ? [.5, .18, .02] : [.42, .3, .03], 1, .18, .4);
        else
            Particles.emit(PK.GLOW, x, .2 + Math.random() * 4, z, rn() * .5, rn() * .25, rn() * .5, 3, .018, .018, mulC(th.sun, forest ? .22 : .1), .7);
    }
}
/* ---------- input ---------- */
const K = {}, Tc = {};
addEventListener('keydown', e => { K[e.code] = 1; if (e.code === 'KeyC')
    camNext(); if (e.code === 'KeyR' && state === 'race')
    resetCar(P); if (e.code === 'KeyP' || e.code === 'Escape')
    hooks.pause(); if (/^(Space|Arrow)/.test(e.code))
    e.preventDefault(); });
addEventListener('keyup', e => K[e.code] = 0);
addEventListener('blur', () => { for (const k in K)
    K[k] = 0; });
addEventListener('click', (e) => { if (e.target.blur && e.target.tagName !== 'INPUT')
    e.target.blur(); });
addEventListener('contextmenu', (e) => { if (e.target.tagName !== 'INPUT')
    e.preventDefault(); });
document.querySelectorAll('[data-k]').forEach((b) => {
    const k = b.dataset.k;
    b.addEventListener('pointerdown', (e) => { e.preventDefault(); Tc[k] = 1; b.classList.add('on'); });
    ['pointerup', 'pointercancel', 'pointerleave'].forEach(v => b.addEventListener(v, () => { Tc[k] = 0; b.classList.remove('on'); }));
});
const pad = { steer: 0, gas: 0, brk: 0, hb: 0, nos: 0, was: [] };
function readPad() {
    const g = navigator.getGamepads ? Array.from(navigator.getGamepads()).find(x => x && x.connected && x.mapping === 'standard') : null;
    if (!g) {
        pad.steer = pad.gas = pad.brk = pad.hb = pad.nos = 0;
        return;
    }
    const btn = (i) => g.buttons[i] ? g.buttons[i].value : 0, hit = (i) => { const d = btn(i) > .5, r = d && !pad.was[i]; pad.was[i] = d; return r; };
    const x = g.axes[0] || 0;
    pad.steer = Math.abs(x) > .12 ? x : btn(15) - btn(14);
    pad.gas = btn(7) > .15 ? 1 : 0;
    pad.brk = btn(6) > .15 ? 1 : 0;
    pad.hb = btn(0) > .5 ? 1 : 0;
    pad.nos = btn(2) > .5 || btn(5) > .5 ? 1 : 0;
    if (hit(3))
        camNext();
    if (hit(9))
        hooks.pause();
    if (hit(8) && state === 'race')
        resetCar(P);
}
const gasHeld = () => !!(K.ArrowUp || K.KeyW || Tc.gas || pad.gas);
function inp(dt) {
    const L = K.ArrowLeft || K.KeyA || Tc.l, Rr = K.ArrowRight || K.KeyD || Tc.r, t = (Rr ? 1 : 0) - (L ? 1 : 0) || pad.steer;
    P.thr = gasHeld() ? 1 : 0;
    P.brk = (K.ArrowDown || K.KeyS || Tc.brk || pad.brk) ? 1 : 0;
    P.hb = (K.Space || Tc.hb || pad.hb) ? 1 : 0;
    P.nos = (K.ShiftLeft || K.ShiftRight || Tc.nos || pad.nos) ? 1 : 0;
    P.steer += (t - P.steer) * Math.min(1, (t ? 7 : 11) * dt);
}
function camNext() { cmode = (cmode + 1) % 3; flash(['CHASE', 'FAR', 'T-CAM'][cmode] + ' CAM', 900); }
function pause() { if (state === 'menu' || state === 'res')
    return; paused = !paused; $('cd').textContent = paused ? 'PAUSED' : ''; }
document.querySelectorAll('[data-a]').forEach((b) => b.onclick = () => { const a = b.dataset.a; if (a === 'cam')
    camNext();
else if (a === 'pause')
    hooks.pause();
else {
    mute = !mute;
    b.textContent = mute ? '🔇' : '🔊';
} });
document.addEventListener('visibilitychange', () => { if (document.hidden && state === 'race' && !paused)
    hooks.pause(); });
/* ---------- UI + flow ---------- */
const pop = (e) => { e.style.animation = 'none'; void e.offsetWidth; e.style.animation = ''; };
function flash(t, ms) { const e = $('msg'); e.textContent = t; pop(e); clearTimeout(ft); ft = window.setTimeout(() => e.textContent = '', ms || 1600); }
const rank = () => cars.slice().sort((a, b) => (b.fin ? 1e9 - b.fin : b.prog) - (a.fin ? 1e9 - a.fin : a.prog));
function opts(el, arr, cur, fn, deco) {
    arr.forEach((a, i) => {
        const b = document.createElement('button');
        deco ? deco(b, a) : b.textContent = a;
        if (i === cur)
            b.classList.add('s');
        b.onclick = () => { fn(i); [...el.children].forEach((x, j) => x.classList.toggle('s', j === i)); };
        el.append(b);
    });
}
function setGfx(i) {
    gq = i;
    Gfx.setQuality(QUALITY[i]);
    Gfx.scale = 1;
    Particles.MAX = i === 2 ? 900 : 3000;
}
function start() { aud(); $('menu').hidden = $('res').hidden = true; $('hud').hidden = false; $('ctl').classList.add('on'); load(ti); state = 'cd'; cdT = 4; cdN = 9; tR = 0; paused = false; launchArm = false; prevGas = true; $('msg').textContent = ''; $('cd').textContent = ''; $('delta').textContent = ''; excite = .5; }
function toMenu() { state = 'menu'; paused = false; [...$('gfx').children].forEach((x, j) => x.classList.toggle('s', j === gq)); $('res').hidden = $('hud').hidden = true; $('menu').hidden = false; $('ctl').classList.remove('on'); excite = .25; load(ti); }
function results() {
    if (state === 'menu')
        return;
    state = 'res';
    const rk = rank(), me = rk.indexOf(P);
    $('ctl').classList.remove('on');
    $('res').hidden = false;
    $('res').innerHTML = `<div class="card"><h1>${me ? 'FINISH' : '<span>VICTORY</span>'}</h1><p class="sub">${me ? 'You placed ' + OR[me] + ' of ' + cars.length : 'You won the race! 🏆'} on ${World.theme.n}</p>
 <table><tr><th></th><th>Driver</th><th>Time</th><th>Best lap</th></tr>${rk.map((c, i) => `<tr class="${c === P ? 'me' : ''}"><td>${['🥇', '🥈', '🥉'][i] || i + 1}</td><td><i style="background:#${c.col.toString(16).padStart(6, '0')}"></i>${c.name}</td><td>${c.fin ? fmt(c.fin) : '—'}</td><td>${c.best < 1e8 ? fmt(c.best) : '—'}</td></tr>`).join('')}</table>
 <button class="big" id="ag">RACE AGAIN</button><button class="big" id="mn" style="background:#fff2;color:#fff">MENU</button></div>`;
    $('ag').onclick = () => hooks.start();
    $('mn').onclick = () => hooks.toMenu();
}
/* online play (net.ts) replaces some of these */
const hooks = { start, toMenu, results, ai, step, loc, pause };
/* ---------- simulation ---------- */
let launchArm = false, prevGas = false;
function tick(dt) {
    simTime += dt;
    if (state === 'cd') {
        cdT -= dt;
        const gas = gasHeld();
        if (gas && !prevGas)
            launchArm = cdT <= 1.55 && cdT > 1;
        if (!gas)
            launchArm = false;
        prevGas = gas;
        const n = Math.ceil(cdT - 1);
        if (n !== cdN) {
            cdN = n;
            const e = $('cd');
            e.textContent = n > 0 ? n : 'GO!';
            pop(e);
            beep(n > 0 ? 440 : 880, n > 0 ? .15 : .5);
            if (n <= 0) {
                state = 'race';
                excite = 1;
                if (launchArm) {
                    P.boost = 1.1;
                    flash('PERFECT START', 1400);
                }
                setTimeout(() => { if (state !== 'cd' && !paused)
                    e.textContent = ''; }, 900);
            }
        }
    }
    if (state === 'race' || state === 'fin' || state === 'res')
        tR += dt;
    excite = Math.max(.25, excite - dt * .12);
    const act = state === 'race' || state === 'fin' || state === 'res';
    if (act)
        slipstream();
    for (const c of cars) {
        c.px = c.x;
        c.pz = c.z;
        c.ph = c.h;
        if (act) {
            if (c === P && !c.ai)
                inp(dt);
            else
                hooks.ai(c, dt);
        }
        else
            c.thr = c.brk = c.hb = c.nos = 0;
        hooks.step(c, dt);
        hooks.loc(c);
    }
    collide();
    for (const c of cars) {
        c.spin += c.vf * dt / WHEEL.rr;
        c.roll += (-c.steer * c.sp * .0007 - c.roll) * Math.min(1, 8 * dt);
        c.pitch += ((c.brk && c.vf > 2 ? .018 : (c.thr || c.nOn) && c.vf < 30 ? -.012 : 0) - c.pitch) * Math.min(1, 6 * dt);
        c.heat = clamp(c.heat + (c.brk && c.vf > 12 ? 1.8 : -.5) * dt, 0, 1);
        driftBoost(c, dt);
        if (state !== 'menu')
            effects(c, dt);
    }
    if (state === 'race' && !P.ai) {
        if (P.lap >= 0 && trace[P.idx] === undefined)
            trace[P.idx] = tR - P.lt0;
        const s = World.S[P.idx];
        wrongT = P.vx * s.tx + P.vz * s.tz < -5 ? wrongT + dt : 0;
    }
    Particles.update(dt);
    atmosphere(dt);
}
/* ---------- camera ---------- */
/* car pose between the last two physics steps */
const poseOf = (c, a) => ({ x: lerp(c.px, c.x, a), z: lerp(c.pz, c.z, a), h: c.ph + wrapAngle(c.h - c.ph) * a });
function camera(dt, a, now) {
    const p = poseOf(P, a), sn = Math.sin(p.h), cs = Math.cos(p.h), wide = innerWidth > 900 && innerWidth / innerHeight > 1.25;
    let eye, target, fov, shift = 0;
    if (state === 'menu' || state === 'res') {
        /* on the grid the camera sweeps the player's open side, so no other car is in the way; after a race it circles */
        const t = now * .00018, ang = p.h + (URLQ.has('orbit') ? +URLQ.get('orbit') : state === 'menu' ? 1.25 + .75 * Math.sin(t) : t), R = 7.2;
        eye = [p.x + Math.sin(ang) * R, 1.55 + Math.sin(t * .7) * .35, p.z + Math.cos(ang) * R];
        target = [p.x, .55, p.z];
        fov = 40;
        if (wide && state === 'menu')
            shift = -.36;
        cm.h = p.h;
        cm.fov = fov;
    }
    else {
        const m = cmode, off = state === 'cd' ? Math.max(0, cdT - 1) * .55 : 0;
        cm.h = m === 2 ? p.h : cm.h + wrapAngle(p.h - cm.h) * Math.min(1, 6 * dt);
        const hh = cm.h + off, fx = Math.sin(hh), fz = Math.cos(hh);
        const asp = innerWidth / innerHeight, base = [62, 66, 74][m] + P.sp * .2 + (P.nOn ? 11 : 0);
        cm.fov += (base * (asp < 1 ? 1.3 : 1) - cm.fov) * Math.min(1, 5 * dt);
        if (m === 2) {
            eye = [p.x - sn * .62, 1.42, p.z - cs * .62];
            target = [p.x + sn * 14, .7, p.z + cs * 14];
        }
        else {
            const D = [6.7, 13][m] + P.sp * .016 + (P.nOn ? .5 : 0), Hh = [2.25, 7][m];
            /* a car sitting between the camera and yours (the grid, a tailgater) lifts the view so you can still see yourself */
            let block = 0;
            for (const c of cars) {
                if (c === P)
                    continue;
                const rx = c.x - p.x, rz = c.z - p.z, back = -(rx * fx + rz * fz), lat = Math.abs(rx * fz - rz * fx);
                if (back > 1.5 && back < D + 3)
                    block = Math.max(block, 1 - smooth(1.6, 3.2, lat));
            }
            cm.lift += (block - cm.lift) * Math.min(1, (state === 'cd' ? 8 : 3) * dt);
            eye = [p.x - fx * D, Hh + cm.lift * (m ? .8 : 1.7), p.z - fz * D];
            target = [p.x + fx * (m ? 6 : 7), m ? .5 : .9, p.z + fz * (m ? 6 : 7)];
        }
        fov = Math.min(cm.fov, 105);
        shake = (P.nOn ? .035 : 0) + (P.sp > 45 ? .008 : 0) + P.hit * .16 + (Math.abs(P.d) > World.W && P.sp > 10 ? .03 : 0);
        if (!paused)
            eye = [eye[0] + rn() * shake, eye[1] + rn() * shake, eye[2] + rn() * shake];
    }
    cm.x = eye[0];
    cm.y = eye[1];
    cm.z = eye[2];
    const th = World.theme, brake = P.brk && P.vf > 1 ? 1 : 0;
    return {
        eye, target, fov, time: simTime, excite, shift, cars: carBatches(a),
        head: { pos: [p.x + sn * 2.5, .55, p.z + cs * 2.5], dir: vnorm([sn, -.1, cs]), on: state === 'menu' ? 0 : th.night },
        tail: { pos: [p.x - sn * 2.6, .32, p.z - cs * 2.6], k: (brake ? 2.5 : .5) * (.3 + th.night) },
        blur: state === 'race' || state === 'fin' ? .55 * smooth(20, 70, P.sp) : 0, nitro: state !== 'menu' && P.nOn ? 1 : 0, speed: state === 'menu' ? 0 : smooth(30, 80, P.sp)
    };
}
/* ---------- car instances ---------- */
let CB;
function carBatches(a) {
    if (!CB)
        CB = { car: new Batch(Models.M.car, 8), wheelF: new Batch(Models.M.wheelF, 16), wheelR: new Batch(Models.M.wheelR, 16), hubF: new Batch(Models.M.hubF, 16), hubR: new Batch(Models.M.hubR, 16) };
    Object.values(CB).forEach(b => b.n = 0);
    for (const c of cars.slice(0, 8)) {
        const p = poseOf(c, a), col = lin(c.col), buzz = c.sp > 8 ? Math.sin(simTime * 57 + c.idx) * .0035 * Math.min(1, c.sp / 40) : 0;
        const base = place(p.x, 0, p.z, p.h), brake = c.brk && c.vf > 1 ? 1 : 0;
        CB.car.push(place(p.x, buzz, p.z, p.h, 1, 1, 1, c.pitch, c.roll), col, brake);
        for (const front of [true, false])
            for (const s of [-1, 1]) {
                const R = front ? WHEEL.fr : WHEEL.rr, flip = s < 0 ? PI : 0, turn = front ? -c.steer * .42 : 0, lx = s * (front ? WHEEL.fx : WHEEL.rx), lz = front ? WHEEL.fz : WHEEL.rz;
                CB[front ? 'wheelF' : 'wheelR'].push(m4.mul(base, place(lx, R, lz, turn + flip, 1, 1, 1, c.spin * (front ? WHEEL.rr / WHEEL.fr : 1) * s)), col);
                CB[front ? 'hubF' : 'hubR'].push(m4.mul(base, place(lx, R, lz, turn + flip)), col, c.heat);
            }
    }
    const out = Object.values(CB);
    out.forEach(b => { b.upload(); b.cx = P.x; b.cz = P.z; });
    return out;
}
/* ---------- HUD ---------- */
let cc = '', lastLap = '';
function hud() {
    const mx = $('mm').getContext('2d'), kmh = P.sp * 3.6 | 0, g = Math.min(5, P.sp / 11 | 0), rpm = P.sp < .5 ? (P.thr ? .5 : .12) : clamp((P.sp - g * 11) / 11, 0, 1) * .7 + .3;
    $('kmh').textContent = kmh;
    $('gear').textContent = P.vf < -.5 ? 'R' : state === 'cd' ? 'N' : g + 1;
    $('rpm').style.clipPath = `inset(0 ${(1 - rpm) * 100}% 0 0)`;
    $('nf').style.width = P.nit + '%';
    $('nv').style.opacity = P.nOn ? 1 : 0;
    const rk = rank(), ps = rk.indexOf(P) + 1, key = ps + '/' + cars.length;
    if (key !== cc) {
        cc = key;
        $('pos').innerHTML = ps + '<small>' + OR[ps - 1].slice(1) + ' / ' + cars.length + '</small>';
    }
    if (state === 'race' && tR > 4 && ps < rank0) {
        flash('P' + ps + '  OVERTAKE', 1000);
        excite = Math.max(excite, .7);
    }
    if (state === 'race')
        rank0 = ps;
    const lp = 'LAP ' + clamp(P.lap + 1, 1, LAPS) + '/' + LAPS;
    if (lp !== lastLap) {
        lastLap = lp;
        $('lap').textContent = lp;
    }
    $('tm').textContent = fmt(P.fin || tR);
    const d = $('delta'), ref = bestTrace && P.lap >= 0 ? bestTrace[P.idx] : null;
    if (ref != null && state === 'race') {
        const v = tR - P.lt0 - ref;
        d.textContent = (v >= 0 ? '+' : '−') + Math.abs(v).toFixed(2);
        d.style.color = v > 0 ? '#ff6b6b' : '#5df08a';
    }
    else
        d.textContent = bestLap ? 'BEST ' + fmt(bestLap) : '';
    $('tip').textContent = wrongT > 1 ? 'WRONG WAY' : P.draft > 0 && state === 'race' ? 'SLIPSTREAM' : P.boost > 0 ? 'BOOST' : '';
    $('tip').className = 'h' + (wrongT > 1 ? ' bad' : '');
    mx.clearRect(0, 0, 120, 120);
    mx.drawImage(mm0, 0, 0);
    cars.forEach(c => { const [a, b] = mp(c.x, c.z); mx.fillStyle = c === P ? '#ffb020' : '#' + c.col.toString(16).padStart(6, '0'); mx.beginPath(); mx.arc(a, b, c === P ? 6 : 3.5, 0, 7); mx.fill(); if (c === P) {
        mx.strokeStyle = '#fff';
        mx.lineWidth = 2;
        mx.stroke();
    } });
}
/* ---------- main loop ---------- */
let last = 0, fa = .016, slow = 0, lit = -1;
function frame(dt, now) {
    readPad();
    if (!paused) {
        acc += dt;
        let n = 0;
        while (acc >= STEP && n++ < 8) {
            tick(STEP);
            acc -= STEP;
        }
        if (n >= 8)
            acc = 0;
    }
    const want = state === 'cd' && cdT > 1 ? clamp(Math.floor((4 - cdT) / .55) + 1, 0, 5) : 0;
    if (want !== lit) {
        lit = want;
        World.startLamps(lit);
    }
    const view = camera(dt, paused ? 1 : acc / STEP, now);
    Gfx.render(view);
    if (state === 'menu')
        return;
    engineSound(!paused && (state === 'race' || state === 'fin' || state === 'cd'), P.sp, P.thr, P.nOn, P.drift);
    hud();
}
/* 60 fps frame limit, so fast screens do not run the GPU flat out (?fps=120, or ?fps=0 for no limit) */
const FPS = URLQ.has('fps') ? +URLQ.get('fps') || 0 : 60;
let due = 0;
function loop(now) {
    requestAnimationFrame(loop);
    if (FPS > 0) {
        if (now < due - 2)
            return;
        due += 1000 / FPS;
        if (now > due)
            due = now + 1000 / FPS;
    }
    const raw = last ? (now - last) / 1000 : .016;
    last = now;
    if (document.hidden)
        return;
    /* if the machine cannot keep up: first fewer pixels, then a lower graphics level */
    fa += (Math.min(raw, .25) - fa) * .04;
    if (fa > .027 && !paused) {
        if ((slow += raw) > 2.5) {
            if (Gfx.scale > .72)
                Gfx.scale -= .14;
            else if (!chose && gq < 2) {
                setGfx(gq + 1);
                flash('PERFORMANCE MODE', 1800);
            }
            slow = 0;
            fa = .016;
        }
    }
    else
        slow = 0;
    frame(Math.min(.05, raw), now);
}
if (URLQ.get('stats') === '1') {
    const el = document.body.appendChild(document.createElement('div')), a = [];
    let t0 = 0, u = 0;
    el.style.cssText = 'position:fixed;left:8px;top:45%;z-index:99;font:12px monospace;color:#0f0;background:#000a;padding:4px;pointer-events:none;white-space:pre';
    requestAnimationFrame(function f(t) {
        requestAnimationFrame(f);
        if (last === t0)
            return;
        t = last;
        const d = t - t0;
        if (t0 && d < 1000)
            a.push(d);
        t0 = t;
        if (a.length > 600)
            a.shift();
        if (t - u > 500 && a.length) {
            u = t;
            const b = a.slice().sort((x, y) => y - x), n = Math.max(1, Math.ceil(b.length * .01));
            el.textContent = 'avg ' + (1000 * b.length / b.reduce((x, y) => x + y)).toFixed(1) + ' fps\nslowest 1% ' + (b.slice(0, n).reduce((x, y) => x + y) / n).toFixed(1) + ' ms\ndraws ' + Gfx.stats.draws + '  triangles ' + (Gfx.stats.tris / 1e6).toFixed(2) + ' M\n' + Gfx.w + 'x' + Gfx.h + ' ' + QUALITY[gq].name;
        }
    });
}
/* ---------- boot ---------- */
function fail(msg) { $('err-msg').textContent = msg; $('err').hidden = false; $('menu').hidden = $('load').hidden = true; }
function boot() {
    try {
        Gfx.q = QUALITY[gq];
        Gfx.init($('c'));
        Gfx.makeShadows();
        Particles.init();
        Skids.init();
        Models.build();
        Particles.MAX = gq === 2 ? 900 : 3000;
        opts($('tracks'), TR, 0, i => load(i), (b, t) => b.innerHTML = t.n + '<small>' + t.d + '</small>');
        opts($('diff'), ['Rookie', 'Pro', 'Elite'], 1, i => df = i);
        opts($('cols'), CL, 0, i => { pc = i; load(ti); }, (b, c) => { b.style.background = '#' + c.toString(16).padStart(6, '0'); b.style.minHeight = '40px'; b.setAttribute('aria-label', 'Car colour ' + (CL.indexOf(c) + 1)); });
        opts($('gfx'), QUALITY.map(q => q.name), gq, i => { setGfx(i); chose = true; try {
            localStorage.setItem('apexGfx2', '' + i);
        }
        catch (e) { } load(ti); });
        $('go').onclick = () => hooks.start();
        load(0);
        $('load').hidden = true;
        $('menu').hidden = false;
        if (!URLQ.has('manual'))
            requestAnimationFrame(loop);
        window.apexReady = true;
    }
    catch (e) {
        console.error(e);
        fail(e.message || String(e));
    }
}
setTimeout(boot, 30);
