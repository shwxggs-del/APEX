"use strict";
/* Online races with room codes (PeerJS). Each player drives their own car with the unchanged physics;
   the host relays everyone's position. Online races have no bots. Single-player is untouched. */
(function () {
    if (URLQ.get('mp') === '0')
        return;
    const _start = hooks.start, _toMenu = hooks.toMenu, _results = hooks.results, _ai = hooks.ai, _step = hooks.step, _loc = hooks.loc, _pause = hooks.pause, KEYS = ['x', 'z', 'h', 'vx', 'vz', 'sp', 'nOn', 'thr', 'brk', 'steer', 'lap', 'cp', 'idx', 'prog', 'fin', 'best'];
    let peer = null, host = false, links = [], up = null, my = 0, code = '', live = false, timer = 0, slotCar = [];
    const box = document.body.appendChild(document.createElement('div'));
    box.className = 'ov';
    box.hidden = true;
    box.innerHTML = '<div class="card"><h1>MULTI<span>PLAYER</span></h1><p class="sub" id="nmsg"></p><button class="big" id="ncreate">CREATE ROOM</button><input id="ncode" maxlength="5" placeholder="ROOM CODE" autocomplete="off" autocapitalize="characters" autocorrect="off" spellcheck="false" enterkeyhint="go" style="box-sizing:border-box;width:100%;margin:10px 0;padding:10px;font-size:22px;text-align:center;text-transform:uppercase"><button class="big" id="njoin">JOIN</button><button class="big" id="ngo">START FOR EVERYONE</button><button class="big" id="nback" style="background:#fff2;color:#fff">BACK</button></div>';
    const say = (t) => $('nmsg').textContent = t, ui = hosting => { for (const i of ['ncreate', 'ncode', 'njoin'])
        $(i).hidden = hosting; $('ngo').hidden = !hosting; };
    function withPeer(f) { if (window.Peer)
        return f(); say('Loading connection service…'); const s = document.createElement('script'); s.src = 'https://unpkg.com/peerjs@1.5.4/dist/peerjs.min.js'; s.onload = () => f(); s.onerror = () => say('Could not load PeerJS. Check your internet.'); document.head.appendChild(s); }
    function leave() { const p = peer; peer = up = null; links = []; host = live = false; clearInterval(timer); if (p)
        p.destroy(); ui(false); }
    function drop(c) { if (!c)
        return; cars.splice(cars.indexOf(c), 1); }
    function lobby() { if (!host || live)
        return; const n = links.length + 1; say('Room ' + code + ' · ' + n + '/6 players. Share this code.'); links.forEach(l => l.send({ t: 'lobby', n })); }
    function create() {
        leave();
        withPeer(() => {
            code = Array.from({ length: 5 }, () => 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'[Math.random() * 31 | 0]).join('');
            host = true;
            const p = peer = new window.Peer('apexrush-' + code);
            p.on('open', () => { ui(true); lobby(); });
            p.on('error', e => say('Connection error: ' + e.type));
            p.on('connection', c => {
                c.on('open', () => { const slot = [1, 2, 3, 4, 5].find(n => !links.some(l => l.slot === n)); if (live || !slot)
                    return c.send({ t: 'no' }); c.slot = slot; links.push(c); lobby(); });
                c.on('data', d => { if (c.slot)
                    remote(c.slot, d.c); });
                c.on('close', () => { links = links.filter(l => l !== c); if (live && slotCar[c.slot]) {
                    drop(slotCar[c.slot]);
                    slotCar[c.slot] = null;
                } lobby(); });
            });
        });
    }
    function join() {
        const k = $('ncode').value.trim().toUpperCase();
        if (k.length !== 5)
            return say('Enter the 5-character code.');
        leave();
        withPeer(() => {
            const p = peer = new window.Peer();
            p.on('error', e => say(e.type === 'peer-unavailable' ? 'No room with that code.' : 'Connection error: ' + e.type));
            p.on('open', () => {
                say('Joining…');
                up = p.connect('apexrush-' + k, { reliable: true });
                up.on('data', d => { if (d.t === 'lobby')
                    say('In room ' + k + ' · ' + d.n + '/6. Waiting for the host.');
                else if (d.t === 'no')
                    say('That room is full or already racing.');
                else if (d.t === 'go')
                    begin(d);
                else if (live) {
                    slotCar.forEach((c, s) => { if (c && !d.all.some(a => a[0] === s)) {
                        drop(c);
                        slotCar[s] = null;
                    } });
                    d.all.forEach(a => a[0] !== my && remote(a[0], a[1]));
                } });
                up.on('close', () => { if (!peer)
                    return; leave(); _toMenu(); box.hidden = false; say('The host left the room.'); });
            });
        });
    }
    function begin(d) {
        my = d.you;
        ti = d.ti;
        df = d.df;
        const keep = pc;
        pc = my;
        _start();
        pc = keep;
        live = true;
        box.hidden = true;
        /* one car per real player, filled from the front of the grid; the bots are removed */
        const grid = cars.map(c => [c.x, c.z, c.idx, c.lo]), others = cars.filter(c => c !== P);
        slotCar = [];
        d.humans.slice().sort((a, b) => a - b).forEach((s, i) => {
            const c = slotCar[s] = s === my ? P : others.shift();
            [c.x, c.z, c.idx, c.lo] = grid[i];
            c.px = c.x;
            c.pz = c.z;
            c.tl = c.lo;
            if (c !== P) {
                c.name = 'Player ' + (s + 1);
                c.ai = false;
                c.net = { s: null, at: 0 };
            }
        });
        others.forEach(drop);
        cm.h = P.h;
        clearInterval(timer);
        timer = setInterval(() => {
            const pack = (c) => KEYS.map(k => c[k]);
            if (host) {
                const all = [];
                slotCar.forEach((c, s) => { if (c)
                    all.push([s, pack(c)]); });
                links.forEach(l => l.send({ t: 's', all }));
            }
            else if (up && up.open)
                up.send({ c: pack(P) });
        }, 50);
    }
    function remote(s, v) { const c = live && slotCar[s]; if (c && c.net) {
        c.net.s = v;
        c.net.at = performance.now();
    } }
    hooks.step = (c, dt) => {
        if (!c.net)
            return _step(c, dt);
        const v = c.net.s;
        if (!v)
            return;
        const age = Math.min(.25, (performance.now() - c.net.at) / 1000), x = v[0] + v[3] * age, z = v[1] + v[4] * age, k = Math.hypot(x - c.x, z - c.z) > 12 ? 1 : Math.min(1, dt * 12);
        c.x += (x - c.x) * k;
        c.z += (z - c.z) * k;
        c.h += wrapAngle(v[2] - c.h) * k;
        for (let i = 3; i < KEYS.length; i++)
            c[KEYS[i]] = v[i];
        c.vf = c.sp;
    };
    hooks.ai = (c, dt) => { if (!c.net)
        _ai(c, dt); };
    hooks.loc = (c) => { if (!c.net)
        _loc(c); };
    hooks.pause = () => { if (!live)
        _pause(); };
    hooks.results = () => { if (live && state !== 'fin')
        return; _results(); if (!live)
        return; if (host)
        $('ag').onclick = () => $('ngo').onclick();
    else
        $('ag').hidden = true; $('mn').onclick = () => hooks.toMenu(); };
    hooks.toMenu = () => { if (live)
        leave(); _toMenu(); };
    const open = document.createElement('button');
    open.className = 'big';
    open.textContent = 'MULTIPLAYER';
    open.style.cssText = 'background:#fff2;color:#fff';
    $('go').after(open);
    open.onclick = () => { box.hidden = false; ui(false); say('Create a room, or enter a friend’s code.'); };
    $('ncode').addEventListener('keydown', e => e.stopPropagation());
    $('ncreate').onclick = create;
    $('njoin').onclick = join;
    $('nback').onclick = () => { leave(); box.hidden = true; };
    $('ngo').onclick = () => { if (!links.length)
        return live ? flash('NO OTHER PLAYERS LEFT') : say('Room ' + code + ' · waiting for at least one friend to join.'); const d = { t: 'go', ti, df, humans: [0, ...links.map(l => l.slot)] }; links.forEach(l => l.send({ ...d, you: l.slot })); begin({ ...d, you: 0 }); };
})();
