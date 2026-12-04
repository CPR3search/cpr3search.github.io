/* ==========================================================
   Viz — the Publications overview: output per year + co-authors
   ----------------------------------------------------------
   Two views in one panel, both drawn as plain SVG (no library):

     Per year       stacked columns by type (journal, conference,
                    patent, award). Hover or focus a column for its
                    numbers; click it to filter the list to that year.
     Topics         polar timeline from the "topics:" field: topics are
                    spokes, years are rings (oldest inside), dots sized by
                    papers; curves link topics that share a paper. Click
                    a dot for that topic and year, or a topic name.
     Collaborators  lab members (navy) and the co-authors they have
                    written two or more papers with (gray). Line width
                    is the number of joint papers. Click a member to
                    filter the list to their work.

   Both follow the filter bar: the author filter changes the data,
   and the year and type filters are highlighted. Colors come from
   the --series-* tokens in css/variables.css (validated for color
   vision deficiency in light and dark mode).
   ========================================================== */

var Viz = (function () {
    'use strict';

    var NS = 'http://www.w3.org/2000/svg';
    var SERIES = [
        { type: 'journal', label: 'Journal' },
        { type: 'conference', label: 'Conference' },
        { type: 'patent', label: 'Patent' },
        { type: 'award', label: 'Award' }
    ];
    var GAP = 2;          /* surface gap between stacked segments */
    var BAR_MAX = 24;     /* column thickness cap */
    var RADIUS = 4;       /* rounded data end */

    function svgEl(name, attrs, parent) {
        var n = document.createElementNS(NS, name);
        for (var k in attrs) n.setAttribute(k, attrs[k]);
        if (parent) parent.appendChild(n);
        return n;
    }

    function hasMember(rec, key) { return key === 'all' || (rec.members || []).indexOf(key) !== -1; }

    /* Column with a rounded top and a square base (x, top y, width, height) */
    function columnPath(x, y, w, h, round) {
        var r = round ? Math.min(RADIUS, w / 2, h) : 0;
        return 'M' + x + ',' + (y + h) + 'V' + (y + r) +
            (r ? 'Q' + x + ',' + y + ' ' + (x + r) + ',' + y : '') +
            'H' + (x + w - r) +
            (r ? 'Q' + (x + w) + ',' + y + ' ' + (x + w) + ',' + (y + r) : '') +
            'V' + (y + h) + 'Z';
    }

    function niceStep(max) { return max <= 5 ? 1 : max <= 10 ? 2 : max <= 25 ? 5 : 10; }

    /* ── Tooltip (one per panel, text set with textContent) ─ */
    function makeTip(panel) {
        var tip = document.createElement('div');
        tip.className = 'viz-tip';
        tip.setAttribute('role', 'presentation');
        tip.hidden = true;
        panel.appendChild(tip);
        return {
            show: function (rows, title, anchor) {
                tip.textContent = '';
                var h = document.createElement('div');
                h.className = 'viz-tip__title';
                h.textContent = title;
                tip.appendChild(h);
                rows.forEach(function (r) {
                    var row = document.createElement('div');
                    row.className = 'viz-tip__row';
                    if (r.type) {
                        var key = document.createElement('span');
                        key.className = 'viz-key viz-key--line viz-fill--' + r.type;
                        row.appendChild(key);
                    }
                    var v = document.createElement('strong');
                    v.textContent = r.value;
                    row.appendChild(v);
                    var l = document.createElement('span');
                    l.textContent = ' ' + r.label;
                    row.appendChild(l);
                    tip.appendChild(row);
                });
                tip.hidden = false;
                var pr = panel.getBoundingClientRect(), ar = anchor.getBoundingClientRect();
                var x = ar.left - pr.left + ar.width / 2, y = ar.top - pr.top;
                var w = tip.offsetWidth;
                x = Math.max(8, Math.min(pr.width - w - 8, x - w / 2));
                tip.style.left = x + 'px';
                tip.style.top = Math.max(4, y - tip.offsetHeight - 8) + 'px';
            },
            hide: function () { tip.hidden = true; }
        };
    }

    /* ── Per year: stacked columns ───────────────────────── */
    function yearChart(box, data, years, filters, tip) {
        var state = filters.state;
        var rows = years.map(function (y) {
            var row = { year: y, total: 0 };
            SERIES.forEach(function (s) { row[s.type] = 0; });
            data.forEach(function (d) {
                if (d.year === y && hasMember(d, state.author) && row[d.type] !== undefined) { row[d.type]++; row.total++; }
            });
            return row;
        });
        var present = SERIES.filter(function (s) { return rows.some(function (r) { return r[s.type]; }); });
        var max = Math.max(1, Math.max.apply(null, rows.map(function (r) { return r.total; })));
        var step = niceStep(max);
        var top = Math.ceil(max / step) * step;

        var W = Math.max(280, box.clientWidth), H = 190;
        var m = { l: 28, r: 4, t: 18, b: 24 };
        var iw = W - m.l - m.r, ih = H - m.t - m.b;
        var band = iw / rows.length;
        var bw = Math.min(BAR_MAX, Math.max(6, band * 0.62));
        var yScale = function (v) { return m.t + ih - (v / top) * ih; };

        box.textContent = '';
        var legend = document.createElement('ul');
        legend.className = 'viz-legend';
        present.forEach(function (s) {
            var n = rows.reduce(function (a, r) { return a + r[s.type]; }, 0);
            var li = document.createElement('li');
            li.className = state.type !== 'all' && state.type !== s.type ? 'is-dim' : '';
            var key = document.createElement('span');
            key.className = 'viz-key viz-fill--' + s.type;
            li.appendChild(key);
            li.appendChild(document.createTextNode(s.label + ' '));
            var c = document.createElement('span');
            c.className = 'viz-legend__n';
            c.textContent = n;
            li.appendChild(c);
            legend.appendChild(li);
        });
        box.appendChild(legend);

        var svg = svgEl('svg', { viewBox: '0 0 ' + W + ' ' + H, width: W, height: H, class: 'viz-svg', role: 'group', 'aria-label': 'Publications and awards per year' }, box);

        /* Grid + y ticks */
        for (var v = 0; v <= top; v += step) {
            var gy = Math.round(yScale(v)) + 0.5;
            svgEl('line', { x1: m.l, x2: W - m.r, y1: gy, y2: gy, class: v === 0 ? 'viz-axis' : 'viz-grid' }, svg);
            svgEl('text', { x: m.l - 8, y: gy + 4, class: 'viz-tick', 'text-anchor': 'end' }, svg).textContent = v;
        }

        var peak = rows.reduce(function (a, r) { return r.total > a.total ? r : a; }, rows[0]);
        var labelEvery = band < 30 ? 2 : 1;

        rows.forEach(function (r, i) {
            var cx = m.l + band * i + band / 2;
            var x = Math.round(cx - bw / 2);
            var g = svgEl('g', { class: 'viz-col' + (state.year !== 'all' && state.year !== r.year ? ' is-dim' : '') + (state.year === r.year ? ' is-selected' : '') }, svg);

            /* Stack bottom-up; every segment but the top one gives up GAP px */
            var stack = present.filter(function (s) { return r[s.type]; });
            var base = 0;
            stack.forEach(function (s, k) {
                var y0 = yScale(base), y1 = yScale(base + r[s.type]);
                var isTop = k === stack.length - 1;
                var h = Math.max(1, (y0 - y1) - (k > 0 ? GAP : 0));
                svgEl('path', {
                    d: columnPath(x, y1, bw, h, isTop),
                    class: 'viz-fill--' + s.type + (state.type !== 'all' && state.type !== s.type ? ' is-dim' : '')
                }, g);
                base += r[s.type];
            });

            /* One number: the peak column's total, on its cap */
            if (r === peak && r.total) {
                svgEl('text', { x: cx, y: yScale(r.total) - 6, class: 'viz-value', 'text-anchor': 'middle' }, g).textContent = r.total;
            }
            if (i % labelEvery === 0 || i === rows.length - 1) {
                svgEl('text', { x: cx, y: H - 6, class: 'viz-tick' + (state.year === r.year ? ' is-selected' : ''), 'text-anchor': 'middle' }, g)
                    .textContent = labelEvery > 1 ? "'" + r.year.slice(2) : r.year;
            }

            /* Hit target: the whole band, taller than the marks */
            var parts = present.map(function (s) { return r[s.type] + ' ' + s.label.toLowerCase(); }).join(', ');
            var hit = svgEl('rect', {
                x: m.l + band * i, y: m.t, width: band, height: ih, class: 'viz-hit',
                tabindex: 0, role: 'button',
                'aria-label': r.year + ': ' + parts + '. ' + (state.year === r.year ? 'Show all years.' : 'Show only ' + r.year + '.')
            }, g);
            var show = function () {
                g.classList.add('is-hover');
                tip.show(present.map(function (s) { return { type: s.type, value: r[s.type], label: s.label }; }),
                    r.year + (r.total ? ' · ' + r.total + ' total' : ''), hit);
            };
            var hide = function () { g.classList.remove('is-hover'); tip.hide(); };
            var pick = function () { tip.hide(); filters.set('year', state.year === r.year ? 'all' : r.year); };
            hit.addEventListener('pointerenter', show);
            hit.addEventListener('pointerleave', hide);
            hit.addEventListener('focus', show);
            hit.addEventListener('blur', hide);
            hit.addEventListener('click', pick);
            hit.addEventListener('keydown', function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); pick(); } });
        });

        /* Table view: the same numbers, always reachable without hovering */
        var table = document.createElement('table');
        table.className = 'viz-table';
        table.hidden = !box.parentNode.classList.contains('show-table');
        var cap = document.createElement('caption');
        cap.textContent = 'Publications and awards per year' + (state.author !== 'all' ? ' (filtered by author)' : '');
        table.appendChild(cap);
        var thead = table.createTHead().insertRow();
        ['Year'].concat(present.map(function (s) { return s.label; })).concat(['Total']).forEach(function (t) {
            var th = document.createElement('th'); th.scope = 'col'; th.textContent = t; thead.appendChild(th);
        });
        var tb = table.createTBody();
        rows.slice().reverse().forEach(function (r) {
            var tr = tb.insertRow();
            var th = document.createElement('th'); th.scope = 'row'; th.textContent = r.year; tr.appendChild(th);
            present.forEach(function (s) { tr.insertCell().textContent = r[s.type]; });
            tr.insertCell().textContent = r.total;
        });
        box.appendChild(table);
    }

    /* ── Collaborators: radial co-author network ─────────── */
    function normName(s) {
        return String(s || '').replace(/\*\*/g, '').replace(/[-\s]+/g, ' ').trim();
    }

    function buildNetwork(pubs, members) {
        var nodes = {}, links = {};
        members.forEach(function (mb) {
            nodes[mb.key] = { id: mb.key, label: mb.label, member: true, n: 0, lead: !!mb.lead };
        });
        var ext = {};
        var papers = pubs.map(function (p) {
            var ids = [];
            String(p.authors || '').split(/,|&/).forEach(function (raw) {
                var name = normName(raw);
                if (!name || /^(\.\.\.|…|et al\.?)$/i.test(name)) return;
                var who = null;
                members.forEach(function (mb) {
                    if (!who && mb.own.some(function (re) { re.lastIndex = 0; return re.test(name); })) who = mb.key;
                });
                if (!who) {
                    who = 'x:' + name.toLowerCase();
                    ext[who] = ext[who] || { id: who, label: name, member: false, n: 0 };
                }
                if (ids.indexOf(who) === -1) ids.push(who);
            });
            return ids;
        });
        /* Keep outside co-authors with 2+ lab papers */
        papers.forEach(function (ids) {
            var withLab = ids.some(function (id) { return nodes[id]; });
            ids.forEach(function (id) { if (ext[id] && withLab) ext[id].n++; });
        });
        for (var k in ext) if (ext[k].n >= 2) nodes[k] = ext[k];
        papers.forEach(function (ids) {
            ids = ids.filter(function (id) { return nodes[id]; });
            ids.forEach(function (id) { if (nodes[id].member) nodes[id].n++; });
            for (var i = 0; i < ids.length; i++) {
                for (var j = i + 1; j < ids.length; j++) {
                    if (!nodes[ids[i]].member && !nodes[ids[j]].member) continue; /* lab-centred: skip outside-outside pairs */
                    var a = ids[i] < ids[j] ? ids[i] : ids[j], b = ids[i] < ids[j] ? ids[j] : ids[i];
                    var key = a + '|' + b;
                    links[key] = links[key] || { a: a, b: b, w: 0 };
                    links[key].w++;
                }
            }
        });
        var list = Object.keys(nodes).map(function (k) { return nodes[k]; }).filter(function (n) { return n.n; });
        return { nodes: list, links: Object.keys(links).map(function (k) { return links[k]; }) };
    }

    function network(box, net, filters, tip) {
        var state = filters.state;
        var W = Math.max(300, box.clientWidth);
        var narrow = W < 560;
        var H = narrow ? Math.round(W * 1.1) : 540;
        var cx = W / 2, cy = H / 2;
        /* Rings are ellipses so the wide panel is used; outer one leaves room for labels */
        var RX2 = narrow ? W / 2 - 30 : Math.min(W / 2 - 150, H * 0.62);
        var RY2 = H / 2 - (narrow ? 30 : 46);
        var RX1 = RX2 * 0.46, RY1 = RY2 * 0.46;

        var byId = {};
        net.nodes.forEach(function (n) { byId[n.id] = n; });
        var members = net.nodes.filter(function (n) { return n.member; }).sort(function (a, b) { return b.n - a.n; });
        var others = net.nodes.filter(function (n) { return !n.member; });

        /* The lead (most papers) sits at the center; other members on the inner ring */
        var hub = members[0];
        hub.x = cx; hub.y = cy;
        var ring = members.slice(1);
        ring.forEach(function (n, i) {
            n.angle = -Math.PI / 2 + (i / ring.length) * Math.PI * 2;
            n.x = cx + RX1 * Math.cos(n.angle);
            n.y = cy + RY1 * Math.sin(n.angle);
        });

        /* Each collaborator sits near the ring member it shares most papers with */
        function strongest(id) {
            var best = null, bw = 0;
            net.links.forEach(function (l) {
                var other = l.a === id ? l.b : l.b === id ? l.a : null;
                if (other && byId[other] && byId[other].member && byId[other] !== hub && l.w > bw) { best = byId[other]; bw = l.w; }
            });
            return best;
        }
        others.forEach(function (n) {
            var s = strongest(n.id);
            n.sortKey = s ? s.angle : Math.PI * 2;
        });
        others.sort(function (a, b) { return a.sortKey - b.sortKey || b.n - a.n; });
        var offset = ring.length ? ring[0].angle - Math.PI / Math.max(others.length, 1) : -Math.PI / 2;
        others.forEach(function (n, i) {
            n.angle = offset + (i / others.length) * Math.PI * 2;
            n.x = cx + RX2 * Math.cos(n.angle);
            n.y = cy + RY2 * Math.sin(n.angle);
        });

        var maxN = Math.max.apply(null, net.nodes.map(function (n) { return n.n; }));
        var rad = function (n) { return 4 + Math.sqrt(n.n / maxN) * (narrow ? 9 : 13); };

        box.textContent = '';
        var legend = document.createElement('ul');
        legend.className = 'viz-legend';
        [['member', 'Lab member'], ['collab', 'Co-author (2+ papers)']].forEach(function (it) {
            var li = document.createElement('li');
            var key = document.createElement('span');
            key.className = 'viz-key viz-key--dot viz-node--' + it[0];
            li.appendChild(key);
            li.appendChild(document.createTextNode(it[1]));
            legend.appendChild(li);
        });
        var note = document.createElement('li');
        note.className = 'viz-legend__note';
        note.textContent = 'Line width = joint papers';
        legend.appendChild(note);
        box.appendChild(legend);

        var svg = svgEl('svg', { viewBox: '0 0 ' + W + ' ' + H, width: W, height: H, class: 'viz-svg viz-net', role: 'group', 'aria-label': 'Co-author network of lab members' }, box);
        var gLinks = svgEl('g', {}, svg), gNodes = svgEl('g', {}, svg);

        var linkEls = net.links.map(function (l) {
            var a = byId[l.a], b = byId[l.b];
            /* Bend each line slightly toward the center so parallel ones separate */
            var mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2;
            var qx = mx + (cx - mx) * 0.25, qy = my + (cy - my) * 0.25;
            var p = svgEl('path', {
                d: 'M' + a.x + ',' + a.y + 'Q' + qx + ',' + qy + ' ' + b.x + ',' + b.y,
                class: 'viz-link', 'stroke-width': Math.min(1 + (l.w - 1) * 0.7, 6)
            }, gLinks);
            return { el: p, a: l.a, b: l.b, w: l.w };
        });

        function neighbors(id) {
            var out = {};
            out[id] = true;
            linkEls.forEach(function (l) { if (l.a === id) out[l.b] = true; if (l.b === id) out[l.a] = true; });
            return out;
        }

        var nodeEls = {};
        function focusOn(id) {
            var nb = id ? neighbors(id) : null;
            svg.classList.toggle('has-focus', !!id);
            linkEls.forEach(function (l) { l.el.classList.toggle('is-on', !!id && (l.a === id || l.b === id)); });
            for (var k in nodeEls) nodeEls[k].classList.toggle('is-on', !!nb && !!nb[k]);
        }

        /* Draw members last so they sit on top */
        others.concat(members.slice().reverse()).forEach(function (n) {
            var g = svgEl('g', { class: 'viz-node' + (n.member ? ' is-member' : ''), transform: 'translate(' + n.x + ',' + n.y + ')' }, gNodes);
            var r = rad(n);
            svgEl('circle', { r: Math.max(r + 8, 14), class: 'viz-hit' }, g);
            svgEl('circle', { r: r, class: 'viz-dot viz-node--' + (n.member ? 'member' : 'collab') }, g);

            /* Labels: members always; collaborators outside the ring when there is room */
            if (n.member || !narrow) {
                var lx = 0, ly = r + 16, anchor = 'middle';
                if (n !== hub) {
                    var c = Math.cos(n.angle), s = Math.sin(n.angle);
                    lx = c * (r + 6); ly = s * (r + 6) + 4;
                    anchor = narrow && n.member ? 'middle' : c > 0.2 ? 'start' : c < -0.2 ? 'end' : 'middle';
                    /* Centered labels go above or below; on narrow screens side members go above, clear of the hub's label */
                    if (anchor === 'middle') ly = s > 0.2 ? r + 16 : -r - 7;
                }
                svgEl('text', { x: lx, y: ly, 'text-anchor': anchor, class: 'viz-label' + (n.member ? ' is-member' : '') }, g).textContent = n.label;
            }

            g.setAttribute('tabindex', '0');
            g.setAttribute('role', n.member ? 'button' : 'img');
            var partners = linkEls.filter(function (l) { return l.a === n.id || l.b === n.id; }).length;
            g.setAttribute('aria-label', n.label + ': ' + n.n + (n.n === 1 ? ' paper' : ' papers') + ' with the lab, ' + partners + ' co-authors shown' +
                (n.member ? '. ' + (state.author === n.id ? 'Show all authors.' : 'Show only their work.') : ''));
            nodeEls[n.id] = g;

            var show = function () {
                focusOn(n.id);
                var top = linkEls.filter(function (l) { return l.a === n.id || l.b === n.id; })
                    .sort(function (a, b) { return b.w - a.w; }).slice(0, 4)
                    .map(function (l) { var o = byId[l.a === n.id ? l.b : l.a]; return { value: l.w, label: o.label }; });
                tip.show([{ value: n.n, label: n.n === 1 ? 'paper with the lab' : 'papers with the lab' }].concat(top.length ? [{ value: '', label: 'Most joint papers:' }] : []).concat(top),
                    n.label, g.querySelector('.viz-dot'));
            };
            var hide = function () { focusOn(state.author !== 'all' && byId[state.author] ? state.author : null); tip.hide(); };
            g.addEventListener('pointerenter', show);
            g.addEventListener('pointerleave', hide);
            g.addEventListener('focus', show);
            g.addEventListener('blur', hide);
            if (n.member) {
                var pick = function () { tip.hide(); filters.set('author', state.author === n.id ? 'all' : n.id); };
                g.addEventListener('click', pick);
                g.addEventListener('keydown', function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); pick(); } });
            }
        });

        if (state.author !== 'all' && byId[state.author]) focusOn(state.author);
    }

    /* Topic colors: the 8 validated categorical slots, in a fixed order */
    function topicClass(i) { return 'viz-topic--' + (i % 8 + 1); }

    /* ── Topics: polar timeline ──────────────────────────────
       Topics are spokes, years are rings (oldest inside). A dot sits where
       a topic meets a year, sized by its papers. A paper with two topics
       links them with a curve on that year's ring: the topic relations. */
    function topicTimeline(box, data, years, topics, filters, tip) {
        var state = filters.state;
        var papers = data.filter(function (d) { return d.type !== 'award' && hasMember(d, state.author); });
        var cell = {}, pairs = {};
        papers.forEach(function (d) {
            var ks = d.topicKeys || [];
            ks.forEach(function (k) {
                var id = k + '|' + d.year;
                (cell[id] = cell[id] || []).push(d);
            });
            for (var i = 0; i < ks.length; i++) {
                for (var j = i + 1; j < ks.length; j++) {
                    var a = ks[i] < ks[j] ? ks[i] : ks[j], b = ks[i] < ks[j] ? ks[j] : ks[i];
                    var pid = a + '|' + b + '|' + d.year;
                    (pairs[pid] = pairs[pid] || { a: a, b: b, year: d.year, list: [] }).list.push(d);
                }
            }
        });
        var count = function (k, y) { return (cell[k + '|' + y] || []).length; };
        var max = 1;
        for (var id in cell) max = Math.max(max, cell[id].length);

        var W = Math.max(300, box.clientWidth);
        var narrow = W < 560;
        var H = narrow ? Math.round(W * 0.95) : 560;
        var cx = W / 2, cy = H / 2 + (narrow ? 4 : 6);
        var R = Math.min(narrow ? W / 2 - 86 : W / 2 - 170, H / 2 - (narrow ? 44 : 40));
        var r0 = R * 0.24;
        var ringStep = (R - r0) / Math.max(1, years.length - 1);
        var ringR = function (j) { return r0 + ringStep * j; };
        var step = Math.PI * 2 / topics.length;
        /* Spokes start half a step off vertical, so the top stays free for the year labels */
        var angleOf = function (i) { return -Math.PI / 2 + step / 2 + step * i; };
        var rMax = Math.max(4, Math.min(ringStep * 0.62, 12));
        var rad = function (n) { return n ? Math.max(3.5, Math.sqrt(n / max) * rMax) : 0; };
        var pos = function (i, j) { var a = angleOf(i); return { x: cx + ringR(j) * Math.cos(a), y: cy + ringR(j) * Math.sin(a) }; };
        var tIndex = {};
        topics.forEach(function (t, i) { tIndex[t.key] = i; });

        box.textContent = '';
        var legend = document.createElement('ul');
        legend.className = 'viz-legend';
        [['viz-key--dot viz-key--multi', 'Papers in a topic that year'], ['viz-key--line viz-key--link', 'Papers sharing two topics']].forEach(function (it) {
            var li = document.createElement('li');
            var key = document.createElement('span');
            key.className = 'viz-key ' + it[0];
            li.appendChild(key);
            li.appendChild(document.createTextNode(it[1]));
            legend.appendChild(li);
        });
        var note = document.createElement('li');
        note.className = 'viz-legend__note';
        note.textContent = 'Rings: ' + years[0] + ' (center) to ' + years[years.length - 1] + ' (edge)' + (state.author !== 'all' ? ' · filtered by author' : '');
        legend.appendChild(note);
        box.appendChild(legend);

        var svg = svgEl('svg', { viewBox: '0 0 ' + W + ' ' + H, width: W, height: H, class: 'viz-svg viz-polar', role: 'group', 'aria-label': 'Papers per topic and year, with topic overlaps' }, box);
        var gGrid = svgEl('g', {}, svg), gLinks = svgEl('g', {}, svg), gDots = svgEl('g', {}, svg), gText = svgEl('g', {}, svg);

        /* Year rings + labels up the free gap at the top */
        var every = ringStep < 15 ? 2 : 1;
        years.forEach(function (y, j) {
            svgEl('circle', { cx: cx, cy: cy, r: ringR(j), class: 'viz-ring' + (state.year === y ? ' is-selected' : '') }, gGrid);
            if (j % every && j !== years.length - 1) return;
            svgEl('text', { x: cx, y: cy - ringR(j) + 3.5, 'text-anchor': 'middle', class: 'viz-tick viz-ringlabel' + (state.year === y ? ' is-selected' : '') }, gText)
                .textContent = every > 1 || narrow ? "'" + y.slice(2) : y;
        });

        /* Spokes, topic labels (buttons) and row totals */
        topics.forEach(function (t, i) {
            var a = angleOf(i), c = Math.cos(a), s = Math.sin(a);
            var dim = state.topic !== 'all' && state.topic !== t.key;
            svgEl('line', { x1: cx + r0 * c, y1: cy + r0 * s, x2: cx + R * c, y2: cy + R * s, class: 'viz-grid' }, gGrid);
            var total = 0;
            years.forEach(function (y) { total += count(t.key, y); });
            var lr = R + 16;
            var anchor = c > 0.3 ? 'start' : c < -0.3 ? 'end' : 'middle';
            var lab = svgEl('text', {
                x: cx + lr * c, y: cy + lr * s + (s > 0.3 ? 10 : s < -0.3 ? -2 : 4), 'text-anchor': anchor,
                class: 'viz-rowlabel' + (state.topic === t.key ? ' is-selected' : '') + (dim ? ' is-dim' : ''),
                tabindex: 0, role: 'button',
                'aria-label': t.label + ': ' + total + ' papers. ' + (state.topic === t.key ? 'Show all topics.' : 'Show only this topic.')
            }, gText);
            /* Long names wrap onto two lines on narrow screens */
            var words = t.label.split(' ');
            var lines = narrow && t.label.length > 13 && words.length > 1
                ? [words.slice(0, Math.ceil(words.length / 2)).join(' '), words.slice(Math.ceil(words.length / 2)).join(' ')]
                : [t.label];
            lines.forEach(function (ln, k) {
                var span = svgEl('tspan', { x: cx + lr * c, dy: k ? '1.15em' : (s < -0.3 && lines.length > 1 ? '-1.15em' : 0) }, lab);
                span.textContent = ln;
            });
            /* Color key beside the name: identity comes from the mark, the text stays in text color */
            var kx = cx + (R + 5) * c, ky = cy + (R + 5) * s;
            svgEl('circle', { cx: kx, cy: ky, r: 4, class: 'viz-dot viz-dot--key ' + topicClass(i) + (dim ? ' is-dim' : '') }, gText);
            var n = svgEl('tspan', { class: 'viz-rowlabel__n' }, lab);
            n.textContent = ' ' + total;
            var pick = function () { tip.hide(); filters.set('topic', state.topic === t.key ? 'all' : t.key); };
            lab.addEventListener('click', pick);
            lab.addEventListener('keydown', function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); pick(); } });
        });

        /* Topic relations: one curve per topic pair per year, bowed toward the center */
        Object.keys(pairs).forEach(function (pid) {
            var pr = pairs[pid];
            if (tIndex[pr.a] === undefined || tIndex[pr.b] === undefined) return;
            var j = years.indexOf(pr.year);
            var p1 = pos(tIndex[pr.a], j), p2 = pos(tIndex[pr.b], j);
            var mx = (p1.x + p2.x) / 2, my = (p1.y + p2.y) / 2;
            var qx = mx + (cx - mx) * 0.45, qy = my + (cy - my) * 0.45;
            var on = state.topic === 'all' || state.topic === pr.a || state.topic === pr.b;
            var path = svgEl('path', {
                d: 'M' + p1.x + ',' + p1.y + 'Q' + qx + ',' + qy + ' ' + p2.x + ',' + p2.y,
                class: 'viz-link viz-topiclink' + (on ? '' : ' is-dim') + (state.year !== 'all' && state.year !== pr.year ? ' is-dim' : ''),
                'stroke-width': Math.min(1.5 + (pr.list.length - 1), 5)
            }, gLinks);
            path.setAttribute('data-a', pr.a);
            path.setAttribute('data-b', pr.b);
        });

        /* Dots */
        topics.forEach(function (t, i) {
            years.forEach(function (y, j) {
                var n = count(t.key, y);
                if (!n) return;
                var p = pos(i, j);
                var dim = (state.topic !== 'all' && state.topic !== t.key) || (state.year !== 'all' && state.year !== y);
                var cg = svgEl('g', { class: 'viz-cell' + (dim ? ' is-dim' : ''), transform: 'translate(' + p.x + ',' + p.y + ')' }, gDots);
                svgEl('circle', { r: rad(n), class: 'viz-dot ' + topicClass(i) }, cg);
                var hit = svgEl('circle', {
                    r: Math.max(rad(n) + 6, 11), class: 'viz-hit', tabindex: 0, role: 'button',
                    'aria-label': t.label + ', ' + y + ': ' + n + (n === 1 ? ' paper' : ' papers') + '. Filter to this topic and year.'
                }, cg);
                var show = function () {
                    cg.classList.add('is-hover');
                    svg.classList.add('has-focus');
                    gLinks.querySelectorAll('path').forEach(function (l) {
                        var on = l.getAttribute('data-a') === t.key || l.getAttribute('data-b') === t.key;
                        l.classList.toggle('is-on', on);
                        l.style.stroke = on ? 'var(--topic-' + (i % 8 + 1) + ')' : '';
                    });
                    var list = cell[t.key + '|' + y].slice(0, 4).map(function (d) {
                        var others = (d.topicKeys || []).filter(function (k) { return k !== t.key; })
                            .map(function (k) { return topics[tIndex[k]] ? topics[tIndex[k]].label : ''; }).filter(Boolean);
                        var title = d.title.length > 60 ? d.title.slice(0, 58) + '…' : d.title;
                        return { value: '', label: title + (others.length ? ' (+ ' + others.join(', ') + ')' : '') };
                    });
                    if (n > 4) list.push({ value: '', label: '+ ' + (n - 4) + ' more' });
                    tip.show([{ value: n, label: n === 1 ? 'paper' : 'papers' }].concat(list), t.label + ' · ' + y, hit);
                };
                var hide = function () {
                    cg.classList.remove('is-hover');
                    svg.classList.remove('has-focus');
                    gLinks.querySelectorAll('path.is-on').forEach(function (l) { l.classList.remove('is-on'); l.style.stroke = ''; });
                    tip.hide();
                };
                var pick = function () {
                    tip.hide();
                    var same = state.topic === t.key && state.year === y;
                    filters.set('topic', same ? 'all' : t.key);
                    filters.set('year', same ? 'all' : y);
                };
                hit.addEventListener('pointerenter', show);
                hit.addEventListener('pointerleave', hide);
                hit.addEventListener('focus', show);
                hit.addEventListener('blur', hide);
                hit.addEventListener('click', pick);
                hit.addEventListener('keydown', function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); pick(); } });
            });
        });

        /* Table view */
        var table = document.createElement('table');
        table.className = 'viz-table';
        table.hidden = !box.parentNode.classList.contains('show-table');
        var cap = document.createElement('caption');
        cap.textContent = 'Papers per topic and year' + (state.author !== 'all' ? ' (filtered by author)' : '');
        table.appendChild(cap);
        var head = table.createTHead().insertRow();
        ['Topic'].concat(years).concat(['Total']).forEach(function (x) {
            var th = document.createElement('th'); th.scope = 'col'; th.textContent = x; head.appendChild(th);
        });
        var tb = table.createTBody();
        topics.forEach(function (t) {
            var tr = tb.insertRow(), sum = 0;
            var th = document.createElement('th'); th.scope = 'row'; th.textContent = t.label; tr.appendChild(th);
            years.forEach(function (y) { var n = count(t.key, y); sum += n; tr.insertCell().textContent = n || ''; });
            tr.insertCell().textContent = sum;
        });
        var wrap = document.createElement('div');
        wrap.className = 'viz-table-wrap';
        wrap.appendChild(table);
        box.appendChild(wrap);
    }

    /* ── Panel: tabs + table toggle, redrawn on filter change or resize ── */
    function init(root, opts) {
        var filters = opts.filters;
        var data = opts.records.filter(function (r) { return /^\d{4}$/.test(r.year || ''); });
        if (!data.length) { root.hidden = true; return; }
        var ys = data.map(function (d) { return parseInt(d.year, 10); });
        var years = [];
        for (var y = Math.min.apply(null, ys); y <= Math.max.apply(null, ys); y++) years.push(String(y));
        var net = buildNetwork(opts.records.filter(function (r) { return r.type !== 'award' && /^\d{4}$/.test(r.year || ''); }), opts.members);

        var topics = opts.topics || [];
        var VIEWS = [{ key: 'year', label: 'Per year' }];
        if (topics.length) VIEWS.push({ key: 'topics', label: 'Topics' });
        VIEWS.push({ key: 'net', label: 'Collaborators' });

        root.innerHTML =
            '<div class="viz-head">' +
            '<div class="viz-tabs" role="tablist" aria-label="Overview">' +
            VIEWS.map(function (v, i) {
                return '<button type="button" role="tab" id="viz-tab-' + v.key + '" aria-controls="viz-view" aria-selected="' + (i === 0) + '"' + (i ? ' tabindex="-1"' : '') + '>' + v.label + '</button>';
            }).join('') +
            '</div>' +
            '<button type="button" class="viz-toggle" aria-pressed="false">Table</button>' +
            '</div>' +
            '<div class="viz-view" id="viz-view" role="tabpanel" aria-labelledby="viz-tab-year"></div>';
        var view = root.querySelector('.viz-view');
        var tabs = root.querySelectorAll('[role="tab"]');
        var toggle = root.querySelector('.viz-toggle');
        var tip = makeTip(root);
        var current = 'year';

        function draw() {
            tip.hide();
            if (!root.offsetWidth) return;   /* hidden (e.g. another page tab): redraw() when shown */
            toggle.hidden = current === 'net';
            if (current === 'year') yearChart(view, data, years, filters, tip);
            else if (current === 'topics') topicTimeline(view, data, years, topics, filters, tip);
            else network(view, net, filters, tip);
        }
        function select(which, focus) {
            current = which;
            tabs.forEach(function (t) {
                var on = t.id === 'viz-tab-' + which;
                t.setAttribute('aria-selected', String(on));
                t.tabIndex = on ? 0 : -1;
                if (on) { view.setAttribute('aria-labelledby', t.id); if (focus) t.focus(); }
            });
            draw();
        }
        tabs.forEach(function (t, i) {
            t.addEventListener('click', function () { select(VIEWS[i].key); });
            t.addEventListener('keydown', function (e) {
                var step = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
                if (!step) return;
                e.preventDefault();
                select(VIEWS[(i + step + VIEWS.length) % VIEWS.length].key, true);
            });
        });
        toggle.addEventListener('click', function () {
            var on = !root.classList.contains('show-table');
            root.classList.toggle('show-table', on);
            toggle.setAttribute('aria-pressed', String(on));
            var t = view.querySelector('.viz-table');
            if (t) t.hidden = !on;
        });

        filters.onChange(draw);
        var lastW = view.clientWidth, timer = null;
        window.addEventListener('resize', function () {
            clearTimeout(timer);
            timer = setTimeout(function () { if (view.clientWidth !== lastW) { lastW = view.clientWidth; draw(); } }, 120);
        });
        draw();
        return { redraw: function () { lastW = view.clientWidth; draw(); } };
    }

    return { init: init, buildNetwork: buildNetwork };
})();
