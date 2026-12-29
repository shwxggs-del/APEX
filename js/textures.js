"use strict";
/* procedural textures, generated once on the GPU */
const Tex = {
    matArray: null, noise3: null, signs: null,
    MAT_LAYERS: 11,
    /* tiling normal + roughness + albedo maps, one array layer per surface */
    buildMaterials(size) {
        const prog = new Program(FSQ_VS, MATGEN_FS, 'matgen'), tex = gl.createTexture(), levels = Math.log2(size) + 1;
        gl.bindTexture(gl.TEXTURE_2D_ARRAY, tex);
        gl.texStorage3D(gl.TEXTURE_2D_ARRAY, levels, gl.RGBA8, size, size, this.MAT_LAYERS);
        const f = gl.createFramebuffer();
        gl.bindFramebuffer(gl.FRAMEBUFFER, f);
        gl.viewport(0, 0, size, size);
        prog.use().f('uSize', size);
        for (let i = 0; i < this.MAT_LAYERS; i++) {
            gl.framebufferTextureLayer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, tex, 0, i);
            prog.i('uLayer', i);
            fullscreen();
        }
        gl.bindTexture(gl.TEXTURE_2D_ARRAY, tex);
        gl.generateMipmap(gl.TEXTURE_2D_ARRAY);
        gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
        gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_WRAP_S, gl.REPEAT);
        gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_WRAP_T, gl.REPEAT);
        const an = gl.getExtension('EXT_texture_filter_anisotropic');
        if (an)
            gl.texParameterf(gl.TEXTURE_2D_ARRAY, an.TEXTURE_MAX_ANISOTROPY_EXT, Math.min(8, gl.getParameter(an.MAX_TEXTURE_MAX_ANISOTROPY_EXT)));
        gl.deleteFramebuffer(f);
        this.matArray = tex;
    },
    buildNoise3(size = 64) {
        const prog = new Program(FSQ_VS, NOISE3_FS, 'noise3'), tex = gl.createTexture();
        gl.bindTexture(gl.TEXTURE_3D, tex);
        gl.texStorage3D(gl.TEXTURE_3D, Math.log2(size) + 1, gl.RGBA8, size, size, size);
        const f = gl.createFramebuffer();
        gl.bindFramebuffer(gl.FRAMEBUFFER, f);
        gl.viewport(0, 0, size, size);
        prog.use();
        for (let z = 0; z < size; z++) {
            gl.framebufferTextureLayer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, tex, 0, z);
            prog.f('uZ', (z + .5) / size);
            fullscreen();
        }
        gl.bindTexture(gl.TEXTURE_3D, tex);
        gl.generateMipmap(gl.TEXTURE_3D);
        for (const w of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T, gl.TEXTURE_WRAP_R])
            gl.texParameteri(gl.TEXTURE_3D, w, gl.REPEAT);
        gl.texParameteri(gl.TEXTURE_3D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
        gl.deleteFramebuffer(f);
        this.noise3 = tex;
    },
    /* trackside advertising: eight panels with made-up brands */
    buildSigns() {
        const c = document.createElement('canvas');
        c.width = 1024;
        c.height = 1024;
        const x = c.getContext('2d');
        const P = [['APEX RUSH', '#10131f', '#ffb020'], ['VORTEX FUELS', '#c8102e', '#ffffff'], ['NOVA TYRES', '#f4c20d', '#131313'], ['HELIX', '#0b3d91', '#ffffff'],
            ['KITE ENERGY', '#111111', '#7cff4d'], ['MERIDIAN', '#eef1f5', '#10131f'], ['BLAZE BRAKES', '#ff5e3a', '#1a0b00'], ['ORBITAL', '#3a1466', '#8fd0ff']];
        P.forEach(([t, bg, fg], i) => {
            const px = (i % 2) * 512, py = (i / 2 | 0) * 256;
            x.fillStyle = bg;
            x.fillRect(px, py, 512, 256);
            x.fillStyle = fg;
            x.globalAlpha = .9;
            x.fillRect(px, py + 14, 512, 10);
            x.fillRect(px, py + 232, 512, 10);
            x.globalAlpha = 1;
            x.font = 'italic 900 88px system-ui, Arial, sans-serif';
            x.textAlign = 'center';
            x.textBaseline = 'middle';
            const w = x.measureText(t).width, k = Math.min(1, 470 / w);
            x.save();
            x.translate(px + 256, py + 128);
            x.scale(k, 1.15);
            x.fillText(t, 0, 0);
            x.restore();
        });
        const tex = gl.createTexture();
        gl.bindTexture(gl.TEXTURE_2D, tex);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.SRGB8_ALPHA8, gl.RGBA, gl.UNSIGNED_BYTE, c);
        gl.generateMipmap(gl.TEXTURE_2D);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
        const an = gl.getExtension('EXT_texture_filter_anisotropic');
        if (an)
            gl.texParameterf(gl.TEXTURE_2D, an.TEXTURE_MAX_ANISOTROPY_EXT, 4);
        this.signs = tex;
    }
};
