"use strict";
/* engine, tyre and nitro sound: unchanged from the original game */
let AC, o1, o2, fl, eg, ng, sg2;
let mute = false;
function aud() {
    if (AC) {
        AC.resume();
        return;
    }
    AC = new (window.AudioContext || window.webkitAudioContext)();
    o1 = AC.createOscillator();
    o2 = AC.createOscillator();
    o1.type = 'sawtooth';
    o2.type = 'square';
    fl = AC.createBiquadFilter();
    fl.type = 'lowpass';
    eg = AC.createGain();
    eg.gain.value = 0;
    o1.connect(fl);
    o2.connect(fl);
    fl.connect(eg);
    eg.connect(AC.destination);
    o1.start();
    o2.start();
    const b = AC.createBuffer(1, AC.sampleRate, AC.sampleRate), d = b.getChannelData(0);
    for (let i = 0; i < d.length; i++)
        d[i] = Math.random() * 2 - 1;
    const n = AC.createBufferSource();
    n.buffer = b;
    n.loop = true;
    const bp = AC.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 1800;
    bp.Q.value = .8;
    ng = AC.createGain();
    ng.gain.value = 0;
    const lp = AC.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 500;
    sg2 = AC.createGain();
    sg2.gain.value = 0;
    n.connect(bp);
    bp.connect(ng);
    ng.connect(AC.destination);
    n.connect(lp);
    lp.connect(sg2);
    sg2.connect(AC.destination);
    n.start();
    AC.resume();
}
function engineSound(playing, sp, thr, nOn, drift) {
    if (!AC)
        return;
    const on = !mute && playing, t = AC.currentTime, g = Math.min(5, sp / 11 | 0), r = (sp - g * 11) / 11, f = 55 + g * 10 + r * (thr ? 70 : 45) + (nOn ? 20 : 0);
    o1.frequency.setTargetAtTime(f, t, .06);
    o2.frequency.setTargetAtTime(f * .5, t, .06);
    fl.frequency.setTargetAtTime(500 + (thr ? 900 : 300) + sp * 8, t, .1);
    eg.gain.setTargetAtTime(on ? .05 + (thr ? .05 : 0) : 0, t, .08);
    ng.gain.setTargetAtTime(on && drift ? .06 : 0, t, .05);
    sg2.gain.setTargetAtTime(on && nOn ? .22 : 0, t, .08);
}
function beep(f, d) {
    if (!AC || mute)
        return;
    const o = AC.createOscillator(), g = AC.createGain();
    o.type = 'square';
    o.frequency.value = f;
    g.gain.setValueAtTime(.06, AC.currentTime);
    g.gain.exponentialRampToValueAtTime(.001, AC.currentTime + d);
    o.connect(g);
    g.connect(AC.destination);
    o.start();
    o.stop(AC.currentTime + d);
}
