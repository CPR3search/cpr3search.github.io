/* ==========================================================
   Live background — a slow "reasoning network" behind the
   Home intro band and the page headers
   ----------------------------------------------------------
   Nodes drift and link to near neighbours. Now and then a pulse
   travels along a link (cause → effect) and the node it reaches
   glows briefly (reflection), echoing the logo: navy links,
   orange pulses, colors from --logo-ink / --logo-accent.

   Kept quiet on purpose: low contrast, faded behind the text,
   paused when off screen or in a background tab, and a single
   still frame when the reader prefers reduced motion.

   Use: any element with data-live-bg ("hero" or "header").
   ========================================================== */

(function () {
    'use strict';

    if (!window.HTMLCanvasElement || !document.querySelector) return;

    var reduced = matchMedia('(prefers-reduced-motion: reduce)');
    var PRESETS = {
        hero:   { density: 1 / 9000, linkDist: 150, alpha: 0.55, pulseEvery: 700 },
        header: { density: 1 / 12000, linkDist: 130, alpha: 0.4, pulseEvery: 1100 }
    };

    function readColors() {
        var cs = getComputedStyle(document.documentElement);
        var get = function (n, d) { return (cs.getPropertyValue(n) || d).trim() || d; };
        return { ink: get('--logo-ink', '#1a4480'), accent: get('--logo-accent', '#dd6a3c') };
    }

    /* "#1a4480" or "rgb(...)" → [r, g, b] */
    function rgb(c) {
        if (c.charAt(0) === '#') {
            var h = c.slice(1);
            if (h.length === 3) h = h.replace(/./g, '$&$&');
            return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)];
        }
        var m = c.match(/\d+(\.\d+)?/g) || [26, 68, 128];
        return [+m[0], +m[1], +m[2]];
    }

    function Live(host) {
        var preset = PRESETS[host.getAttribute('data-live-bg')] || PRESETS.hero;
        var canvas = document.createElement('canvas');
        canvas.className = 'live-bg';
        canvas.setAttribute('aria-hidden', 'true');
        host.insertBefore(canvas, host.firstChild);
        var ctx = canvas.getContext('2d');
        if (!ctx) return;

        var W = 0, H = 0, dpr = 1, nodes = [], pulses = [], colors = readColors(), ink = rgb(colors.ink), acc = rgb(colors.accent);
        var running = false, visible = true, raf = 0, last = 0, sincePulse = 0;

        function rand(a, b) { return a + Math.random() * (b - a); }

        function resize() {
            var r = canvas.getBoundingClientRect();
            if (!r.width || !r.height) return;
            dpr = Math.min(window.devicePixelRatio || 1, 2);
            W = r.width; H = r.height;
            canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
            ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
            var n = Math.max(12, Math.min(90, Math.round(W * H * preset.density)));
            nodes = [];
            for (var i = 0; i < n; i++) {
                nodes.push({ x: rand(0, W), y: rand(0, H), vx: rand(-0.12, 0.12), vy: rand(-0.08, 0.08), r: rand(1.4, 2.6), glow: 0 });
            }
            pulses = [];
            draw(0);
        }

        function links() {
            var out = [], d2max = preset.linkDist * preset.linkDist;
            for (var i = 0; i < nodes.length; i++) {
                for (var j = i + 1; j < nodes.length; j++) {
                    var dx = nodes[i].x - nodes[j].x, dy = nodes[i].y - nodes[j].y, d2 = dx * dx + dy * dy;
                    if (d2 < d2max) out.push({ a: i, b: j, k: 1 - Math.sqrt(d2) / preset.linkDist });
                }
            }
            return out;
        }

        function spawnPulse(ls) {
            if (!ls.length) return;
            var l = ls[Math.floor(Math.random() * ls.length)];
            var flip = Math.random() < 0.5;
            pulses.push({ from: flip ? l.b : l.a, to: flip ? l.a : l.b, t: 0, speed: rand(0.45, 0.8) });
        }

        function draw(dt) {
            ctx.clearRect(0, 0, W, H);
            var A = preset.alpha;
            var step = dt / 16.7;

            for (var i = 0; i < nodes.length; i++) {
                var n = nodes[i];
                n.x += n.vx * step; n.y += n.vy * step;
                if (n.x < -10) n.x = W + 10; else if (n.x > W + 10) n.x = -10;
                if (n.y < -10) n.y = H + 10; else if (n.y > H + 10) n.y = -10;
                if (n.glow > 0) n.glow = Math.max(0, n.glow - dt / 900);
            }

            var ls = links();
            ctx.lineWidth = 1;
            for (var k = 0; k < ls.length; k++) {
                var l = ls[k], p = nodes[l.a], q = nodes[l.b];
                ctx.strokeStyle = 'rgba(' + ink[0] + ',' + ink[1] + ',' + ink[2] + ',' + (A * 0.45 * l.k).toFixed(3) + ')';
                ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(q.x, q.y); ctx.stroke();
            }

            for (var m = 0; m < nodes.length; m++) {
                var nd = nodes[m];
                if (nd.glow > 0) {
                    ctx.fillStyle = 'rgba(' + acc[0] + ',' + acc[1] + ',' + acc[2] + ',' + (A * 0.35 * nd.glow).toFixed(3) + ')';
                    ctx.beginPath(); ctx.arc(nd.x, nd.y, nd.r + 7 * nd.glow, 0, Math.PI * 2); ctx.fill();
                }
                ctx.fillStyle = 'rgba(' + ink[0] + ',' + ink[1] + ',' + ink[2] + ',' + (A * 0.9).toFixed(3) + ')';
                ctx.beginPath(); ctx.arc(nd.x, nd.y, nd.r, 0, Math.PI * 2); ctx.fill();
            }

            /* Pulses: an orange dot with a short tail travelling along a link */
            if (dt) {
                sincePulse += dt;
                if (sincePulse > preset.pulseEvery && pulses.length < 6) { sincePulse = 0; spawnPulse(ls); }
            }
            for (var s = pulses.length - 1; s >= 0; s--) {
                var pu = pulses[s], a = nodes[pu.from], b = nodes[pu.to];
                var dx = b.x - a.x, dy = b.y - a.y, len = Math.sqrt(dx * dx + dy * dy);
                if (!len || len > preset.linkDist * 1.3) { pulses.splice(s, 1); continue; }
                pu.t += (pu.speed * dt / 1000) * (120 / len);
                if (pu.t >= 1) { b.glow = 1; pulses.splice(s, 1); continue; }
                var x = a.x + dx * pu.t, y = a.y + dy * pu.t, tail = Math.max(0, pu.t - 0.25);
                var grad = ctx.createLinearGradient(a.x + dx * tail, a.y + dy * tail, x, y);
                grad.addColorStop(0, 'rgba(' + acc[0] + ',' + acc[1] + ',' + acc[2] + ',0)');
                grad.addColorStop(1, 'rgba(' + acc[0] + ',' + acc[1] + ',' + acc[2] + ',' + (A * 0.9).toFixed(3) + ')');
                ctx.strokeStyle = grad; ctx.lineWidth = 1.6;
                ctx.beginPath(); ctx.moveTo(a.x + dx * tail, a.y + dy * tail); ctx.lineTo(x, y); ctx.stroke();
                ctx.fillStyle = 'rgba(' + acc[0] + ',' + acc[1] + ',' + acc[2] + ',' + A.toFixed(3) + ')';
                ctx.beginPath(); ctx.arc(x, y, 2.4, 0, Math.PI * 2); ctx.fill();
            }
        }

        function frame(t) {
            if (!running) return;
            var dt = last ? Math.min(t - last, 50) : 16.7;
            last = t;
            draw(dt);
            raf = requestAnimationFrame(frame);
        }

        function update() {
            var shouldRun = visible && !document.hidden && !reduced.matches;
            if (shouldRun && !running) { running = true; last = 0; raf = requestAnimationFrame(frame); }
            else if (!shouldRun && running) { running = false; cancelAnimationFrame(raf); }
            if (reduced.matches) draw(0);   /* a still frame */
        }

        if ('IntersectionObserver' in window) {
            new IntersectionObserver(function (es) { visible = es[0].isIntersecting; update(); }).observe(host);
        }
        document.addEventListener('visibilitychange', update);
        if (reduced.addEventListener) reduced.addEventListener('change', update);

        /* Re-read colors when the theme toggles */
        new MutationObserver(function () {
            colors = readColors(); ink = rgb(colors.ink); acc = rgb(colors.accent);
            if (!running) draw(0);
        }).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });

        var timer = null;
        window.addEventListener('resize', function () { clearTimeout(timer); timer = setTimeout(resize, 150); });
        resize();
        update();
    }

    function start() {
        /* Page headers opt in automatically, so every page gets the band */
        document.querySelectorAll('main .page-header').forEach(function (h) {
            if (!h.hasAttribute('data-live-bg')) h.setAttribute('data-live-bg', 'header');
        });
        document.querySelectorAll('[data-live-bg]').forEach(function (el) { Live(el); });
    }
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start);
    else start();
})();
