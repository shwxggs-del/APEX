"use strict";
const QUALITY = [
    { name: 'Ultra', dpr: 2, msaa: 4, shadow: 2048, taps: 16, fogSteps: 24, cloudSteps: 56, ssr: 1, ao: 1, blur: 1, mat: 1024, density: 1 },
    { name: 'High', dpr: 1.35, msaa: 4, shadow: 2048, taps: 9, fogSteps: 14, cloudSteps: 34, ssr: 1, ao: 1, blur: 1, mat: 1024, density: .7 },
    { name: 'Low', dpr: 1, msaa: 0, shadow: 1024, taps: 4, fogSteps: 7, cloudSteps: 18, ssr: 0, ao: 0, blur: 0, mat: 512, density: .3 }
];
const CASCADE = [16, 55, 190];
const Gfx = {
    canvas: null, q: QUALITY[1], scale: 1, w: 0, h: 0, frame: 0, fresh: 0,
    P: {}, T: {}, F: {},
    prevVP: m4.create(), vp: m4.create(), view: m4.create(), proj: m4.create(), sunVP: [m4.create(), m4.create(), m4.create()], texel: [1, 1, 1],
    bloom: [], cur: 0, giRect: [0, 0, 1, 1], stats: { draws: 0, tris: 0 },
    init(canvas) {
        this.canvas = canvas;
        gl = canvas.getContext('webgl2', { antialias: false, alpha: false, depth: false, powerPreference: 'high-performance' });
        if (!gl || !gl.getExtension('EXT_color_buffer_float'))
            throw new Error('This game needs WebGL 2 with float render targets (any recent Chrome, Edge, Firefox or Safari).');
        emptyVao = gl.createVertexArray();
        const P = this.P;
        P.scene = new Program(GEO_VS, SCENE_FS, 'scene');
        P.shadow = new Program(GEO_VS, SHADOW_FS, 'shadow');
        P.top = new Program(GEO_VS, TOP_FS, 'top');
        P.sky = new Program(SKY_VS, SKY_FS, 'sky');
        P.ssao = new Program(FSQ_VS, SSAO_FS, 'ssao');
        P.fog = new Program(FSQ_VS, FOG_FS, 'fog');
        P.cloud = new Program(FSQ_VS, CLOUD_FS, 'cloud');
        P.comp = new Program(FSQ_VS, COMPOSITE_FS, 'composite');
        P.down = new Program(FSQ_VS, DOWN_FS, 'down');
        P.up = new Program(FSQ_VS, UP_FS, 'up');
        P.final = new Program(FSQ_VS, FINAL_FS, 'final');
        P.part = new Program(PART_VS, PART_FS, 'particles');
        P.skid = new Program(SKID_VS, SKID_FS, 'skid');
        P.filter = new Program(FSQ_VS, FILTER_FS, 'filter');
        P.gi = new Program(FSQ_VS, GI_FS, 'gi');
        P.blur = new Program(FSQ_VS, BLUR_FS, 'blur');
        this.T.dummy = makeTex(1, 1, gl.RGBA8);
        Tex.buildMaterials(this.q.mat);
        Tex.buildNoise3(64);
        Tex.buildSigns();
    },
    setQuality(q) { if (q === this.q && this.T.shadow)
        return; this.q = q; this.w = 0; this.makeShadows(); },
    makeShadows() {
        const T = this.T;
        if (T.shadow) {
            gl.deleteTexture(T.shadow);
            this.F.shadow.forEach((f) => gl.deleteFramebuffer(f));
        }
        const s = this.q.shadow, t = gl.createTexture();
        gl.bindTexture(gl.TEXTURE_2D_ARRAY, t);
        gl.texStorage3D(gl.TEXTURE_2D_ARRAY, 1, gl.DEPTH_COMPONENT24, s, s, 3);
        for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE], [gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE]])
            gl.texParameteri(gl.TEXTURE_2D_ARRAY, k, v);
        T.shadow = t;
        this.F.shadow = [0, 1, 2].map(i => { const f = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.framebufferTextureLayer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, t, 0, i); gl.drawBuffers([gl.NONE]); gl.readBuffer(gl.NONE); return f; });
    },
    resize() {
        const q = this.q, dpr = Math.min(window.devicePixelRatio || 1, q.dpr) * this.scale;
        const w = Math.max(2, Math.round(innerWidth * dpr)), h = Math.max(2, Math.round(innerHeight * dpr));
        if (w === this.w && h === this.h)
            return;
        this.w = w;
        this.h = h;
        this.canvas.width = w;
        this.canvas.height = h;
        const T = this.T, F = this.F, hw = w >> 1 || 1, hh = h >> 1 || 1;
        for (const k of ['scene', 'depth0', 'depth1', 'hdr0', 'hdr1', 'ao', 'fog', 'cloud0', 'cloud1'])
            if (T[k])
                gl.deleteTexture(T[k]);
        for (const k of ['res0', 'res1', 'hdr0', 'hdr1', 'ao', 'fog', 'cloud0', 'cloud1', 'msaa'])
            if (F[k])
                gl.deleteFramebuffer(F[k]);
        for (const k of ['rbC', 'rbD'])
            if (T[k])
                gl.deleteRenderbuffer(T[k]);
        this.bloom.forEach(b => { gl.deleteTexture(b.t); gl.deleteFramebuffer(b.f); });
        T.scene = makeTex(w, h, gl.RGBA16F);
        for (const i of [0, 1]) {
            T['depth' + i] = makeTex(w, h, gl.DEPTH_COMPONENT24, gl.NEAREST);
            F['res' + i] = makeFbo(T.scene, T['depth' + i]);
            T['hdr' + i] = makeTex(w, h, gl.RGBA16F);
            F['hdr' + i] = makeFbo(T['hdr' + i]);
            T['cloud' + i] = makeTex(hw, hh, gl.RGBA16F);
            F['cloud' + i] = makeFbo(T['cloud' + i]);
        }
        T.ao = makeTex(hw, hh, gl.RGBA8);
        F.ao = makeFbo(T.ao);
        T.fog = makeTex(hw, hh, gl.RGBA16F);
        F.fog = makeFbo(T.fog);
        const samples = Math.min(q.msaa, gl.getParameter(gl.MAX_SAMPLES));
        F.msaa = null;
        T.rbC = T.rbD = null;
        if (samples > 1) {
            F.msaa = gl.createFramebuffer();
            gl.bindFramebuffer(gl.FRAMEBUFFER, F.msaa);
            for (const [key, fmt, at] of [['rbC', gl.RGBA16F, gl.COLOR_ATTACHMENT0], ['rbD', gl.DEPTH_COMPONENT24, gl.DEPTH_ATTACHMENT]]) {
                T[key] = gl.createRenderbuffer();
                gl.bindRenderbuffer(gl.RENDERBUFFER, T[key]);
                gl.renderbufferStorageMultisample(gl.RENDERBUFFER, samples, fmt, w, h);
                gl.framebufferRenderbuffer(gl.FRAMEBUFFER, at, gl.RENDERBUFFER, T[key]);
            }
        }
        this.bloom = [];
        let bw = w, bh = h;
        for (let i = 0; i < 6; i++) {
            bw = Math.max(1, bw >> 1);
            bh = Math.max(1, bh >> 1);
            const t = makeTex(bw, bh, gl.RGBA16F);
            this.bloom.push({ t, f: makeFbo(t), w: bw, h: bh });
        }
        this.fresh = 0;
    },
    /* ---------- drawing the world ---------- */
    drawWorld(planes, eye, pass, cascade = 0) {
        const vis = (b) => !planes || planes.every(p => p[0] * b.cx + p[1] * b.cy + p[2] * b.cz + p[3] > -b.r);
        const draw = (b) => { b.draw(); this.stats.draws++; this.stats.tris += b.n * b.mesh.count / 3; };
        for (const b of World.statics)
            if ((pass !== 'top' || b.gi) && vis(b))
                draw(b);
        for (const [name, L] of Object.entries(World.layers)) {
            if (pass === 'shadow' && (!L.shadow || (cascade === 2 && (name === 'fan' || name === 'bush' || name === 'shrub' || name === 'railPost'))))
                continue;
            if (pass === 'env' && !L.reflect)
                continue;
            if (pass === 'top' && (name === 'grass' || name === 'pebble' || name === 'mountain' || name === 'mesa'))
                continue;
            for (const c of L.chunks) {
                const b = c.near, d = pass === 'top' ? 0 : Math.max(0, Math.hypot(b.cx - eye[0], b.cz - eye[2]) - b.r * .7);
                if (d > L.maxAt * (this.q.density < .5 ? .7 : 1) || !vis(b))
                    continue;
                draw(c.far && d > L.lodAt * (this.q.density < .5 ? .6 : 1) ? c.far : b);
            }
        }
    },
    sceneUniforms(vp, eye, time, excite, o) {
        const th = World.theme, T = this.T, p = this.P.scene.use(), v = o.view;
        p.m('uViewProj', vp).v3('uCam', eye).f('uTime', time).f('uExcite', excite);
        this.sky(p);
        p.t('uShadow', 0, T.shadow, gl.TEXTURE_2D_ARRAY).t('uMatTex', 1, Tex.matArray, gl.TEXTURE_2D_ARRAY).t('uEnv', 2, o.env, gl.TEXTURE_CUBE_MAP).t('uIrr', 3, o.irr, gl.TEXTURE_CUBE_MAP)
            .t('uGI', 4, o.gi ? T.gi : T.dummy).t('uSigns', 5, Tex.signs).t('uPrevColor', 6, o.ssr ? T['hdr' + (1 - this.cur)] : T.dummy).t('uPrevDepth', 7, o.ssr ? T['depth' + (1 - this.cur)] : T.dummy).t('uNoise3', 8, Tex.noise3, gl.TEXTURE_3D);
        p.m('uSunVP[0]', this.sunVP).f('uCascade', o.shadows ? CASCADE[0] : 0, o.shadows ? CASCADE[1] : 0, o.shadows ? CASCADE[2] : 0).v3('uTexelW', this.texel)
            .f('uShadowTexel', 1 / this.q.shadow).i('uShadowTaps', this.q.taps)
            .v3('uRoadAlbedo', th.road).f('uRoadW', th.W).f('uRoadLen', N * World.SP).f('uWet', th.wet).f('uIsCar', 0).f('uEnvMips', 6).f('uCloudCover', th.cover).f('uCloudShadow', th.kind === 'forest' ? .7 : 1)
            .f('uSSR', o.ssr ? 1 : 0).f('uNight', th.night).i('uGroundLayer', th.kind === 'forest' ? 2 : 3)
            .f('uGIOn', o.gi ? 1 : 0).f('uGIRect', this.giRect[0], this.giRect[1], this.giRect[2], this.giRect[3]).m('uPrevVP', this.prevVP).f('uNearFar', .4, 3000)
            .f('uHeadOn', v ? v.head.on : 0).v3('uHeadPos', v ? v.head.pos : [0, 0, 0]).v3('uHeadDir', v ? v.head.dir : [0, 0, 1]).f('uTail', v ? v.tail.k : 0).v3('uTailPos', v ? v.tail.pos : [0, 0, 0]);
        return p;
    },
    sky(p) { const th = World.theme; p.v3('uZenith', th.zenith).v3('uHorizon', th.horizon).v3('uHazeCol', th.haze).v3('uSunDir', th.sunDir).v3('uSunE', th.sun).v3('uGroundCol', th.ground); },
    drawSky(vp, eye, disk) {
        const p = this.P.sky.use();
        this.sky(p);
        p.m('uInvVP', m4.invert(vp)).v3('uCam', eye).f('uDisk', disk);
        gl.depthFunc(gl.LEQUAL);
        gl.depthMask(false);
        fullscreen();
        gl.depthMask(true);
        gl.depthFunc(gl.LESS);
    },
    /* ---------- per track: bake indirect light, capture the environment ---------- */
    setTheme() {
        this.bakeGI();
        this.captureEnv();
        this.fresh = 0;
    },
    bakeGI() {
        const th = World.theme, T = this.T, b = World.bounds, pad = 70;
        const x0 = b[0] - pad, z0 = b[1] - pad, w = b[2] - b[0] + 2 * pad, h = b[3] - b[1] + 2 * pad;
        this.giRect = [x0, z0, w, h];
        const S = 768, G = 512;
        const top = makeTex(S, S, gl.RGBA16F), rb = gl.createRenderbuffer(), f = makeFbo(top);
        gl.bindRenderbuffer(gl.RENDERBUFFER, rb);
        gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT24, S, S);
        gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, rb);
        bindTarget(f, S, S);
        gl.enable(gl.DEPTH_TEST);
        gl.disable(gl.BLEND);
        gl.clearColor(th.grass[0], th.grass[1], th.grass[2], 0);
        gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
        /* straight down: clip x,y = world x,z; higher things win the depth test */
        const m = new Float32Array(16);
        m[0] = 2 / w;
        m[12] = -2 * x0 / w - 1;
        m[9] = 2 / h;
        m[13] = -2 * z0 / h - 1;
        m[6] = -1 / 200;
        m[15] = 1;
        this.P.top.use().m('uViewProj', m).f('uTime', 0).f('uExcite', 0).v3('uRoadAlbedo', th.road);
        this.drawWorld(null, [0, 0, 0], 'top');
        const a = makeTex(G, G, gl.RGBA16F), c = makeTex(G, G, gl.RGBA16F), fa = makeFbo(a), fc = makeFbo(c);
        gl.disable(gl.DEPTH_TEST);
        bindTarget(fa, G, G);
        this.P.gi.use().t('uTop', 0, top).f('uExtent', w, h).v3('uSunDir', th.sunDir).v3('uSunE', th.sun);
        fullscreen();
        bindTarget(fc, G, G);
        this.P.blur.use().t('uTex', 0, a).f('uDir', 1 / G, 0);
        fullscreen();
        bindTarget(fa, G, G);
        this.P.blur.use().t('uTex', 0, c).f('uDir', 0, 1 / G);
        fullscreen();
        if (T.gi)
            gl.deleteTexture(T.gi);
        T.gi = a;
        [f, fa, fc].forEach(x => gl.deleteFramebuffer(x));
        gl.deleteTexture(top);
        gl.deleteTexture(c);
        gl.deleteRenderbuffer(rb);
    },
    captureEnv() {
        const th = World.theme, T = this.T, S = 128, MIPS = 6;
        const cube = (size, levels) => {
            const t = gl.createTexture();
            gl.bindTexture(gl.TEXTURE_CUBE_MAP, t);
            gl.texStorage2D(gl.TEXTURE_CUBE_MAP, levels, gl.RGBA16F, size, size);
            gl.texParameteri(gl.TEXTURE_CUBE_MAP, gl.TEXTURE_MIN_FILTER, levels > 1 ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR);
            return t;
        };
        for (const k of ['envSpec', 'envIrr'])
            if (T[k])
                gl.deleteTexture(T[k]);
        const src = cube(S, 8), f = gl.createFramebuffer(), rb = gl.createRenderbuffer();
        gl.bindRenderbuffer(gl.RENDERBUFFER, rb);
        gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT24, S, S);
        const s = World.S[0], eye = [s.x, 2.2, s.z];
        const faces = [[[1, 0, 0], [0, -1, 0]], [[-1, 0, 0], [0, -1, 0]], [[0, 1, 0], [0, 0, 1]], [[0, -1, 0], [0, 0, -1]], [[0, 0, 1], [0, -1, 0]], [[0, 0, -1], [0, -1, 0]]];
        const proj = m4.perspective(90, 1, .5, 2500);
        const capture = (lit) => {
            gl.bindFramebuffer(gl.FRAMEBUFFER, f);
            gl.viewport(0, 0, S, S);
            faces.forEach(([d, up], i) => {
                gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_CUBE_MAP_POSITIVE_X + i, src, 0);
                gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, rb);
                gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
                const vp = m4.mul(proj, m4.lookAt(eye, vadd(eye, d), up));
                gl.enable(gl.DEPTH_TEST);
                if (lit) {
                    this.sceneUniforms(vp, eye, 0, 0, { env: lit.env, irr: lit.irr, gi: true, ssr: false, shadows: false });
                    this.drawWorld(m4.planes(vp), eye, 'env');
                }
                this.drawSky(vp, eye, 0);
            });
            gl.bindTexture(gl.TEXTURE_CUBE_MAP, src);
            gl.generateMipmap(gl.TEXTURE_CUBE_MAP);
        };
        const filter = () => {
            const spec = cube(S, MIPS), irr = cube(16, 1), ff = gl.createFramebuffer();
            gl.bindFramebuffer(gl.FRAMEBUFFER, ff);
            gl.disable(gl.DEPTH_TEST);
            const run = (dst, level, size, rough, diffuse) => {
                gl.viewport(0, 0, size, size);
                const p = this.P.filter.use().t('uSrc', 0, src, gl.TEXTURE_CUBE_MAP).f('uRough', rough).i('uDiffuse', diffuse);
                for (let i = 0; i < 6; i++) {
                    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_CUBE_MAP_POSITIVE_X + i, dst, level);
                    p.i('uFace', i);
                    fullscreen();
                }
            };
            for (let l = 0; l < MIPS; l++)
                run(spec, l, S >> l, l / (MIPS - 1), 0);
            run(irr, 0, 16, 1, 1);
            gl.deleteFramebuffer(ff);
            return { env: spec, irr };
        };
        gl.clearColor(0, 0, 0, 1);
        capture(null);
        const sky = filter();
        capture(sky);
        const full = filter();
        T.envSpec = full.env;
        T.envIrr = full.irr;
        [src, sky.env, sky.irr].forEach(t => gl.deleteTexture(t));
        gl.deleteFramebuffer(f);
        gl.deleteRenderbuffer(rb);
    },
    /* ---------- frame ---------- */
    cascades(eye, fwd, fov, aspect) {
        const sd = World.theme.sunDir, L = m4.lookAt(sd, [0, 0, 0], [0, 1, 0]), k = Math.tan(fov * PI / 360) * Math.hypot(1, aspect);
        for (let i = 0; i < 3; i++) {
            const n = i ? CASCADE[i - 1] * .85 : 0, f = CASCADE[i], c = Math.min(f, (n + f) * .5 * (1 + k * k));
            const r = Math.ceil(Math.max(Math.hypot(f - c, f * k), Math.hypot(c - n, n * k)) / 4) * 4, t = 2 * r / this.q.shadow;
            const p = vadd(eye, [fwd[0] * c, fwd[1] * c, fwd[2] * c]);
            const x = L[0] * p[0] + L[4] * p[1] + L[8] * p[2] + L[12], y = L[1] * p[0] + L[5] * p[1] + L[9] * p[2] + L[13], z = L[2] * p[0] + L[6] * p[1] + L[10] * p[2] + L[14];
            const sx = Math.floor(x / t) * t, sy = Math.floor(y / t) * t;
            m4.mul(m4.ortho(sx - r, sx + r, sy - r, sy + r, -z - 260, -z + 260), L, this.sunVP[i]);
            this.texel[i] = t;
        }
    },
    render(v) {
        this.resize();
        const q = this.q, P = this.P, T = this.T, F = this.F, th = World.theme, w = this.w, h = this.h, hw = w >> 1 || 1, hh = h >> 1 || 1;
        this.stats.draws = this.stats.tris = 0;
        const aspect = w / h;
        this.view = m4.lookAt(v.eye, v.target, [0, 1, 0]);
        this.proj = m4.perspective(v.fov, aspect, .4, 3000);
        this.proj[8] = v.shift; /* slides the picture sideways so the menu does not cover the car */
        m4.mul(this.proj, this.view, this.vp);
        const inv = m4.invert(this.vp), fwd = vnorm(vsub(v.target, v.eye));
        this.cascades(v.eye, fwd, v.fov, aspect);
        /* 1. shadow cascades */
        gl.enable(gl.DEPTH_TEST);
        gl.depthMask(true);
        gl.depthFunc(gl.LESS);
        gl.disable(gl.BLEND);
        gl.disable(gl.CULL_FACE);
        gl.enable(gl.POLYGON_OFFSET_FILL);
        gl.polygonOffset(1.2, 2);
        for (let i = 0; i < 3; i++) {
            bindTarget(F.shadow[i], q.shadow, q.shadow);
            gl.clear(gl.DEPTH_BUFFER_BIT);
            P.shadow.use().m('uViewProj', this.sunVP[i]).f('uTime', v.time).f('uExcite', v.excite);
            this.drawWorld(m4.planes(this.sunVP[i]), v.eye, 'shadow', i);
            v.cars.forEach(b => b.draw());
        }
        gl.disable(gl.POLYGON_OFFSET_FILL);
        /* 2. scene */
        const main = F.msaa || F['res' + this.cur];
        bindTarget(main, w, h);
        gl.clearColor(0, 0, 0, 0);
        gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
        const sp = this.sceneUniforms(this.vp, v.eye, v.time, v.excite, { env: T.envSpec, irr: T.envIrr, gi: true, ssr: !!q.ssr && this.fresh > 1, shadows: true, view: v });
        /* cars first: they are close, and hide what is behind them early */
        sp.f('uIsCar', 1);
        v.cars.forEach(b => { b.draw(); this.stats.draws++; this.stats.tris += b.n * b.mesh.count / 3; });
        sp.f('uIsCar', 0);
        World.gridLamps.draw();
        this.drawWorld(m4.planes(this.vp), v.eye, 'main');
        /* tyre marks keep the alpha channel of the road under them */
        gl.enable(gl.BLEND);
        gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ZERO, gl.ONE);
        gl.depthMask(false);
        P.skid.use().m('uViewProj', this.vp);
        Skids.draw();
        gl.depthMask(true);
        gl.disable(gl.BLEND);
        this.drawSky(this.vp, v.eye, 1);
        if (F.msaa) {
            gl.bindFramebuffer(gl.READ_FRAMEBUFFER, F.msaa);
            gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, F['res' + this.cur]);
            gl.blitFramebuffer(0, 0, w, h, 0, 0, w, h, gl.COLOR_BUFFER_BIT, gl.NEAREST);
            gl.blitFramebuffer(0, 0, w, h, 0, 0, w, h, gl.DEPTH_BUFFER_BIT, gl.NEAREST);
        }
        const depth = T['depth' + this.cur];
        gl.disable(gl.DEPTH_TEST);
        /* 3. half resolution: ambient occlusion, fog with sun shafts, clouds */
        if (q.ao) {
            bindTarget(F.ao, hw, hh);
            P.ssao.use().t('uDepth', 0, depth).m('uProj', this.proj).f('uTexel', 1 / hw, 1 / hh).f('uNearFar', .4, 3000);
            fullscreen();
        }
        bindTarget(F.fog, hw, hh);
        const fp = P.fog.use().t('uShadow', 0, T.shadow, gl.TEXTURE_2D_ARRAY).t('uDepth', 1, depth).m('uInvVP', inv).v3('uCam', v.eye).v3('uSunDir', th.sunDir).v3('uSunE', th.sun)
            .v3('uAmbFog', vadd(mulC(th.horizon, .35), mulC(th.zenith, .5))).f('uFog', th.fog).i('uSteps', q.fogSteps).f('uNearFar', .4, 3000);
        fp.m('uSunVP[0]', this.sunVP).f('uCascade', CASCADE[0], CASCADE[1], CASCADE[2]).v3('uTexelW', this.texel).f('uShadowTexel', 1 / q.shadow).i('uShadowTaps', 1);
        fullscreen();
        const c0 = this.frame & 1, cloudOut = 'cloud' + c0;
        bindTarget(F[cloudOut], hw, hh);
        const cp = P.cloud.use();
        this.sky(cp);
        cp.m('uInvVP', inv).m('uPrevVP', this.prevVP).v3('uCam', v.eye).f('uTime', v.time).f('uCover', th.cover).f('uFrame', this.frame % 64).f('uBlend', this.fresh ? .12 : 1).i('uSteps', q.cloudSteps)
            .t('uNoise3', 0, Tex.noise3, gl.TEXTURE_3D).t('uHist', 1, T['cloud' + (1 - c0)]);
        fullscreen();
        /* 4. composite */
        const hdr = T['hdr' + this.cur];
        bindTarget(F['hdr' + this.cur], w, h);
        const cm = P.comp.use();
        this.sky(cm);
        cm.t('uScene', 0, T.scene).t('uDepth', 1, depth).t('uAO', 2, q.ao ? T.ao : T.dummy).t('uFogTex', 3, T.fog).t('uCloud', 4, T[cloudOut])
            .m('uInvVP', inv).v3('uCam', v.eye).f('uHalfTexel', 1 / hw, 1 / hh).f('uNearFar', .4, 3000).f('uHazeK', th.hazeK).f('uAOOn', q.ao).f('uFogOn', 1).f('uCloudOn', 1);
        fullscreen();
        /* 5. particles, softened against the depth buffer */
        gl.enable(gl.BLEND);
        gl.blendFuncSeparate(gl.ONE, gl.ONE_MINUS_SRC_ALPHA, gl.ZERO, gl.ONE);
        P.part.use().m('uView', this.view).m('uProj', this.proj).f('uNearFar', .4, 3000).f('uRes', w, h).t('uDepth', 0, depth).t('uNoise3', 1, Tex.noise3, gl.TEXTURE_3D);
        Particles.draw(v.eye);
        gl.disable(gl.BLEND);
        /* 6. bloom */
        let src = hdr, sw = w, sh = h;
        this.bloom.forEach((b, i) => { bindTarget(b.f, b.w, b.h); P.down.use().t('uTex', 0, src).f('uTexel', 1 / sw, 1 / sh).f('uFirst', i ? 0 : 1); fullscreen(); src = b.t; sw = b.w; sh = b.h; });
        gl.enable(gl.BLEND);
        gl.blendFunc(gl.ONE, gl.ONE);
        for (let i = this.bloom.length - 1; i > 0; i--) {
            const a = this.bloom[i], b = this.bloom[i - 1];
            bindTarget(b.f, b.w, b.h);
            P.up.use().t('uTex', 0, a.t).f('uTexel', 1 / a.w, 1 / a.h);
            fullscreen();
        }
        gl.disable(gl.BLEND);
        /* 7. tone mapping to the screen */
        bindTarget(null, w, h);
        P.final.use().t('uHdr', 0, hdr).t('uBloom', 1, this.bloom[0].t).t('uDepth', 2, depth).m('uInvVP', inv).m('uPrevVP', this.prevVP)
            .f('uExposure', th.exposure).f('uBlur', q.blur && this.fresh > 1 ? v.blur : 0).f('uBloomK', .11).f('uNitro', v.nitro).f('uSpeed', v.speed).f('uSat', th.sat);
        fullscreen();
        this.prevVP.set(this.vp);
        this.cur = 1 - this.cur;
        this.frame++;
        this.fresh++;
    }
};
