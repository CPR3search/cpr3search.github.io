/* ==========================================================
   Live background — a quiet animated canvas behind the Home
   intro band and the page headers
   ----------------------------------------------------------
   Styles (pick one with SITE.background in js/site.js; a page
   can override with data-live-style, and ?bg=<style> previews):

     network   nodes drift and link up; orange pulses travel a
               link and the node they reach glows
     flow      fine streaks drifting along slow, smooth currents
     contour   topographic lines of a slowly shifting landscape
     grid      a dot grid that brightens as soft waves pass, with
               occasional orange sparks

   Every style uses the logo colors (--logo-ink, --logo-accent),
   is faded behind the text by CSS (.live-bg), pauses when off
   screen or in a background tab, and draws one still frame when
   the reader prefers reduced motion.

   Use: any element with data-live-bg ("hero" or "header");
   page headers opt in automatically.
   ========================================================== */

(function () {
    'use strict';

    if (!window.HTMLCanvasElement || !document.querySelector) return;

    var reduced = matchMedia('(prefers-reduced-motion: reduce)');
    var STRENGTH = { hero: 1, header: 0.75 };

    /* ── Helpers ─────────────────────────────────────────── */
    function readColors() {
        var cs = getComputedStyle(document.documentElement);
        var get = function (n, d) { return (cs.getPropertyValue(n) || '').trim() || d; };
        return { ink: rgb(get('--logo-ink', '#1a4480')), acc: rgb(get('--logo-accent', '#dd6a3c')) };
    }
    function rgb(c) {
        if (c.charAt(0) === '#') {
            var h = c.slice(1);
            if (h.length === 3) h = h.replace(/./g, '$&$&');
            return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)];
        }
        var m = c.match(/\d+(\.\d+)?/g) || [26, 68, 128];
        return [+m[0], +m[1], +m[2]];
    }
    function rgba(c, a) { return 'rgba(' + c[0] + ',' + c[1] + ',' + c[2] + ',' + Math.max(0, Math.min(1, a)).toFixed(3) + ')'; }
    function rand(a, b) { return a + Math.random() * (b - a); }

    /* Smooth 3D gradient noise (Perlin), returns roughly -1..1 */
    var noise3 = (function () {
        var p = new Uint8Array(512), perm = [];
        for (var i = 0; i < 256; i++) perm[i] = i;
        for (i = 255; i > 0; i--) { var j = Math.floor(Math.random() * (i + 1)), t = perm[i]; perm[i] = perm[j]; perm[j] = t; }
        for (i = 0; i < 512; i++) p[i] = perm[i & 255];
        function fade(t) { return t * t * t * (t * (t * 6 - 15) + 10); }
        function lerp(t, a, b) { return a + t * (b - a); }
        function grad(h, x, y, z) {
            var u = (h & 15) < 8 ? x : y, v = (h & 15) < 4 ? y : ((h & 15) === 12 || (h & 15) === 14 ? x : z);
            return ((h & 1) ? -u : u) + ((h & 2) ? -v : v);
        }
        return function (x, y, z) {
            var X = Math.floor(x) & 255, Y = Math.floor(y) & 255, Z = Math.floor(z) & 255;
            x -= Math.floor(x); y -= Math.floor(y); z -= Math.floor(z);
            var u = fade(x), v = fade(y), w = fade(z);
            var A = p[X] + Y, AA = p[A] + Z, AB = p[A + 1] + Z, B = p[X + 1] + Y, BA = p[B] + Z, BB = p[B + 1] + Z;
            return lerp(w, lerp(v, lerp(u, grad(p[AA], x, y, z), grad(p[BA], x - 1, y, z)),
                lerp(u, grad(p[AB], x, y - 1, z), grad(p[BB], x - 1, y - 1, z))),
                lerp(v, lerp(u, grad(p[AA + 1], x, y, z - 1), grad(p[BA + 1], x - 1, y, z - 1)),
                    lerp(u, grad(p[AB + 1], x, y - 1, z - 1), grad(p[BB + 1], x - 1, y - 1, z - 1))));
        };
    })();

    /* ── Styles: each returns { resize(W, H), draw(ctx, dt, still) } ── */
    var STYLES = {};

    /* network: drifting nodes, links between neighbours, pulses cause -> effect */
    STYLES.network = function (k, col) {
        var W, H, nodes = [], pulses = [], since = 0, linkDist = 140;
        function links() {
            var out = [], d2max = linkDist * linkDist;
            for (var i = 0; i < nodes.length; i++) for (var j = i + 1; j < nodes.length; j++) {
                var dx = nodes[i].x - nodes[j].x, dy = nodes[i].y - nodes[j].y, d2 = dx * dx + dy * dy;
                if (d2 < d2max) out.push({ a: i, b: j, k: 1 - Math.sqrt(d2) / linkDist });
            }
            return out;
        }
        return {
            resize: function (w, h) {
                W = w; H = h; nodes = []; pulses = [];
                var n = Math.max(12, Math.min(90, Math.round(W * H / (10000 / k))));
                for (var i = 0; i < n; i++) nodes.push({ x: rand(0, W), y: rand(0, H), vx: rand(-0.12, 0.12), vy: rand(-0.08, 0.08), r: rand(1.4, 2.6), glow: 0 });
            },
            draw: function (ctx, dt) {
                var A = 0.55 * k, s = dt / 16.7, c = col();
                ctx.clearRect(0, 0, W, H);
                nodes.forEach(function (n) {
                    n.x += n.vx * s; n.y += n.vy * s;
                    if (n.x < -10) n.x = W + 10; else if (n.x > W + 10) n.x = -10;
                    if (n.y < -10) n.y = H + 10; else if (n.y > H + 10) n.y = -10;
                    if (n.glow > 0) n.glow = Math.max(0, n.glow - dt / 900);
                });
                var ls = links();
                ctx.lineWidth = 1;
                ls.forEach(function (l) {
                    var p = nodes[l.a], q = nodes[l.b];
                    ctx.strokeStyle = rgba(c.ink, A * 0.45 * l.k);
                    ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(q.x, q.y); ctx.stroke();
                });
                nodes.forEach(function (n) {
                    if (n.glow > 0) { ctx.fillStyle = rgba(c.acc, A * 0.35 * n.glow); ctx.beginPath(); ctx.arc(n.x, n.y, n.r + 7 * n.glow, 0, 7); ctx.fill(); }
                    ctx.fillStyle = rgba(c.ink, A * 0.9); ctx.beginPath(); ctx.arc(n.x, n.y, n.r, 0, 7); ctx.fill();
                });
                since += dt;
                if (dt && since > 800 && pulses.length < 6 && ls.length) {
                    since = 0;
                    var l = ls[Math.floor(Math.random() * ls.length)], f = Math.random() < 0.5;
                    pulses.push({ from: f ? l.b : l.a, to: f ? l.a : l.b, t: 0, v: rand(0.45, 0.8) });
                }
                for (var i = pulses.length - 1; i >= 0; i--) {
                    var pu = pulses[i], a = nodes[pu.from], b = nodes[pu.to], dx = b.x - a.x, dy = b.y - a.y, len = Math.sqrt(dx * dx + dy * dy);
                    if (!len || len > linkDist * 1.3) { pulses.splice(i, 1); continue; }
                    pu.t += pu.v * dt / 1000 * (120 / len);
                    if (pu.t >= 1) { b.glow = 1; pulses.splice(i, 1); continue; }
                    var x = a.x + dx * pu.t, y = a.y + dy * pu.t, t0 = Math.max(0, pu.t - 0.25);
                    var g = ctx.createLinearGradient(a.x + dx * t0, a.y + dy * t0, x, y);
                    g.addColorStop(0, rgba(c.acc, 0)); g.addColorStop(1, rgba(c.acc, A * 0.9));
                    ctx.strokeStyle = g; ctx.lineWidth = 1.6;
                    ctx.beginPath(); ctx.moveTo(a.x + dx * t0, a.y + dy * t0); ctx.lineTo(x, y); ctx.stroke();
                    ctx.fillStyle = rgba(c.acc, A); ctx.beginPath(); ctx.arc(x, y, 2.4, 0, 7); ctx.fill();
                }
            }
        };
    };

    /* flow: particles follow a slowly changing noise field and leave fading trails */
    STYLES.flow = function (k, col) {
        var W, H, parts = [], t = 0, scale = 0.0022;
        function seed(p) { p.x = rand(0, W); p.y = rand(0, H); p.age = 0; p.life = rand(120, 320); p.hot = Math.random() < 0.06; }
        return {
            resize: function (w, h) {
                W = w; H = h; parts = [];
                var n = Math.max(60, Math.min(420, Math.round(W * H / (3200 / k))));
                for (var i = 0; i < n; i++) { var p = {}; seed(p); p.age = rand(0, p.life); parts.push(p); }
            },
            draw: function (ctx, dt, still) {
                var c = col(), A = 0.62 * k, steps = still ? 60 : 1;
                if (still) ctx.clearRect(0, 0, W, H);
                for (var s = 0; s < steps; s++) {
                    /* fade what is already drawn, so streaks leave a short trail */
                    ctx.globalCompositeOperation = 'destination-out';
                    ctx.fillStyle = 'rgba(0,0,0,' + (still ? 0.02 : 0.045) + ')';
                    ctx.fillRect(0, 0, W, H);
                    ctx.globalCompositeOperation = 'source-over';
                    t += (still ? 16.7 : dt) * 0.00004;
                    ctx.lineWidth = 1.1;
                    for (var i = 0; i < parts.length; i++) {
                        var p = parts[i];
                        var ang = noise3(p.x * scale, p.y * scale, t) * Math.PI * 2.2;
                        var nx = p.x + Math.cos(ang) * 0.9, ny = p.y + Math.sin(ang) * 0.9;
                        var life = Math.sin(Math.PI * p.age / p.life);
                        ctx.strokeStyle = rgba(p.hot ? c.acc : c.ink, A * (p.hot ? 0.8 : 0.42) * life);
                        ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(nx, ny); ctx.stroke();
                        p.x = nx; p.y = ny; p.age++;
                        if (p.age > p.life || p.x < -5 || p.x > W + 5 || p.y < -5 || p.y > H + 5) seed(p);
                    }
                }
            }
        };
    };

    /* contour: isolines of a slowly morphing noise landscape (marching squares) */
    STYLES.contour = function (k, col) {
        var W, H, cell = 14, cols, rows, field, t = rand(0, 100), levels = [-0.45, -0.3, -0.15, 0, 0.15, 0.3, 0.45];
        return {
            resize: function (w, h) { W = w; H = h; cols = Math.ceil(W / cell) + 1; rows = Math.ceil(H / cell) + 1; field = new Float32Array(cols * rows); },
            draw: function (ctx, dt) {
                var c = col(), A = 0.5 * k;
                t += dt * 0.00005;
                for (var y = 0; y < rows; y++) for (var x = 0; x < cols; x++) {
                    var X = x * cell * 0.0035, Y = y * cell * 0.0035;
                    field[y * cols + x] = noise3(X, Y, t) * 0.8 + noise3(X * 2.1, Y * 2.1, t * 1.3) * 0.25;
                }
                ctx.clearRect(0, 0, W, H);
                levels.forEach(function (lv, li) {
                    var hot = li === levels.length - 1;  /* the highest line in orange */
                    ctx.strokeStyle = rgba(hot ? c.acc : c.ink, A * (hot ? 0.7 : (li % 2 ? 0.3 : 0.45)));
                    ctx.lineWidth = hot ? 1.4 : 1;
                    ctx.beginPath();
                    for (var y = 0; y < rows - 1; y++) for (var x = 0; x < cols - 1; x++) {
                        var a = field[y * cols + x], b = field[y * cols + x + 1], cc = field[(y + 1) * cols + x + 1], d = field[(y + 1) * cols + x];
                        var idx = (a > lv ? 8 : 0) | (b > lv ? 4 : 0) | (cc > lv ? 2 : 0) | (d > lv ? 1 : 0);
                        if (idx === 0 || idx === 15) continue;
                        var px = x * cell, py = y * cell;
                        var top = [px + cell * (lv - a) / (b - a), py], right = [px + cell, py + cell * (lv - b) / (cc - b)];
                        var bottom = [px + cell * (lv - d) / (cc - d), py + cell], left = [px, py + cell * (lv - a) / (d - a)];
                        var segs = {
                            1: [left, bottom], 2: [bottom, right], 3: [left, right], 4: [top, right], 5: [left, top, bottom, right],
                            6: [top, bottom], 7: [left, top], 8: [left, top], 9: [top, bottom], 10: [left, bottom, top, right],
                            11: [top, right], 12: [left, right], 13: [bottom, right], 14: [left, bottom]
                        }[idx];
                        for (var s = 0; s < segs.length; s += 2) { ctx.moveTo(segs[s][0], segs[s][1]); ctx.lineTo(segs[s + 1][0], segs[s + 1][1]); }
                    }
                    ctx.stroke();
                });
            }
        };
    };

    /* grid: a dot lattice brightened by soft travelling waves, with rare orange sparks */
    STYLES.grid = function (k, col) {
        var W, H, gap = 22, t = 0, sparks = [], since = 0;
        return {
            resize: function (w, h) { W = w; H = h; sparks = []; },
            draw: function (ctx, dt) {
                var c = col(), A = 0.6 * k;
                t += dt * 0.00035;
                ctx.clearRect(0, 0, W, H);
                for (var y = gap / 2; y < H; y += gap) for (var x = gap / 2; x < W; x += gap) {
                    var w1 = Math.sin(x * 0.012 + t * 1.6 + Math.sin(y * 0.01 + t) * 1.5);
                    var w2 = noise3(x * 0.004, y * 0.004, t * 0.6);
                    var v = Math.max(0, (w1 * 0.5 + 0.5) * 0.6 + w2 * 0.6);
                    ctx.fillStyle = rgba(c.ink, A * (0.12 + 0.55 * v));
                    ctx.beginPath(); ctx.arc(x, y, 0.8 + 1.5 * v, 0, 7); ctx.fill();
                }
                since += dt;
                if (dt && since > 600 && sparks.length < 5) {
                    since = 0;
                    sparks.push({ x: gap / 2 + gap * Math.floor(rand(0, W / gap)), y: gap / 2 + gap * Math.floor(rand(0, H / gap)), life: 0 });
                }
                for (var i = sparks.length - 1; i >= 0; i--) {
                    var s = sparks[i];
                    s.life += dt / 2200;
                    if (s.life >= 1) { sparks.splice(i, 1); continue; }
                    var e = Math.sin(Math.PI * s.life);
                    ctx.fillStyle = rgba(c.acc, A * 0.25 * e); ctx.beginPath(); ctx.arc(s.x, s.y, 3 + 7 * e, 0, 7); ctx.fill();
                    ctx.fillStyle = rgba(c.acc, A * 0.9 * e); ctx.beginPath(); ctx.arc(s.x, s.y, 2.2, 0, 7); ctx.fill();
                }
            }
        };
    };

    /* ── Host: one canvas, its lifecycle and pausing ──────── */
    function chosenStyle(host) {
        var q = (/[?&]bg=([a-z]+)/.exec(location.search) || [])[1];
        var s = q || host.getAttribute('data-live-style') || (window.SITE && SITE.background) || 'network';
        return STYLES[s] ? s : 'network';
    }

    function Live(host) {
        var kind = host.getAttribute('data-live-bg');
        var canvas = document.createElement('canvas');
        canvas.className = 'live-bg';
        canvas.setAttribute('aria-hidden', 'true');
        host.insertBefore(canvas, host.firstChild);
        var ctx = canvas.getContext('2d');
        if (!ctx) return;

        var colors = readColors();
        var style = STYLES[chosenStyle(host)](STRENGTH[kind] || 1, function () { return colors; });
        var W = 0, H = 0, running = false, visible = true, raf = 0, last = 0;

        function still() { if (W) style.draw(ctx, 16.7, true); }

        function resize() {
            var r = canvas.getBoundingClientRect();
            if (!r.width || !r.height) return;
            var dpr = Math.min(window.devicePixelRatio || 1, 2);
            W = r.width; H = r.height;
            canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
            ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
            style.resize(W, H);
            still();
        }

        function frame(t) {
            if (!running) return;
            var dt = last ? Math.min(t - last, 50) : 16.7;
            last = t;
            style.draw(ctx, dt, false);
            raf = requestAnimationFrame(frame);
        }

        function update() {
            var go = visible && !document.hidden && !reduced.matches;
            if (go && !running) { running = true; last = 0; raf = requestAnimationFrame(frame); }
            else if (!go && running) { running = false; cancelAnimationFrame(raf); }
        }

        if ('IntersectionObserver' in window) {
            new IntersectionObserver(function (es) { visible = es[0].isIntersecting; update(); }).observe(host);
        }
        document.addEventListener('visibilitychange', update);
        if (reduced.addEventListener) reduced.addEventListener('change', function () { update(); if (reduced.matches) still(); });

        /* Re-read colors when the theme toggles */
        new MutationObserver(function () { colors = readColors(); if (!running) still(); })
            .observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });

        var timer = null;
        window.addEventListener('resize', function () { clearTimeout(timer); timer = setTimeout(resize, 150); });
        resize();
        update();
    }

    /* ── The logo explains itself (Home intro, Research philosophy) ──
       A block marked data-loop holds a logo mark (.cpr-mark) and items
       marked data-loop-item (C, P, R in order). When it first scrolls
       into view the mark draws in (nodes pop, arcs draw) and the items
       rise in; then a dot travels the loop C -> P -> R -> C, each node it
       reaches beats, and the matching item lights up. Paused off screen
       and in background tabs; nothing moves with reduced motion. */
    function loopMotion(host) {
        host.setAttribute('data-loop-on', '1');
        var mark = host.querySelector('.cpr-mark');
        if (!mark || reduced.matches) return;
        var arcs = mark.querySelectorAll('path.mk-line');                 /* C->P, P->R, R->C */
        var heads = mark.querySelectorAll('path:not(.mk-line)');
        var nodes = mark.querySelectorAll('circle');                      /* C, P, R */
        var items = host.querySelectorAll('[data-loop-item]');
        if (arcs.length !== 3 || nodes.length < 3) return;

        for (var i = 0; i < 3; i++) {
            arcs[i].setAttribute('pathLength', '1');
            arcs[i].style.setProperty('--d', (0.45 + i * 0.25) + 's');
            if (heads[i]) heads[i].style.setProperty('--d', (0.8 + i * 0.25) + 's');
            nodes[i].style.setProperty('--d', (0.1 + i * 0.12) + 's');
        }
        for (var j = 0; j < items.length; j++) items[j].style.setProperty('--d', (1.1 + j * 0.15) + 's');

        var dot = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
        dot.setAttribute('r', '2.6');
        dot.setAttribute('class', 'loop-dot');
        dot.style.opacity = '0';
        mark.appendChild(dot);

        /* Options on the host: data-loop-step="6500" (ms per item; the dot then rests
           on a node and travels only the last 1.4 s), data-loop-pause (hold while the
           pointer or focus is inside), data-loop-progress (a ring fills round the
           active node while it rests). */
        var SEG = +host.getAttribute('data-loop-step') || 1900;
        var TRAVEL = SEG > 2500 ? 1400 / SEG : 1, REST = 1 - TRAVEL;
        var seg = 0, t = 0, raf = 0, last = 0, ready = false, visible = false, entered = false, held = false;
        if (host.hasAttribute('data-loop-pause')) {
            var hold = function (v) { return function () { held = v; }; };
            host.addEventListener('pointerenter', hold(true));
            host.addEventListener('pointerleave', hold(false));
            host.addEventListener('focusin', hold(true));
            host.addEventListener('focusout', function (e) { if (!host.contains(e.relatedTarget)) held = false; });
        }
        var rings = [];
        if (host.hasAttribute('data-loop-progress')) {
            for (var q = 0; q < 3; q++) {
                var n0 = nodes[q], cxr = +n0.getAttribute('cx'), cyr = +n0.getAttribute('cy'), rr = +n0.getAttribute('r') + 9;
                var ring = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
                ring.setAttribute('cx', cxr); ring.setAttribute('cy', cyr); ring.setAttribute('r', rr);
                ring.setAttribute('pathLength', '1');
                ring.setAttribute('transform', 'rotate(-90 ' + cxr + ' ' + cyr + ')');
                ring.setAttribute('class', 'loop-ring' + (q === 2 ? ' is-accent' : ''));
                ring.style.strokeDashoffset = '1';
                mark.insertBefore(ring, mark.firstChild);
                rings.push(ring);
            }
        }
        function showRing(k, v) { rings.forEach(function (r, i) { r.style.strokeDashoffset = i === k ? String(1 - v) : '1'; }); }
        function arrive(k) {
            nodes[k].classList.remove('is-beat'); void nodes[k].getBBox(); nodes[k].classList.add('is-beat');
            for (var m = 0; m < items.length; m++) items[m].classList.toggle('is-active', m === k);
        }
        var pinnedAt = null;
        function frame(now) {
            var dt = last ? Math.min(now - last, 50) : 16;
            last = now;
            /* data-pinned (set by a click on the Research cycle): hold still on that item;
               when it is cleared, carry on from there */
            var pin = host.getAttribute('data-pinned');
            if (pin !== null) { pinnedAt = +pin; dot.style.opacity = '0'; showRing(-1, 0); raf = requestAnimationFrame(frame); return; }
            if (pinnedAt !== null) { seg = pinnedAt; t = 0; pinnedAt = null; arrive(seg); }
            if (!held) t += dt / SEG;
            if (t >= 1) { t = 0; seg = (seg + 1) % 3; arrive(seg); }
            /* rest on the node (ring fills), then travel to the next one */
            showRing(seg, REST ? Math.min(1, t / REST) : 0);
            var u = t <= REST ? 0 : (t - REST) / TRAVEL;
            var e = u < 0.5 ? 2 * u * u : 1 - Math.pow(-2 * u + 2, 2) / 2;
            var path = arcs[seg], pt = path.getPointAtLength(path.getTotalLength() * e);
            dot.setAttribute('cx', pt.x); dot.setAttribute('cy', pt.y);
            dot.classList.toggle('is-accent', seg === 2);
            dot.style.opacity = t <= REST ? '0' : (Math.min(1, Math.sin(Math.PI * u) * 2)).toFixed(2);
            raf = requestAnimationFrame(frame);
        }
        function update() {
            var go = ready && visible && !document.hidden && !reduced.matches;
            if (go && !raf) { last = 0; raf = requestAnimationFrame(frame); }
            else if (!go && raf) { cancelAnimationFrame(raf); raf = 0; }
        }
        function enter() {
            if (entered) return;
            entered = true;
            host.classList.add('loop-anim');
            /* start the loop once the entrance has played; C lights first */
            setTimeout(function () { ready = true; arrive(0); update(); }, 1900);
        }
        if ('IntersectionObserver' in window) {
            new IntersectionObserver(function (es) {
                visible = es[0].isIntersecting;
                if (visible) enter();
                update();
            }, { threshold: 0.2 }).observe(host);
        } else { visible = true; enter(); }
        document.addEventListener('visibilitychange', update);
        if (reduced.addEventListener) reduced.addEventListener('change', function () {
            update();
            if (reduced.matches) { host.classList.remove('loop-anim'); dot.style.opacity = '0'; for (var m = 0; m < items.length; m++) items[m].classList.remove('is-active'); }
        });
    }

    /* Type a line out once (data-typewriter), with a caret that blinks a few times and goes.
       The full sentence stays in the page for screen readers; the untyped rest
       is reserved invisibly so the line never reflows. */
    function typeMotto(el) {
        if (!el || el.getAttribute('data-typed')) return;
        var text = el.textContent.trim();
        el.setAttribute('data-typed', '1');
        el.textContent = '';
        var sr = document.createElement('span'); sr.className = 'sr-only'; sr.textContent = text;
        var shown = document.createElement('span'); shown.setAttribute('aria-hidden', 'true');
        var caret = document.createElement('span'); caret.className = 'type-caret'; caret.setAttribute('aria-hidden', 'true');
        var rest = document.createElement('span'); rest.className = 'type-rest'; rest.setAttribute('aria-hidden', 'true'); rest.textContent = text;
        el.appendChild(sr); el.appendChild(shown); el.appendChild(caret); el.appendChild(rest);
        el.classList.add('is-typing');
        var i = 0;
        (function tick() {
            if (i >= text.length) {
                el.classList.add('is-typed');
                setTimeout(function () { caret.classList.add('is-done'); }, 2400);
                return;
            }
            i++;
            shown.textContent = text.slice(0, i);
            rest.textContent = text.slice(i);
            var ch = text.charAt(i - 1);
            setTimeout(tick, (ch === ',' ? 260 : ch === ' ' ? 70 : 38) + Math.random() * 30);
        })();
    }

    /* Start loop blocks and typed lines inside root. Pages that render content
       later (Research) call CPRMotion.attach(el) once it is in the page. */
    function attach(root) {
        if (reduced.matches) return;
        (root || document).querySelectorAll('[data-loop]:not([data-loop-on])').forEach(loopMotion);
        (root || document).querySelectorAll('[data-typewriter]:not([data-typed])').forEach(typeMotto);
    }
    window.CPRMotion = { attach: attach };

    function start() {
        document.querySelectorAll('main .page-header').forEach(function (h) {
            if (!h.hasAttribute('data-live-bg')) h.setAttribute('data-live-bg', 'header');
        });
        document.querySelectorAll('[data-live-bg]').forEach(function (el) { Live(el); });
        attach(document);
    }
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start);
    else start();
})();
