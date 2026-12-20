/* ==========================================================
   Viz — the Publications overview: output per year + co-authors
   ----------------------------------------------------------
   Two views in one panel, both drawn as plain SVG (no library):

     Per year       stacked columns by type (journal, conference,
                    patent, award). Hover or focus a column for its
                    numbers; click it to filter the list to that year.
     Topics         topic map from the "topics:" field: topics around a
                    circle sized by papers, curves between topics that
                    share papers. The Year filter shows one year. Click a
                    topic to filter the list to it.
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

    /* Split an author list into names. Handles "A, B & C" and the citation style
       "Kim, S. H., Lee, G. S., & Oh, A. R." (initials re-joined to their surname). */
    function splitAuthors(str) {
        var out = [];
        String(str || '').split(/,|&/).forEach(function (raw) {
            var t = raw.replace(/\*\*/g, '').trim();
            if (!t) return;
            if (/^([A-Z]\.?[\s-]*)+$/.test(t) && out.length) out[out.length - 1] += ', ' + t;
            else out.push(t);
        });
        return out.filter(function (n) { return !/^(\.\.\.|…|et al\.?)$/i.test(n); });
    }

    function buildNetwork(pubs, members) {
        var nodes = {}, links = {};
        members.forEach(function (mb) {
            nodes[mb.key] = { id: mb.key, label: mb.label, member: true, n: 0, lead: !!mb.lead };
        });
        var ext = {};
        var papers = pubs.map(function (p) {
            var ids = [];
            splitAuthors(p.authors).forEach(function (raw) {
                var name = normName(raw);
                if (!name) return;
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

        /* Colors: one per member (most papers first, the same order everywhere on the
           page); a co-author takes a tint of the member they share most papers with */
        members.forEach(function (n, i) { n.color = i % 8 + 1; });
        others.forEach(function (n) {
            var best = null, bw = 0;
            net.links.forEach(function (l) {
                var o = l.a === n.id ? l.b : l.b === n.id ? l.a : null;
                if (o && byId[o].member && (l.w > bw || (l.w === bw && best && byId[o].n > best.n))) { best = byId[o]; bw = l.w; }
            });
            n.color = best ? best.color : 0;
        });

        var maxN = Math.max.apply(null, net.nodes.map(function (n) { return n.n; }));
        var rad = function (n) { return 4 + Math.sqrt(n.n / maxN) * (narrow ? 9 : 13); };

        box.textContent = '';
        var legend = document.createElement('ul');
        legend.className = 'viz-legend';
        [['viz-key--multi', 'Lab member (own color)'], ['viz-key--tint', 'Co-author (2+ papers), tinted by closest member']].forEach(function (it) {
            var li = document.createElement('li');
            var key = document.createElement('span');
            key.className = 'viz-key viz-key--dot ' + it[0];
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
            /* A member-to-co-author line takes the member's color; member-to-member stays neutral */
            var owner = a.member && !b.member ? a : b.member && !a.member ? b : null;
            var p = svgEl('path', {
                d: 'M' + a.x + ',' + a.y + 'Q' + qx + ',' + qy + ' ' + b.x + ',' + b.y,
                class: 'viz-link' + (owner ? ' is-colored' : ''), 'stroke-width': Math.min(1 + (l.w - 1) * 0.7, 6)
            }, gLinks);
            if (owner) p.style.stroke = 'var(--topic-' + owner.color + ')';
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
            var dot = svgEl('circle', { r: r, class: 'viz-dot ' + (n.color ? 'viz-topic--' + n.color : 'viz-node--collab') }, g);
            /* Co-authors: a solid tint of their member's color (lines stay behind it) */
            if (!n.member && n.color) dot.style.fill = 'color-mix(in srgb, var(--topic-' + n.color + ') 50%, var(--color-surface))';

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

    /* ── Topics: topic map ───────────────────────────────────
       Topics sit around a circle, sized by their papers; a curve joins two
       topics that share papers, as wide as the number shared. The year and
       author filters change the data, so the shape does not grow with time. */
    function topicTimeline(box, data, years, topics, filters, tip) {
        var state = filters.state;
        var papers = data.filter(function (d) {
            return d.type !== 'award' && hasMember(d, state.author) && (state.year === 'all' || d.year === state.year);
        });
        var tIndex = {};
        topics.forEach(function (t, i) { tIndex[t.key] = i; });
        var count = {}, first = {}, last = {}, pairs = {};
        papers.forEach(function (d) {
            var ks = (d.topicKeys || []).filter(function (k) { return tIndex[k] !== undefined; });
            ks.forEach(function (k) {
                count[k] = (count[k] || 0) + 1;
                if (!first[k] || d.year < first[k]) first[k] = d.year;
                if (!last[k] || d.year > last[k]) last[k] = d.year;
            });
            for (var i = 0; i < ks.length; i++) {
                for (var j = i + 1; j < ks.length; j++) {
                    var a = tIndex[ks[i]] < tIndex[ks[j]] ? ks[i] : ks[j], b = a === ks[i] ? ks[j] : ks[i];
                    var pid = a + '|' + b;
                    (pairs[pid] = pairs[pid] || { a: a, b: b, list: [] }).list.push(d);
                }
            }
        });
        var max = 1;
        for (var k in count) max = Math.max(max, count[k]);
        var pairList = Object.keys(pairs).map(function (p) { return pairs[p]; });
        var maxPair = Math.max.apply(null, [1].concat(pairList.map(function (p) { return p.list.length; })));

        var W = Math.max(300, box.clientWidth);
        var narrow = W < 560;
        var H = narrow ? Math.round(W * 0.95) : 480;
        var cx = W / 2, cy = H / 2;
        var R = Math.min(narrow ? W / 2 - 94 : W / 2 - 170, H / 2 - (narrow ? 46 : 56));
        var step = Math.PI * 2 / topics.length;
        var angleOf = function (i) { return -Math.PI / 2 + step * i; };
        var rMax = narrow ? 16 : 26;
        var rad = function (n) { return n ? Math.max(5, Math.sqrt(n / max) * rMax) : 3; };
        var pos = topics.map(function (t, i) { var a = angleOf(i); return { x: cx + R * Math.cos(a), y: cy + R * Math.sin(a), a: a }; });

        box.textContent = '';
        var legend = document.createElement('ul');
        legend.className = 'viz-legend';
        [['viz-key--dot viz-key--multi', 'Topic, sized by papers'], ['viz-key--line viz-key--link', 'Papers shared by two topics']].forEach(function (it) {
            var li = document.createElement('li');
            var key = document.createElement('span');
            key.className = 'viz-key ' + it[0];
            li.appendChild(key);
            li.appendChild(document.createTextNode(it[1]));
            legend.appendChild(li);
        });
        var note = document.createElement('li');
        note.className = 'viz-legend__note';
        note.textContent = (state.year === 'all' ? 'All years (pick a year in the Year filter to see one)' : state.year + ' only') + (state.author !== 'all' ? ' · filtered by author' : '');
        legend.appendChild(note);
        box.appendChild(legend);

        var svg = svgEl('svg', { viewBox: '0 0 ' + W + ' ' + H, width: W, height: H, class: 'viz-svg viz-polar', role: 'group', 'aria-label': 'Topics and the papers they share' }, box);
        var gLinks = svgEl('g', {}, svg), gNodes = svgEl('g', {}, svg);

        /* Links: bowed toward the center, width by shared papers */
        var linkEls = pairList.map(function (pr) {
            var p1 = pos[tIndex[pr.a]], p2 = pos[tIndex[pr.b]];
            var mx = (p1.x + p2.x) / 2, my = (p1.y + p2.y) / 2;
            var qx = mx + (cx - mx) * 0.5, qy = my + (cy - my) * 0.5;
            var n = pr.list.length;
            var focus = state.topic === 'all' || state.topic === pr.a || state.topic === pr.b;
            var g = svgEl('g', { class: 'viz-pair' + (focus ? '' : ' is-dim') }, gLinks);
            var d = 'M' + p1.x + ',' + p1.y + 'Q' + qx + ',' + qy + ' ' + p2.x + ',' + p2.y;
            var path = svgEl('path', { d: d, class: 'viz-link viz-topiclink', 'stroke-width': 1.5 + (n - 1) / Math.max(1, maxPair - 1) * 6 }, g);
            var hit = svgEl('path', { d: d, class: 'viz-linkhit' }, g);
            var la = topics[tIndex[pr.a]].label, lb = topics[tIndex[pr.b]].label;
            hit.addEventListener('pointerenter', function () {
                path.classList.add('is-hover');
                tip.show([{ value: n, label: n === 1 ? 'paper shares both' : 'papers share both' }].concat(pr.list.slice(0, 4).map(function (p) {
                    return { value: '', label: (p.title.length > 60 ? p.title.slice(0, 58) + '…' : p.title) + ' (' + p.year + ')' };
                })), la + ' + ' + lb, hit);
            });
            hit.addEventListener('pointerleave', function () { path.classList.remove('is-hover'); tip.hide(); });
            return { el: path, a: pr.a, b: pr.b, n: n };
        });

        /* Nodes */
        topics.forEach(function (t, i) {
            var n = count[t.key] || 0;
            var p = pos[i], c = Math.cos(p.a), s = Math.sin(p.a);
            var dim = state.topic !== 'all' && state.topic !== t.key;
            var g = svgEl('g', { class: 'viz-cell viz-topicnode' + (dim ? ' is-dim' : '') + (n ? '' : ' is-empty'), transform: 'translate(' + p.x + ',' + p.y + ')' }, gNodes);
            var r = rad(n);
            svgEl('circle', { r: r, class: 'viz-dot ' + topicClass(i) }, g);

            var lr = r + 8;
            var anchor = c > 0.3 ? 'start' : c < -0.3 ? 'end' : 'middle';
            var lab = svgEl('text', {
                x: lr * c, y: lr * s + (s > 0.3 ? 11 : s < -0.3 ? -3 : 4), 'text-anchor': anchor,
                class: 'viz-rowlabel' + (state.topic === t.key ? ' is-selected' : '')
            }, g);
            var words = t.label.split(' ');
            var lines = narrow && t.label.length > 13 && words.length > 1
                ? [words.slice(0, Math.ceil(words.length / 2)).join(' '), words.slice(Math.ceil(words.length / 2)).join(' ')]
                : [t.label];
            lines.forEach(function (ln, k) {
                svgEl('tspan', { x: lr * c, dy: k ? '1.15em' : (s < -0.3 && lines.length > 1 ? '-1.15em' : 0) }, lab).textContent = ln;
            });
            svgEl('tspan', { class: 'viz-rowlabel__n' }, lab).textContent = ' ' + n;

            g.setAttribute('tabindex', '0');
            g.setAttribute('role', 'button');
            g.setAttribute('aria-label', t.label + ': ' + n + (n === 1 ? ' paper' : ' papers') + '. ' + (state.topic === t.key ? 'Show all topics.' : 'Show only this topic.'));

            var show = function () {
                svg.classList.add('has-focus');
                g.classList.add('is-hover');
                linkEls.forEach(function (l) {
                    var on = l.a === t.key || l.b === t.key;
                    l.el.classList.toggle('is-on', on);
                    l.el.style.stroke = on ? 'var(--topic-' + (i % 8 + 1) + ')' : '';
                });
                var shared = linkEls.filter(function (l) { return l.a === t.key || l.b === t.key; })
                    .sort(function (x, y) { return y.n - x.n; })
                    .map(function (l) { return { value: l.n, label: 'with ' + topics[tIndex[l.a === t.key ? l.b : l.a]].label }; });
                var span = n ? (first[t.key] === last[t.key] ? first[t.key] : first[t.key] + '–' + last[t.key]) : '';
                tip.show([{ value: n, label: (n === 1 ? 'paper' : 'papers') + (span ? ', ' + span : '') }]
                    .concat(shared.length ? [{ value: '', label: 'Shared papers:' }].concat(shared) : []), t.label, g.querySelector('.viz-dot'));
            };
            var hide = function () {
                svg.classList.remove('has-focus');
                g.classList.remove('is-hover');
                linkEls.forEach(function (l) { l.el.classList.remove('is-on'); l.el.style.stroke = ''; });
                tip.hide();
            };
            var pick = function () { tip.hide(); filters.set('topic', state.topic === t.key ? 'all' : t.key); };
            g.addEventListener('pointerenter', show);
            g.addEventListener('pointerleave', hide);
            g.addEventListener('focus', show);
            g.addEventListener('blur', hide);
            g.addEventListener('click', pick);
            g.addEventListener('keydown', function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); pick(); } });
        });

        /* Table view: papers per topic and what they share */
        var table = document.createElement('table');
        table.className = 'viz-table';
        table.hidden = !box.parentNode.classList.contains('show-table');
        var cap = document.createElement('caption');
        cap.textContent = 'Papers per topic' + (state.year !== 'all' ? ' in ' + state.year : '') + (state.author !== 'all' ? ' (filtered by author)' : '');
        table.appendChild(cap);
        var head = table.createTHead().insertRow();
        ['Topic', 'Papers', 'Years', 'Shares papers with'].forEach(function (x) {
            var th = document.createElement('th'); th.scope = 'col'; th.textContent = x; head.appendChild(th);
        });
        var tb = table.createTBody();
        topics.forEach(function (t) {
            var tr = tb.insertRow();
            var th = document.createElement('th'); th.scope = 'row'; th.textContent = t.label; tr.appendChild(th);
            tr.insertCell().textContent = count[t.key] || 0;
            tr.insertCell().textContent = count[t.key] ? (first[t.key] === last[t.key] ? first[t.key] : first[t.key] + '–' + last[t.key]) : '';
            tr.insertCell().textContent = linkEls.filter(function (l) { return l.a === t.key || l.b === t.key; })
                .sort(function (x, y) { return y.n - x.n; })
                .map(function (l) { return topics[tIndex[l.a === t.key ? l.b : l.a]].label + ' (' + l.n + ')'; }).join(', ');
        });
        var wrap = document.createElement('div');
        wrap.className = 'viz-table-wrap';
        wrap.appendChild(table);
        box.appendChild(wrap);
    }

    /* ── Small pieces for Home and profile pages ─────────── */

    function yearRange(records) {
        var ys = records.map(function (r) { return parseInt(r.year, 10); }).filter(function (y) { return !isNaN(y); });
        if (!ys.length) return [];
        var out = [];
        for (var y = Math.min.apply(null, ys); y <= Math.max.apply(null, ys); y++) out.push(String(y));
        return out;
    }

    /* Stat tiles: [{ value, label, sub, href }] — value in the text color, never the data color */
    function statTiles(items, extra) {
        var row = document.createElement('div');
        row.className = 'stat-row';
        items.forEach(function (it) {
            var a = document.createElement(it.href ? 'a' : 'div');
            a.className = 'stat';
            if (it.href) a.href = it.href;
            var v = document.createElement('span'); v.className = 'stat__value'; v.textContent = it.value; a.appendChild(v);
            var l = document.createElement('span'); l.className = 'stat__label'; l.textContent = it.label; a.appendChild(l);
            if (it.sub) { var s = document.createElement('span'); s.className = 'stat__sub'; s.textContent = it.sub; a.appendChild(s); }
            row.appendChild(a);
        });
        if (extra) row.appendChild(extra);
        return row;
    }

    /* Papers-per-year sparkline tile: de-emphasized columns, the latest year in the accent */
    function sparkTile(records, href) {
        var papers = records.filter(function (r) { return r.type !== 'award'; });
        var years = yearRange(papers);
        var counts = years.map(function (y) { return papers.filter(function (p) { return p.year === y; }).length; });
        var max = Math.max.apply(null, [1].concat(counts));
        var a = document.createElement('a');
        a.className = 'stat stat--spark';
        a.href = href;
        var W = 168, H = 44, band = W / Math.max(1, years.length), bw = Math.min(10, band * 0.66);
        var svg = svgEl('svg', { viewBox: '0 0 ' + W + ' ' + (H + 2), width: W, height: H + 2, class: 'spark', 'aria-hidden': 'true' });
        counts.forEach(function (n, i) {
            if (!n) return;
            var h = Math.max(2, n / max * H);
            svgEl('path', { d: columnPath(i * band + (band - bw) / 2, H - h, bw, h, true), class: i === counts.length - 1 ? 'spark__now' : 'spark__bar' }, svg);
        });
        svgEl('line', { x1: 0, x2: W, y1: H + 0.5, y2: H + 0.5, class: 'viz-axis' }, svg);
        a.appendChild(svg);
        var l = document.createElement('span'); l.className = 'stat__label'; l.textContent = 'Papers per year'; a.appendChild(l);
        var s = document.createElement('span'); s.className = 'stat__sub';
        s.textContent = years.length ? years[0] + '–' + years[years.length - 1] : '';
        a.appendChild(s);
        a.setAttribute('aria-label', 'Papers per year, ' + years.map(function (y, i) { return y + ': ' + counts[i]; }).join(', ') + '. Open the overview.');
        return a;
    }

    /* Home: one strip of figures for the whole group */
    function homeStats(el, prep) {
        var rec = prep.records;
        var papers = rec.filter(function (r) { return r.type !== 'award'; });
        var awards = rec.filter(function (r) { return r.type === 'award'; });
        var nType = function (t) { return papers.filter(function (p) { return p.type === t; }).length; };
        var wins = awards.filter(function (a) { return a.winner; }).length;
        var years = yearRange(papers);
        el.textContent = '';
        el.appendChild(statTiles([
            { value: papers.length, label: 'Papers', sub: nType('journal') + ' journal · ' + nType('conference') + ' conf.', href: '/publications.html' },
            { value: awards.length, label: 'Awards & challenges', sub: wins ? wins + ' first place' + (wins === 1 ? '' : 's') : '', href: '/publications.html#awards' },
            { value: prep.topics.length, label: 'Research topics', sub: prep.topics[0] ? 'Most: ' + prep.topics[0].label : '', href: '/publications.html?view=overview' },
            { value: years[0] || '', label: 'Publishing since', sub: years.length + ' years of papers', href: '/publications.html' }
        ], sparkTile(rec, '/publications.html?view=overview')));
    }

    /* Topic mix: one bar per topic, in the topic's color, longest first; each row filters the list */
    function topicBars(box, topics, papers, hrefFor) {
        var rows = topics.map(function (t, i) {
            return { t: t, i: i, n: papers.filter(function (p) { return (p.topicKeys || []).indexOf(t.key) !== -1; }).length };
        }).filter(function (r) { return r.n; }).sort(function (a, b) { return b.n - a.n || a.i - b.i; });
        var max = Math.max.apply(null, [1].concat(rows.map(function (r) { return r.n; })));
        var list = document.createElement('ul');
        list.className = 'hbars';
        rows.forEach(function (r) {
            var li = document.createElement('li');
            var a = document.createElement('a');
            a.className = 'hbar';
            a.href = hrefFor(r.t.key);
            a.setAttribute('aria-label', r.t.label + ': ' + r.n + (r.n === 1 ? ' paper' : ' papers'));
            var name = document.createElement('span'); name.className = 'hbar__label'; name.textContent = r.t.label; a.appendChild(name);
            var track = document.createElement('span'); track.className = 'hbar__track';
            var fill = document.createElement('span'); fill.className = 'hbar__fill';
            fill.style.width = (r.n / max * 100) + '%';
            fill.style.background = 'var(--topic-' + (r.i % 8 + 1) + ')';
            track.appendChild(fill);
            var v = document.createElement('span'); v.className = 'hbar__value'; v.textContent = r.n;
            track.appendChild(v);
            a.appendChild(track);
            li.appendChild(a);
            list.appendChild(li);
        });
        box.appendChild(list);
        if (!rows.length) box.textContent = 'No topics tagged yet.';
    }

    /* Frequent co-authors: the person at the center, co-authors around, line width = joint papers */
    function egoNetwork(box, me, papers, members, tip, limit) {
        var memberColor = {};
        members.forEach(function (m, i) { memberColor[m.key] = i % 8 + 1; });
        var counts = {}, labels = {};
        papers.forEach(function (p) {
            var seen = {};
            splitAuthors(p.authors).forEach(function (raw) {
                var name = normName(raw);
                if (!name) return;
                var who = null;
                members.forEach(function (mb) {
                    if (!who && mb.own.some(function (re) { re.lastIndex = 0; return re.test(name); })) who = mb.key;
                });
                var id = who || 'x:' + name.toLowerCase();
                if (id === me.key || seen[id]) return;
                seen[id] = true;
                counts[id] = (counts[id] || 0) + 1;
                labels[id] = who ? members.filter(function (m) { return m.key === who; })[0].label : name;
            });
        });
        var people = Object.keys(counts).map(function (id) { return { id: id, label: labels[id], n: counts[id], member: id.indexOf('x:') !== 0 }; })
            .sort(function (a, b) { return b.n - a.n || a.label.localeCompare(b.label); });
        /* Repeat co-authors only, when there are enough of them; otherwise the top few */
        var repeat = people.filter(function (p) { return p.n >= 2; });
        people = (repeat.length >= 4 ? repeat : people).slice(0, limit || 12);
        box.textContent = '';
        if (!people.length) { box.textContent = 'No co-authors listed yet.'; return; }

        var W = Math.max(280, box.clientWidth), narrow = W < 480;
        var H = narrow ? 300 : 340;
        var cx = W / 2, cy = H / 2;
        var R = Math.min(W / 2 - (narrow ? 64 : 130), H / 2 - 40);
        var max = people[0].n;
        var svg = svgEl('svg', { viewBox: '0 0 ' + W + ' ' + H, width: W, height: H, class: 'viz-svg viz-net viz-ego', role: 'group', 'aria-label': 'Frequent co-authors of ' + me.label }, box);
        var gL = svgEl('g', {}, svg), gN = svgEl('g', {}, svg);
        var meColor = memberColor[me.key] || 1;

        people.forEach(function (p, i) {
            var a = -Math.PI / 2 + (i / people.length) * Math.PI * 2;
            var x = cx + R * Math.cos(a), y = cy + R * Math.sin(a);
            var line = svgEl('path', { d: 'M' + cx + ',' + cy + 'L' + x + ',' + y, class: 'viz-link is-colored', 'stroke-width': 1 + (p.n - 1) / Math.max(1, max - 1) * 6 }, gL);
            line.style.stroke = 'var(--topic-' + meColor + ')';
            var g = svgEl('g', { class: 'viz-node', transform: 'translate(' + x + ',' + y + ')', tabindex: 0, role: 'img',
                'aria-label': p.label + ': ' + p.n + ' joint ' + (p.n === 1 ? 'paper' : 'papers') + (p.member ? ' (lab member)' : '') }, gN);
            var r = 4 + Math.sqrt(p.n / max) * (narrow ? 8 : 11);
            svgEl('circle', { r: r + 8, class: 'viz-hit' }, g);
            var dot = svgEl('circle', { r: r, class: 'viz-dot ' + (p.member ? 'viz-topic--' + (memberColor[p.id] || 1) : 'viz-node--collab') }, g);
            if (!p.member) dot.style.fill = 'color-mix(in srgb, var(--topic-' + meColor + ') 45%, var(--color-surface))';
            var c = Math.cos(a), s = Math.sin(a);
            var anchor = c > 0.25 ? 'start' : c < -0.25 ? 'end' : 'middle';
            var t = svgEl('text', { x: c * (r + 6), y: anchor === 'middle' ? (s > 0 ? r + 15 : -r - 7) : s * (r + 6) + 4, 'text-anchor': anchor,
                class: 'viz-label' + (p.member ? ' is-member' : '') }, g);
            /* Long names wrap: given names on one line, surname on the next */
            var parts = p.label.split(' ');
            if (narrow && p.label.length > 12 && parts.length > 1) {
                var tx = t.getAttribute('x');
                var lead = anchor === 'middle' && s < 0 ? '-1.1em' : 0;
                svgEl('tspan', { x: tx, dy: lead }, t).textContent = parts.slice(0, -1).join(' ');
                svgEl('tspan', { x: tx, dy: '1.1em' }, t).textContent = parts[parts.length - 1];
            } else t.textContent = p.label;
            var show = function () {
                line.classList.add('is-on'); svg.classList.add('has-focus');
                tip.show([{ value: p.n, label: 'joint ' + (p.n === 1 ? 'paper' : 'papers') + ' with ' + me.label }], p.label + (p.member ? ' · lab member' : ''), dot);
            };
            var hide = function () { line.classList.remove('is-on'); svg.classList.remove('has-focus'); tip.hide(); };
            g.addEventListener('pointerenter', show); g.addEventListener('pointerleave', hide);
            g.addEventListener('focus', show); g.addEventListener('blur', hide);
        });
        var center = svgEl('g', { class: 'viz-node is-member', transform: 'translate(' + cx + ',' + cy + ')' }, gN);
        svgEl('circle', { r: narrow ? 14 : 18, class: 'viz-dot viz-topic--' + meColor }, center);
    }

    /* Profile: "At a glance" — tiles, papers per year, topic mix, frequent co-authors */
    function profileGlance(el, prep, me) {
        var rec = prep.records.filter(function (r) { return hasMember(r, me.key); });
        var papers = rec.filter(function (r) { return r.type !== 'award'; });
        if (!papers.length) { el.hidden = true; return; }
        var years = yearRange(rec);
        var base = '/publications.html?author=' + encodeURIComponent(me.key);
        var nType = function (t) { return papers.filter(function (p) { return p.type === t; }).length; };
        var awards = rec.length - papers.length;
        var coauthors = {};
        papers.forEach(function (p) {
            splitAuthors(p.authors).forEach(function (raw) {
                var n = normName(raw).toLowerCase();
                if (n && !me.own.some(function (re) { re.lastIndex = 0; return re.test(normName(raw)); })) coauthors[n] = 1;
            });
        });

        el.textContent = '';
        el.appendChild(statTiles([
            { value: papers.length, label: 'Papers', sub: nType('journal') + ' journal · ' + nType('conference') + ' conf.', href: base },
            { value: awards, label: 'Awards & challenges', href: base },
            { value: Object.keys(coauthors).length, label: 'Co-authors' },
            { value: years[0] || '', label: 'Publishing since', sub: years.length + ' years of papers' }
        ]));

        var grid = document.createElement('div');
        grid.className = 'glance-grid';
        el.appendChild(grid);
        function card(title, cls) {
            var c = document.createElement('div');
            c.className = 'viz-panel glance-card' + (cls ? ' ' + cls : '');
            var h = document.createElement('h3'); h.className = 'glance-card__title'; h.textContent = title; c.appendChild(h);
            var body = document.createElement('div'); c.appendChild(body);
            grid.appendChild(c);
            return { card: c, body: body };
        }
        var perYear = card('Papers and awards per year');
        var mix = card('Topics');
        var ego = card('Frequent co-authors', 'glance-card--wide');

        /* Per year: the Publications chart, scoped to this person; a click opens their list for that year */
        var tipY = makeTip(perYear.card);
        var fake = {
            state: { type: 'all', year: 'all', author: me.key, topic: 'all' },
            set: function (key, value) { location.href = base + (key === 'year' && value !== 'all' ? '&year=' + value : ''); }
        };
        topicBars(mix.body, prep.topics, papers, function (k) { return base + '&topic=' + encodeURIComponent(k); });
        var tipE = makeTip(ego.card);
        function draw() {
            yearChart(perYear.body, prep.records, years, fake, tipY);
            egoNetwork(ego.body, me, papers, prep.authors, tipE, 12);
        }
        draw();
        var lastW = el.clientWidth, timer = null;
        window.addEventListener('resize', function () {
            clearTimeout(timer);
            timer = setTimeout(function () { if (el.clientWidth !== lastW) { lastW = el.clientWidth; draw(); } }, 150);
        });
    }

    /* Research page: a compact summary for one area — figures, topic mix, papers per year */
    function areaSummary(papers, prep) {
        var box = document.createElement('div');
        box.className = 'area-glance';
        if (!papers.length) {
            box.classList.add('is-empty');
            box.textContent = 'A new direction: no published papers yet.';
            return box;
        }
        var years = yearRange(papers);
        var memberKeys = {};
        papers.forEach(function (p) { (p.members || []).forEach(function (k) { memberKeys[k] = 1; }); });
        var names = prep.authors.filter(function (a) { return memberKeys[a.key]; }).map(function (a) { return a.label; });

        var nums = document.createElement('dl');
        nums.className = 'area-glance__nums';
        [[papers.length, papers.length === 1 ? 'paper' : 'papers'],
         [years.length > 1 ? years[0] + '–' + years[years.length - 1].slice(2) : years[0], 'years'],
         [names.length, names.length === 1 ? 'lab author' : 'lab authors']].forEach(function (it) {
            var d = document.createElement('div');
            var dd = document.createElement('dd'); dd.textContent = it[0];
            var dt = document.createElement('dt'); dt.textContent = it[1];
            d.appendChild(dd); d.appendChild(dt);
            nums.appendChild(d);
        });
        if (names.length) nums.lastChild.title = names.join(', ');
        box.appendChild(nums);

        /* Topic mix: colored chips (same colors as the Publications Topics view), each opens that topic */
        var chips = document.createElement('ul');
        chips.className = 'area-glance__topics';
        prep.topics.map(function (t, i) {
            return { t: t, i: i, n: papers.filter(function (p) { return (p.topicKeys || []).indexOf(t.key) !== -1; }).length };
        }).filter(function (r) { return r.n; }).sort(function (a, b) { return b.n - a.n || a.i - b.i; }).forEach(function (r) {
            var li = document.createElement('li');
            var a = document.createElement('a');
            a.href = '/publications.html?topic=' + encodeURIComponent(r.t.key);
            var dot = document.createElement('span');
            dot.className = 'viz-key viz-key--dot';
            dot.style.background = 'var(--topic-' + (r.i % 8 + 1) + ')';
            a.appendChild(dot);
            a.appendChild(document.createTextNode(r.t.label + ' '));
            var n = document.createElement('strong'); n.textContent = r.n; a.appendChild(n);
            li.appendChild(a);
            chips.appendChild(li);
        });
        box.appendChild(chips);

        /* Papers per year, over the area's own span */
        var counts = years.map(function (y) { return papers.filter(function (p) { return p.year === y; }).length; });
        var max = Math.max.apply(null, [1].concat(counts));
        var W = Math.max(60, years.length * 14), H = 30, band = W / years.length, bw = Math.min(8, band * 0.66);
        var fig = document.createElement('figure');
        fig.className = 'area-glance__spark';
        var svg = svgEl('svg', { viewBox: '0 0 ' + W + ' ' + (H + 1), width: W, height: H + 1, class: 'spark', role: 'img',
            'aria-label': 'Papers per year: ' + years.map(function (y, i) { return y + ' ' + counts[i]; }).join(', ') }, fig);
        counts.forEach(function (n, i) {
            if (!n) return;
            var h = Math.max(2, n / max * H);
            svgEl('path', { d: columnPath(i * band + (band - bw) / 2, H - h, bw, h, true), class: i === counts.length - 1 ? 'spark__now' : 'spark__bar' }, svg);
        });
        svgEl('line', { x1: 0, x2: W, y1: H + 0.5, y2: H + 0.5, class: 'viz-axis' }, svg);
        var cap = document.createElement('figcaption'); cap.textContent = 'per year';
        fig.appendChild(cap);
        box.appendChild(fig);
        return box;
    }

    /* Home: research areas as a wheel around the three principles.
       Center: C, P, R (as in the logo). Ring: one node per area, sized by
       published papers (hollow = no papers yet), linked to the principles
       it relies on. Hover or focus an area to light its links and read its
       summary below; click opens it on the Research page. Narrow screens get
       the list version (CSS picks one). */
    function areaWheel(el, areas, prep) {
        var counts = {};
        prep.records.forEach(function (r) { if (r.area && r.type !== 'award') counts[r.area] = (counts[r.area] || 0) + 1; });
        var PILLARS = [{ key: 'causal', letter: 'C', name: 'Causal' }, { key: 'predictive', letter: 'P', name: 'Predictive' }, { key: 'reflective', letter: 'R', name: 'Reflective' }];
        var href = function (a) { return '/research.html#' + encodeURIComponent(a.id); };
        var has = function (a, key) { return (a.pillars || []).some(function (p) { return p.toLowerCase().indexOf(key.slice(0, 5)) === 0; }); };

        el.textContent = '';
        var wrap = document.createElement('div');
        wrap.className = 'area-wheel';
        el.appendChild(wrap);

        /* ── The wheel (SVG, scales with the column) ── */
        var W = 880, H = 500, cx = W / 2, cy = 248, RX = 228, RY = 196, pr = 62;
        var svg = svgEl('svg', { viewBox: '0 0 ' + W + ' ' + H, class: 'area-wheel__svg', role: 'group', 'aria-label': 'Research areas around the three principles' }, wrap);
        var gRing = svgEl('g', {}, svg), gLinks = svgEl('g', {}, svg), gPulses = svgEl('g', {}, svg), gCore = svgEl('g', {}, svg), gAreas = svgEl('g', {}, svg);
        var allLinks = [];   /* for the pulses: { el, accent, ping } */
        svgEl('ellipse', { cx: cx, cy: cy, rx: RX, ry: RY, class: 'area-wheel__ring' }, gRing);

        /* Principles: a small triangle like the logo, C top, P right, R left */
        var pPos = {};
        [[-90, 0], [30, 1], [150, 2]].forEach(function (d) {
            var a = d[0] * Math.PI / 180, p = PILLARS[d[1]];
            pPos[p.key] = { x: cx + pr * Math.cos(a), y: cy + pr * Math.sin(a) };
        });
        var keys = ['causal', 'predictive', 'reflective'];
        /* The loop between them, as in the logo: C -> P -> R -> back to C (orange) */
        keys.forEach(function (k, i) {
            var a = pPos[k], b = pPos[keys[(i + 1) % 3]];
            svgEl('path', { d: 'M' + a.x + ',' + a.y + 'A' + pr + ',' + pr + ' 0 0 1 ' + b.x + ',' + b.y, pathLength: 1,
                class: 'area-wheel__core-arc' + (k === 'reflective' ? ' is-accent' : '') }, gCore);
        });
        PILLARS.forEach(function (p) {
            var g = svgEl('g', { class: 'area-wheel__pillar' + (p.key === 'reflective' ? ' is-accent' : ''), transform: 'translate(' + pPos[p.key].x + ',' + pPos[p.key].y + ')' }, gCore);
            svgEl('circle', { r: 19 }, g);
            svgEl('text', { y: 5.5, 'text-anchor': 'middle' }, g).textContent = p.letter;
            svgEl('title', {}, g).textContent = p.name;
        });

        /* Summary panel under the wheel */
        var panel = document.createElement('div');
        panel.className = 'area-wheel__panel';
        panel.setAttribute('aria-live', 'polite');
        /* Idle: a link to the Research page. Hover or focus an area: its summary.
           The height is reserved (CSS) so the page does not jump. */
        function idlePanel() {
            panel.textContent = '';
            var more = document.createElement('a');
            more.className = 'section-cta';
            more.href = '/research.html';
            more.textContent = 'More on our research \u2192';
            panel.appendChild(more);
        }
        idlePanel();
        wrap.appendChild(panel);
        svg.addEventListener('pointerleave', idlePanel);
        function showPanel(a, n) {
            panel.textContent = '';
            var h = document.createElement('strong'); h.textContent = a.title; panel.appendChild(h);
            var meta = document.createElement('span'); meta.className = 'area-wheel__meta';
            meta.textContent = (n ? n + (n === 1 ? ' paper' : ' papers') : 'New direction') + ' · ' + (a.pillars || []).join(' · ');
            panel.appendChild(meta);
            if (a.summary) { var s = document.createElement('p'); s.textContent = a.summary; panel.appendChild(s); }
        }

        /* Areas around the ring */
        var maxN = Math.max.apply(null, [1].concat(areas.map(function (a) { return counts[a.id] || 0; })));
        areas.forEach(function (a, i) {
            var ang = -Math.PI / 2 + (i / areas.length) * Math.PI * 2;
            var x = cx + RX * Math.cos(ang), y = cy + RY * Math.sin(ang), n = counts[a.id] || 0;
            var r = n ? 9 + Math.sqrt(n / maxN) * 11 : 9;

            var delay = (0.35 + i * 0.12).toFixed(2) + 's';   /* entrance: one area after another */
            var links = PILLARS.filter(function (p) { return has(a, p.key); }).map(function (p) {
                var q = pPos[p.key];
                var mx = (x + q.x) / 2, my = (y + q.y) / 2;
                var path = svgEl('path', { d: 'M' + x + ',' + y + 'Q' + (mx + (cx - mx) * 0.15) + ',' + (my + (cy - my) * 0.15) + ' ' + q.x + ',' + q.y,
                    pathLength: 1, class: 'area-wheel__link' + (p.key === 'reflective' ? ' is-accent' : ''), style: '--d:' + delay }, gLinks);
                return path;
            });

            var link = svgEl('a', { href: href(a), class: 'area-wheel__area' + (n ? '' : ' is-new'), style: '--d:' + delay,
                'aria-label': a.title + ': ' + (n ? n + ' papers' : 'new direction, no papers yet') + '. ' + (a.summary || '') }, gAreas);
            var g = svgEl('g', { transform: 'translate(' + x + ',' + y + ')' }, link);
            svgEl('circle', { r: r + 14, class: 'area-wheel__hit' }, g);
            var ping = svgEl('circle', { r: r, class: 'area-wheel__ping' }, g);
            svgEl('circle', { r: r, class: 'area-wheel__node' }, g);
            links.forEach(function (l) { allLinks.push({ el: l, accent: l.classList.contains('is-accent'), ping: ping }); });

            /* Label outside the ring, wrapped onto two lines when long */
            var c = Math.cos(ang), s = Math.sin(ang);
            var anchor = c > 0.3 ? 'start' : c < -0.3 ? 'end' : 'middle';
            var lx = c * (r + 12) + (anchor === 'start' ? 8 : anchor === 'end' ? -8 : 0), ly = anchor === 'middle' ? (s < 0 ? -r - 30 : r + 22) : s * (r + 8) - 8;
            var words = a.title.split(' '), lines = [a.title];
            if (a.title.length > 24) {
                var best = 1, diff = 1e9;
                for (var k = 1; k < words.length; k++) {
                    var d = Math.abs(words.slice(0, k).join(' ').length - words.slice(k).join(' ').length);
                    if (d < diff) { diff = d; best = k; }
                }
                lines = [words.slice(0, best).join(' '), words.slice(best).join(' ')];
            }
            var t = svgEl('text', { x: lx, y: ly, 'text-anchor': anchor, class: 'area-wheel__label' }, g);
            lines.forEach(function (ln, k) { svgEl('tspan', { x: lx, dy: k ? '1.2em' : 0 }, t).textContent = ln; });
            svgEl('tspan', { x: lx, dy: '1.3em', class: 'area-wheel__count' }, t).textContent = n ? n + (n === 1 ? ' paper' : ' papers') : 'New direction';

            var on = function () {
                link.classList.add('is-on'); svg.classList.add('has-focus');
                links.forEach(function (l) { l.classList.add('is-on'); });
                showPanel(a, n);
                motion.burst(links);   /* a pulse down each of its links */
            };
            var off = function () { link.classList.remove('is-on'); svg.classList.remove('has-focus'); links.forEach(function (l) { l.classList.remove('is-on'); }); };
            link.addEventListener('pointerenter', on); link.addEventListener('pointerleave', off);
            link.addEventListener('focus', on); link.addEventListener('blur', off);
        });

        /* ── Motion: entrance, then a pulse every so often from a principle out
           to an area (it pings on arrival). Paused off screen and in background
           tabs; nothing moves when the reader prefers reduced motion. ── */
        var motion = wheelMotion(wrap, gPulses, allLinks);

        /* ── The list (narrow screens) ── */
        var list = document.createElement('ul');
        list.className = 'area-list';
        areas.forEach(function (a) {
            var n = counts[a.id] || 0;
            var li = document.createElement('li');
            var link = document.createElement('a'); link.href = href(a); link.className = 'area-list__item';
            var head = document.createElement('span'); head.className = 'area-list__head';
            var title = document.createElement('strong'); title.textContent = a.title; head.appendChild(title);
            var tags = document.createElement('span'); tags.className = 'pillar-tags'; tags.setAttribute('aria-hidden', 'true');
            PILLARS.forEach(function (p) {
                if (!has(a, p.key)) return;
                var b = document.createElement('span'); b.className = 'pillar-row__letter' + (p.key === 'reflective' ? ' pillar-row__letter--r' : ''); b.textContent = p.letter;
                tags.appendChild(b);
            });
            head.appendChild(tags);
            link.appendChild(head);
            if (a.summary) { var sm = document.createElement('span'); sm.className = 'area-list__summary'; sm.textContent = a.summary; link.appendChild(sm); }
            var cnt = document.createElement('span'); cnt.className = 'area-list__count'; cnt.textContent = n ? n + (n === 1 ? ' paper' : ' papers') : 'New direction';
            link.appendChild(cnt);
            li.appendChild(link);
            list.appendChild(li);
        });
        el.appendChild(list);
    }

    function wheelMotion(wrap, layer, links) {
        var reducedMq = window.matchMedia ? matchMedia('(prefers-reduced-motion: reduce)') : { matches: true };
        var pulses = [], visible = false, timer = null, raf = 0, last = 0;
        var idle = { burst: function () {} };
        if (reducedMq.matches || !links.length) { wrap.classList.add('is-in', 'is-settled'); return idle; }
        wrap.classList.add('has-motion');

        function spawn(item) {
            var len = item.el.getTotalLength();
            var dot = svgEl('circle', { r: 3.4, class: 'area-wheel__pulse' + (item.accent ? ' is-accent' : '') }, layer);
            pulses.push({ item: item, len: len, t: 0, dot: dot });
            if (!raf) { last = 0; raf = requestAnimationFrame(step); }
        }
        function step(now) {
            var dt = last ? Math.min(now - last, 50) : 16;
            last = now;
            for (var i = pulses.length - 1; i >= 0; i--) {
                var p = pulses[i];
                p.t += dt / 1500;
                if (p.t >= 1) {
                    p.dot.remove(); pulses.splice(i, 1);
                    var ping = p.item.ping;
                    ping.classList.remove('is-ping'); void ping.getBBox(); ping.classList.add('is-ping');
                    continue;
                }
                /* the path runs area -> principle; travel it backwards, easing in and out */
                var e = p.t < 0.5 ? 2 * p.t * p.t : 1 - Math.pow(-2 * p.t + 2, 2) / 2;
                var pt = p.item.el.getPointAtLength(p.len * (1 - e));
                p.dot.setAttribute('cx', pt.x); p.dot.setAttribute('cy', pt.y);
                p.dot.setAttribute('opacity', Math.min(1, Math.sin(Math.PI * p.t) * 1.6).toFixed(2));
            }
            raf = pulses.length ? requestAnimationFrame(step) : 0;
        }
        function update() {
            var go = visible && !document.hidden && !reducedMq.matches;
            if (go && !timer) {
                timer = setInterval(function () { spawn(links[Math.floor(Math.random() * links.length)]); }, 1700);
            } else if (!go && timer) { clearInterval(timer); timer = null; }
        }
        if ('IntersectionObserver' in window) {
            new IntersectionObserver(function (es) {
                visible = es[0].isIntersecting;
                if (visible && !wrap.classList.contains('is-in')) {
                    wrap.classList.add('is-in');
                    setTimeout(function () { wrap.classList.add('is-settled'); }, 2600);
                }
                update();
            }, { threshold: 0.25 }).observe(wrap);
        } else { wrap.classList.add('is-in', 'is-settled'); visible = true; update(); }
        document.addEventListener('visibilitychange', update);
        return {
            burst: function (paths) {
                if (!visible || reducedMq.matches) return;
                links.forEach(function (l) { if (paths.indexOf(l.el) !== -1) spawn(l); });
            }
        };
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

    return { init: init, buildNetwork: buildNetwork, homeStats: homeStats, profileGlance: profileGlance, areaSummary: areaSummary, areaWheel: areaWheel };
})();
