/* ==========================================================
   Pages — build each page from content.js + ui.js
   ----------------------------------------------------------
   Runs the renderer named by <body data-page="...">. A member
   profile adds data-person="<id from people.md>". Each renderer
   fills containers with known ids and leaves the rest of the
   page (intro text, headings) as written in the HTML.
   ========================================================== */

var Pages = (function () {
    'use strict';

    var NEWS_LIMIT = 6;
    var SELECTED_LIMIT = 4;   /* Home: the newest journal papers */

    function $(id) { return document.getElementById(id); }

    function fail(el, what) {
        if (el) el.innerHTML = UI.note('Could not load ' + what + '. Please refresh the page.');
    }

    /* Hide the enclosing section when a block has nothing to show */
    function hideSection(el) {
        var s = el && el.closest('section');
        if (s) s.hidden = true;
    }

    function done(el) {
        if (window.SITE && SITE.reveal) SITE.reveal(el);
        if (window.SITE && SITE.decodeEmails) SITE.decodeEmails(el);
    }

    /* Content renders after load, so re-apply a #hash jump once targets exist */
    function jumpToHash() {
        if (!location.hash) return;
        var t = document.getElementById(decodeURIComponent(location.hash.slice(1)));
        if (t) t.scrollIntoView();
    }

    function byNewest(a, b) { return Content.dateKey(b.year || b.date) - Content.dateKey(a.year || a.date); }

    function plainAuthors(s) { return String(s || '').replace(/\*\*/g, ''); }

    function involves(str, patterns) {
        var plain = plainAuthors(str);
        return patterns.some(function (re) { return plain.search(re) !== -1; });
    }

    /* Ongoing first, then newest year first */
    function yearOrder(years) {
        return years.sort(function (a, b) {
            var na = parseInt(a, 10), nb = parseInt(b, 10);
            if (isNaN(na) && isNaN(nb)) return 0;
            if (isNaN(na)) return -1;
            if (isNaN(nb)) return 1;
            return nb - na;
        });
    }

    function groupByYear(pubs) {
        var groups = {};
        pubs.forEach(function (p) { (groups[p.year] = groups[p.year] || []).push(p); });
        return { years: yearOrder(Object.keys(groups)), groups: groups };
    }

    function yearId(y) { return 'year-' + Content.slug(y); }

    /* ── Home ───────────────────────────────────────────── */
    function home() {
        var newsEl = $('home-news'), areasEl = $('home-areas'), selEl = $('home-selected');

        Promise.all([Content.news(), Content.publications(), Content.awards(), Content.research(), Content.people()])
            .then(function (r) {
                var news = r[0] || [], pubs = r[1], awards = r[2] || [], areas = r[3], people = r[4];
                var patterns = UI.aliasPatterns(people);

                /* Figures strip under the intro (js/viz.js), computed from the content files */
                var statsEl = $('home-stats');
                if (statsEl && window.Viz && pubs) {
                    try { Viz.homeStats(statsEl, prepare(pubs.slice(), awards.slice(), people)); }
                    catch (err) { console.error('Viz: home stats failed', err); hideSection(statsEl); }
                }

                if (newsEl) {
                    var items = news.map(function (n) {
                        return { date: n.date, title: n.title, description: n.description, link: n.link, kind: n.kind || '', rank: 0 };
                    });
                    awards.filter(function (a) { return a.winner; }).forEach(function (a) {
                        items.push({ date: a.date, title: a.title, description: a.event, link: '/publications.html#awards', kind: 'Challenge win', rank: 1 });
                    });
                    (pubs || []).filter(function (p) { return !p.ongoing && p.type !== 'patent'; }).forEach(function (p) {
                        items.push({
                            date: p.year, title: p.title, description: p.venue_short || p.venue,
                            link: p.project ? '/' + p.project.replace(/^\//, '') : p.link, kind: 'Paper', rank: 2
                        });
                    });
                    var seen = {};
                    items = items.filter(function (it) {
                        var k = it.title.toLowerCase().trim();
                        if (seen[k]) return false;
                        seen[k] = true;
                        return true;
                    });
                    items.sort(function (a, b) { return byNewest(a, b) || a.rank - b.rank; });
                    items = items.slice(0, NEWS_LIMIT);
                    if (items.length) {
                        newsEl.innerHTML = '<div class="entry-list">' + items.map(UI.newsItem).join('') + '</div>';
                        done(newsEl);
                    } else hideSection(newsEl);
                }

                if (areasEl) {
                    if (areas && window.Viz && pubs) {
                        /* The wheel (js/viz.js); the plain cards stay as the fallback */
                        try {
                            areasEl.className = 'area-wheel-host';
                            Viz.areaWheel(areasEl, areas, prepare(pubs.slice(), awards.slice(), people));
                        } catch (err) {
                            console.error('Viz: area wheel failed', err);
                            areasEl.className = 'card-grid card-grid--wide';
                            areasEl.innerHTML = areas.map(UI.areaCard).join('');
                        }
                    } else if (areas) areasEl.innerHTML = areas.map(UI.areaCard).join('');
                    else fail(areasEl, 'research areas');
                }

                if (selEl) {
                    /* Selected publications: the newest journal papers (stays current as papers are added) */
                    var picked = (pubs || []).filter(function (p) { return p.type === 'journal' && !p.ongoing; }).sort(byNewest).slice(0, SELECTED_LIMIT);
                    if (picked.length) {
                        selEl.innerHTML = '<div class="entry-list">' + picked.map(function (p) { return UI.pub(p, { patterns: patterns }); }).join('') + '</div>';
                    } else hideSection(selEl);
                }
            });
    }

    /* ── Research ───────────────────────────────────────── */
    function research() {
        var el = $('research-content');
        if (!el) return;
        Promise.all([Content.research(), Content.publications(), Content.people(), Content.researchIntro()]).then(function (r) {
            var areas = r[0], pubs = r[1] || [], patterns = UI.aliasPatterns(r[2]), intro = r[3];
            if (!areas) return fail(el, 'research areas');
            var prep = window.Viz ? prepare(pubs, [], r[2]) : null;

            var html = philosophy(intro);
            html += UI.jumpNav(areas.map(function (a) { return { id: a.id, label: a.title }; }), 'Research areas');
            areas.forEach(function (a) {
                var related = pubs.filter(function (p) { return p.area === a.id; }).sort(byNewest);
                var buttons = UI.button('Publications', a.link) + UI.button('Code', a.code) + UI.button('Demo', a.demo);
                html += '<section class="research-area fade-in" id="' + UI.esc(a.id) + '">' +
                    /* Earlier anchors for this area, so old links still land here */
                    a.formerly.map(function (f) { return '<span class="anchor-alias" id="' + UI.esc(f) + '"></span>'; }).join('') +
                    '<div class="research-area__head"><h2 class="section-label">' + UI.esc(a.title) + '</h2>' + pillarTags(a.pillars) + '</div>' +
                    (a.description ? '<p class="prose">' + UI.inline(a.description) + '</p>' : '') +
                    (a.team ? '<p class="meta-line"><span class="meta-label">People</span>' + UI.authors(a.team, patterns) + '</p>' : '') +
                    (prep ? '<div class="area-glance-slot" data-area="' + UI.esc(a.id) + '"></div>' : '') +
                    (buttons ? '<div class="tag-row">' + buttons + '</div>' : '') +
                    (related.length ? '<h3 class="subhead">Publications</h3><div class="entry-list">' +
                        related.map(function (p) { return UI.pub(p, { patterns: patterns }); }).join('') + '</div>' : '') +
                    '</section>';
            });
            el.innerHTML = html;
            /* Per-area summary (js/viz.js): published papers only, from the area: field */
            if (prep) {
                el.querySelectorAll('.area-glance-slot').forEach(function (slot) {
                    var id = slot.getAttribute('data-area');
                    try {
                        slot.appendChild(Viz.areaSummary(prep.records.filter(function (p) { return p.area === id; }), prep));
                    } catch (err) { console.error('Viz: area summary failed', err); }
                });
            }
            wireCycle(el);
            if (window.CPRMotion) CPRMotion.attach(el);   /* logo loop + typed lines (js/bg.js) */
            done(el);
            jumpToHash();
        });
    }

    /* Research philosophy: the three principles as cards, then vision and mission */
    function philosophy(intro) {
        if (!intro || !intro.principles.length) return '';
        var n = intro.principles.length;
        var panels = intro.principles.map(function (p, i) {
            var last = i === n - 1;
            return '<article class="card principle' + (last ? ' principle--accent' : '') + (i === 0 ? ' is-active' : '') + '" data-loop-item' +
                ' id="principle-' + i + '" role="tabpanel" aria-labelledby="principle-tab-' + i + '">' +
                '<p class="principle__name"><span class="pillar-row__letter' + (last ? ' pillar-row__letter--r' : '') + '">' +
                UI.esc(p.name.charAt(0)) + '</span>' + UI.esc(p.name) + '</p>' +
                (p.lead ? '<h3 class="principle__lead">' + UI.esc(p.lead) + '</h3>' : '') +
                (p.description ? '<p class="principle__text">' + UI.inline(p.description) + '</p>' : '') +
                (p.methods.length ? '<ul class="principle__methods">' + p.methods.map(function (m) { return '<li>' + UI.esc(m) + '</li>'; }).join('') + '</ul>' : '') +
                '</article>';
        }).join('');
        var statements = intro.statements.map(function (st) {
            return '<div class="statement"><h3 class="statement__title">' + UI.esc(st.title) + '</h3><p>' + UI.inline(st.text) + '</p></div>';
        }).join('');
        /* data-loop: the cycle runs C -> P -> R and shows each principle in turn (js/bg.js);
           its nodes are tabs, so a click or the keyboard pins one (wireCycle) */
        return '<section class="philosophy fade-in" id="philosophy" aria-labelledby="philosophy-title" data-loop data-loop-step="6500" data-loop-pause data-loop-progress>' +
            '<h2 class="section-label" id="philosophy-title">Causal · Predictive · Reflective</h2>' +
            '<div class="cycle">' + cycleDiagram(intro.principles) +
            '<div class="cycle__panels">' + panels + '</div></div>' +
            (statements ? '<div class="statement-grid">' + statements + '</div>' : '') +
            '</section>';
    }

    /* The principles as a cycle, drawn like the logo: nodes on a ring, arcs with
       arrowheads C -> P -> R -> C (the reflective arc in orange). Same element
       structure as the logo mark, so the loop animation in js/bg.js drives it. */
    function cycleDiagram(principles) {
        var cx = 160, cy = 148, R = 100, nr = 30, f = function (v) { return v.toFixed(2); };
        var ang = [-90, 30, 150].map(function (d) { return d * Math.PI / 180; });
        var pt = function (a, r) { return [cx + (r || R) * Math.cos(a), cy + (r || R) * Math.sin(a)]; };
        var gap = (nr + 9) / R, arcs = '', heads = '';
        for (var i = 0; i < 3; i++) {
            var a0 = ang[i] + gap, a1 = ang[(i + 1) % 3] + (i === 2 ? Math.PI * 2 : 0) - gap - 0.06;
            var p0 = pt(a0), p1 = pt(a1), cls = i === 2 ? 'mk-acc' : 'mk-ink';
            arcs += '<path class="' + cls + ' mk-line" d="M' + f(p0[0]) + ' ' + f(p0[1]) + 'A' + R + ' ' + R + ' 0 0 1 ' + f(p1[0]) + ' ' + f(p1[1]) + '" fill="none" stroke-width="4" stroke-linecap="round"/>';
            var tx = -Math.sin(a1), ty = Math.cos(a1), nx = Math.cos(a1), ny = Math.sin(a1);
            var tip = [p1[0] + tx * 6, p1[1] + ty * 6], base = [tip[0] - tx * 10, tip[1] - ty * 10];
            heads += '<path class="' + cls + '" d="M' + f(tip[0]) + ' ' + f(tip[1]) + 'L' + f(base[0] + nx * 7) + ' ' + f(base[1] + ny * 7) + 'L' + f(base[0] - nx * 7) + ' ' + f(base[1] - ny * 7) + 'Z"/>';
        }
        var nodes = principles.slice(0, 3).map(function (p, i) {
            var c = pt(ang[i]), last = i === 2;
            var ly = i === 0 ? c[1] - nr - 12 : c[1] + nr + 24;
            return '<g class="cycle-node' + (last ? ' is-accent' : '') + (i === 0 ? ' is-active' : '') + '" role="tab" tabindex="' + (i === 0 ? 0 : -1) + '"' +
                ' id="principle-tab-' + i + '" aria-controls="principle-' + i + '" aria-selected="' + (i === 0) + '" data-k="' + i + '">' +
                '<circle class="' + (last ? 'mk-acc' : 'mk-ink') + '" cx="' + f(c[0]) + '" cy="' + f(c[1]) + '" r="' + nr + '"/>' +
                '<text class="cycle-node__letter" x="' + f(c[0]) + '" y="' + f(c[1] + 8) + '" text-anchor="middle">' + UI.esc(p.name.charAt(0)) + '</text>' +
                '<text class="cycle-node__name" x="' + f(c[0]) + '" y="' + f(ly) + '" text-anchor="middle">' + UI.esc(p.name) + '</text>' +
                '</g>';
        }).join('');
        return '<div class="cycle__diagram"><svg class="cpr-mark cycle-mark" viewBox="0 0 320 290" role="tablist" aria-label="Principles">' +
            arcs + heads + nodes + '</svg></div>';
    }

    /* Tabs on the cycle: a click or Enter pins a principle (the loop pauses);
       the same node again resumes it. Arrow keys move between nodes. */
    function wireCycle(root) {
        var sec = root.querySelector('#philosophy');
        if (!sec) return;
        var tabs = sec.querySelectorAll('.cycle-node'), panels = sec.querySelectorAll('.cycle__panels .principle');
        function show(k, focus) {
            tabs.forEach(function (t, i) {
                var on = i === k;
                t.classList.toggle('is-active', on);
                t.setAttribute('aria-selected', String(on));
                t.setAttribute('tabindex', on ? '0' : '-1');
                if (on && focus) t.focus();
            });
            panels.forEach(function (p, i) { p.classList.toggle('is-active', i === k); });
        }
        /* keep the tabs in step when the loop animation moves the active panel */
        if ('MutationObserver' in window) {
            new MutationObserver(function () {
                var k = -1;
                panels.forEach(function (p, i) { if (p.classList.contains('is-active')) k = i; });
                tabs.forEach(function (t, i) { t.classList.toggle('is-active', i === k); t.setAttribute('aria-selected', String(i === k)); t.setAttribute('tabindex', i === k ? '0' : '-1'); });
            }).observe(sec.querySelector('.cycle__panels'), { attributes: true, subtree: true, attributeFilter: ['class'] });
        }
        tabs.forEach(function (t, i) {
            var pick = function () {
                if (sec.getAttribute('data-pinned') === String(i)) { sec.removeAttribute('data-pinned'); return; }
                sec.setAttribute('data-pinned', String(i));
                show(i);
            };
            t.addEventListener('click', pick);
            t.addEventListener('keydown', function (e) {
                if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); pick(); }
                var step = e.key === 'ArrowRight' || e.key === 'ArrowDown' ? 1 : e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? -1 : 0;
                if (step) { e.preventDefault(); var k = (i + step + tabs.length) % tabs.length; sec.setAttribute('data-pinned', String(k)); show(k, true); }
            });
        });
    }

    /* C / P / R letters for an area's pillars (names in the tooltip and for screen readers) */
    function pillarTags(pillars) {
        if (!pillars || !pillars.length) return '';
        return '<p class="pillar-tags" aria-label="Relies on: ' + UI.esc(pillars.join(', ')) + '">' + pillars.map(function (p) {
            return '<span class="pillar-row__letter' + (/^reflect/i.test(p) ? ' pillar-row__letter--r' : '') + '" title="' + UI.esc(p) + '" aria-hidden="true">' + UI.esc(p.charAt(0)) + '</span>';
        }).join('') + '</p>';
    }


    /* ── People ─────────────────────────────────────────── */
    function people() {
        var el = $('people-content');
        if (!el) return;
        Content.people().then(function (list) {
            if (!list) return fail(el, 'people');
            var order = [], groups = {};
            list.forEach(function (p) {
                if (!groups[p.group]) { groups[p.group] = []; order.push(p.group); }
                groups[p.group].push(p);
            });
            var html = '';
            order.forEach(function (g) {
                var members = groups[g];
                if (/alumni/i.test(g)) {
                    html += '<section class="section fade-in" id="alumni">' + UI.sectionLabel(g) +
                        '<ul class="entry-list">' + members.map(UI.alumnus).join('') + '</ul></section>';
                    return;
                }
                var lead = /investigator|leader|lead\b/i.test(g);
                html += '<section class="section fade-in">' + UI.sectionLabel(g) +
                    '<div class="card-grid' + (lead ? ' card-grid--lead' : '') + '">' +
                    members.map(function (p) { return UI.person(p, { lead: lead }); }).join('') +
                    '</div></section>';
            });
            el.innerHTML = html;
            done(el);
            jumpToHash();
        });
    }

    /* ── Shared data for the charts ─────────────────────── */
    /* Tags every paper and award with the lab members on it (x.members) and
       every paper with its topic keys (x.topicKeys). Returns the members with
       at least one entry and the topics, both most entries first, plus the
       published records (papers + awards) the charts draw from. Publications,
       profiles and Home all use it, so their numbers always agree. */
    function prepare(pubs, awards, people) {
        pubs = pubs || []; awards = awards || [];
        pubs.concat(awards).forEach(function (x) { x.members = []; });
        awards.forEach(function (a) { a.type = 'award'; });
        var authors = (people || []).map(function (person) {
            var own = UI.aliasPatterns([person]);
            var key = memberKey(person);
            var n = 0;
            pubs.forEach(function (x) { if (involves(x.authors, own)) { x.members.push(key); if (!x.ongoing) n++; } });
            awards.forEach(function (x) { if (involves(x.team, own)) { x.members.push(key); n++; } });
            return { key: key, label: person.aliases[0] || person.name, n: n, own: own, person: person };
        }).filter(function (a) { return a.n; }).sort(function (a, b) { return b.n - a.n; });

        var topicMap = {};
        pubs.forEach(function (x) {
            x.topicKeys = (x.topics || '').split(';').map(function (t) { return t.trim(); }).filter(Boolean).map(function (t) {
                var key = Content.slug(t);
                if (!topicMap[key]) topicMap[key] = { key: key, label: t, n: 0 };
                if (!x.ongoing) topicMap[key].n++;
                return key;
            });
        });
        var topics = Object.keys(topicMap).map(function (k) { return topicMap[k]; })
            .filter(function (t) { return t.n; }).sort(function (a, b) { return b.n - a.n; });

        return {
            authors: authors,
            topics: topics,
            records: pubs.filter(function (p) { return !p.ongoing; }).concat(awards)
        };
    }

    function memberKey(person) { return Content.slug(person.aliases[0] || person.name); }

    /* ── Publications (+ awards) ────────────────────────── */
    var TYPE_LABELS = { ongoing: 'Ongoing', journal: 'Journal', conference: 'Conference', patent: 'Patent', other: 'Other', award: 'Awards' };

    function publications() {
        var el = $('publications-content');
        if (!el) return;
        Promise.all([Content.publications(), Content.awards(), Content.people()]).then(function (r) {
            var pubs = r[0], awards = (r[1] || []).slice().sort(byNewest), patterns = UI.aliasPatterns(r[2]);
            if (!pubs) return fail(el, 'publications');

            var prep = prepare(pubs, awards, r[2]);
            var authors = prep.authors, topics = prep.topics;

            var types = [];
            pubs.forEach(function (p) { if (types.indexOf(p.type) === -1) types.push(p.type); });
            if (awards.length) types.push('award');

            var g = groupByYear(pubs);
            var toc = g.years.map(function (y) { return { id: yearId(y), label: y, key: y }; });
            if (awards.length) toc.push({ id: 'awards', label: 'Awards', key: 'awards' });

            var filterYears = g.years.filter(function (y) { return !isNaN(parseInt(y, 10)); });
            awards.forEach(function (a) { if (a.year && filterYears.indexOf(a.year) === -1) filterYears.push(a.year); });
            filterYears.sort(function (a, b) { return b - a; });

            var controls = '<div class="filter-bar">' +
                '<div class="filter-group" role="group" aria-label="Filter by type">' +
                '<button type="button" class="filter-btn" data-filter-type="all" aria-pressed="true">All</button>' +
                types.map(function (t) {
                    return '<button type="button" class="filter-btn" data-filter-type="' + t + '" aria-pressed="false">' + (TYPE_LABELS[t] || t) + '</button>';
                }).join('') + '</div>' +
                '<label class="filter-year">Year <select data-filter-year><option value="all">All</option>' +
                filterYears.map(function (y) { return '<option value="' + UI.esc(y) + '">' + UI.esc(y) + '</option>'; }).join('') +
                '</select></label>' +
                (authors.length ? '<label class="filter-year">Author <select data-filter-author><option value="all">All</option>' +
                    authors.map(function (a) { return '<option value="' + UI.esc(a.key) + '">' + UI.esc(a.label) + ' (' + a.n + ')</option>'; }).join('') +
                    '</select></label>' : '') +
                (topics.length ? '<label class="filter-year">Topic <select data-filter-topic><option value="all">All</option>' +
                    topics.map(function (t) { return '<option value="' + UI.esc(t.key) + '">' + UI.esc(t.label) + ' (' + t.n + ')</option>'; }).join('') +
                    '</select></label>' : '') +
                '<span class="filter-count" aria-live="polite"></span></div>';

            var groupsHtml = g.years.map(function (y) {
                return '<section class="entry-group" id="' + yearId(y) + '" data-group="' + UI.esc(y) + '">' +
                    '<h2 class="entry-group__title">' + UI.esc(y) + '</h2><div class="entry-list">' +
                    g.groups[y].map(function (p) { return withMembers(UI.pub(p, { patterns: patterns }), p); }).join('') +
                    '</div></section>';
            }).join('');
            if (awards.length) {
                groupsHtml += '<section class="entry-group" id="awards" data-group="awards">' +
                    '<h2 class="entry-group__title">Awards &amp; challenges</h2><div class="entry-list">' +
                    awards.map(function (a) { return withMembers(UI.award(a, { patterns: patterns }), a); }).join('') +
                    '</div></section>';
            }

            var hasViz = !!(window.Viz && authors.length);
            var tabs = hasViz
                ? '<div class="page-tabs" role="tablist" aria-label="Publications view">' +
                  '<button type="button" role="tab" id="pub-tab-papers" aria-controls="pub-view-papers" aria-selected="true">Papers</button>' +
                  '<button type="button" role="tab" id="pub-tab-overview" aria-controls="pub-view-overview" aria-selected="false" tabindex="-1">Overview</button>' +
                  '</div>'
                : '';

            el.innerHTML = '<div class="side-layout">' +
                UI.jumpNav(toc, 'Jump to year').replace('class="jump-nav"', 'class="jump-nav jump-nav--side"') +
                '<div class="side-layout__main">' + tabs + controls +
                '<div id="pub-view-papers"' + (hasViz ? ' role="tabpanel" aria-labelledby="pub-tab-papers"' : '') + '>' + groupsHtml + '</div>' +
                (hasViz ? '<div id="pub-view-overview" role="tabpanel" aria-labelledby="pub-tab-overview" hidden><div class="viz-panel"></div></div>' : '') +
                '</div></div>';
            var filters = wireFilters(el);
            if (hasViz) wireViews(el, filters, {
                records: prep.records,
                members: authors,
                topics: topics
            });
            jumpToHash();
        });
    }

    /* Papers | Overview tabs. The filter bar above scopes both. The overview is
       drawn the first time it is shown; picking something in a chart (a year,
       topic or member) switches back to the filtered paper list. */
    function wireViews(el, filters, data) {
        var tabs = el.querySelectorAll('.page-tabs [role="tab"]');
        var papers = $('pub-view-papers'), overview = $('pub-view-overview');
        var panel = overview.querySelector('.viz-panel');
        var viz = null, current = 'papers';

        var proxy = {
            state: filters.state,
            onChange: filters.onChange,
            set: function (key, value) {
                filters.set(key, value);
                if (value !== 'all') {
                    show('papers');
                    papers.scrollIntoView({ block: 'start' });
                }
            }
        };

        function show(which, focus) {
            current = which;
            tabs.forEach(function (t) {
                var on = t.id === 'pub-tab-' + which;
                t.setAttribute('aria-selected', String(on));
                t.tabIndex = on ? 0 : -1;
                if (on && focus) t.focus();
            });
            papers.hidden = which !== 'papers';
            overview.hidden = which !== 'overview';
            el.classList.toggle('is-overview', which === 'overview');
            try {
                var url = new URL(location.href);
                if (which === 'overview') url.searchParams.set('view', 'overview'); else url.searchParams.delete('view');
                history.replaceState(null, '', url);
            } catch (e) { /* tabs still work without the URL update */ }
            if (which !== 'overview') return;
            try {
                if (!viz) viz = Viz.init(panel, { records: data.records, members: data.members, topics: data.topics, filters: proxy });
                else viz.redraw();
            } catch (err) {
                console.error('Viz: overview failed', err);
                panel.textContent = 'The overview could not be drawn.';
            }
        }

        tabs.forEach(function (t, i) {
            t.addEventListener('click', function () { show(i ? 'overview' : 'papers'); });
            t.addEventListener('keydown', function (e) {
                if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') { e.preventDefault(); show(current === 'papers' ? 'overview' : 'papers', true); }
            });
        });
        /* ?view=overview opens the charts; a #year-... link always means the list */
        if (/[?&]view=overview\b/.test(location.search) && !/^#year-|^#awards$/.test(location.hash)) show('overview');
    }

    /* Tag a rendered entry with its lab members and topics, for the author and topic filters */
    function withMembers(html, rec) {
        return html.replace('<article ', '<article data-members="' + UI.esc((rec.members || []).join(' ')) + '"' +
            ' data-topics="' + UI.esc((rec.topicKeys || []).join(' ')) + '" ');
    }

    function hasToken(list, token) { return (' ' + (list || '') + ' ').indexOf(' ' + token + ' ') !== -1; }

    function wireFilters(el) {
        var buttons = el.querySelectorAll('[data-filter-type]');
        var yearSel = el.querySelector('[data-filter-year]');
        var authorSel = el.querySelector('[data-filter-author]');
        var topicSel = el.querySelector('[data-filter-topic]');
        var countEl = el.querySelector('.filter-count');
        var entries = el.querySelectorAll('.entry[data-type]');
        var groups = el.querySelectorAll('.entry-group');
        var state = { type: 'all', year: 'all', author: 'all', topic: 'all' };
        var listeners = [];

        function apply() {
            var nPubs = 0, nAwards = 0;
            entries.forEach(function (it) {
                var t = it.getAttribute('data-type');
                var show = (state.type === 'all' || t === state.type) &&
                    (state.year === 'all' || it.getAttribute('data-year') === state.year) &&
                    (state.author === 'all' || hasToken(it.getAttribute('data-members'), state.author)) &&
                    (state.topic === 'all' || hasToken(it.getAttribute('data-topics'), state.topic));
                it.classList.toggle('is-hidden', !show);
                if (show) { if (t === 'award') nAwards++; else nPubs++; }
            });
            groups.forEach(function (gr) {
                var any = !!gr.querySelector('.entry:not(.is-hidden)');
                gr.classList.toggle('is-hidden', !any);
                var link = el.querySelector('.jump-nav a[data-jump="' + gr.getAttribute('data-group') + '"]');
                if (link) link.parentNode.classList.toggle('is-hidden', !any);
            });
            var parts = [];
            if (nPubs || !nAwards) parts.push(nPubs + (nPubs === 1 ? ' publication' : ' publications'));
            if (nAwards) parts.push(nAwards + (nAwards === 1 ? ' award' : ' awards'));
            if (countEl) countEl.textContent = parts.join(' · ');
            listeners.forEach(function (fn) { fn(state); });
        }

        buttons.forEach(function (btn) {
            btn.addEventListener('click', function () {
                state.type = btn.getAttribute('data-filter-type');
                buttons.forEach(function (b) { b.setAttribute('aria-pressed', String(b === btn)); });
                apply();
            });
        });

        /* Author, topic and year live in the URL (?author=van-thong-huynh&topic=affective-computing&year=2023),
           so a profile or a message can link to a filtered list */
        var urlSelects = { author: authorSel, topic: topicSel, year: yearSel };
        function setFromUrl(name, value) {
            var sel = urlSelects[name];
            if (!sel) return;
            sel.value = value;
            state[name] = sel.value || 'all';
            if (sel.value !== value) sel.value = 'all';
            try {
                var url = new URL(location.href);
                if (state[name] === 'all') url.searchParams.delete(name); else url.searchParams.set(name, state[name]);
                history.replaceState(null, '', url);
            } catch (e) { /* the filter still works without the URL update */ }
        }
        Object.keys(urlSelects).forEach(function (name) {
            var sel = urlSelects[name];
            if (!sel) return;
            var wanted = decodeURIComponent((new RegExp('[?&]' + name + '=([^&#]+)').exec(location.search) || [])[1] || '');
            for (var i = 0; wanted && i < sel.options.length; i++) {
                if (sel.options[i].value === wanted) { sel.value = state[name] = wanted; break; }
            }
            sel.addEventListener('change', function () { setFromUrl(name, sel.value); apply(); });
        });

        /* Scroll-spy: highlight the jump link for the group in view */
        if ('IntersectionObserver' in window) {
            var links = el.querySelectorAll('.jump-nav a[data-jump]');
            var spy = new IntersectionObserver(function (es) {
                es.forEach(function (e) {
                    if (!e.isIntersecting) return;
                    var key = e.target.getAttribute('data-group');
                    links.forEach(function (a) { a.classList.toggle('is-active', a.getAttribute('data-jump') === key); });
                });
            }, { rootMargin: '-15% 0px -75% 0px' });
            groups.forEach(function (gr) { spy.observe(gr); });
        }
        apply();

        /* Controller for the overview charts: read state, set a filter, follow changes */
        return {
            state: state,
            onChange: function (fn) { listeners.push(fn); },
            set: function (key, value) {
                if (key === 'year' || key === 'author' || key === 'topic') setFromUrl(key, value);
                else if (key === 'type') {
                    state.type = value;
                    buttons.forEach(function (b) { b.setAttribute('aria-pressed', String(b.getAttribute('data-filter-type') === value)); });
                }
                apply();
            }
        };
    }

    /* ── Join us ────────────────────────────────────────── */
    function join() {
        var el = $('join-content');
        if (!el) return;
        Content.load('join').then(function (sections) {
            if (!sections) return fail(el, 'this page');
            el.innerHTML = sections.map(function (s) {
                var body;
                if (/apply/i.test(s.name)) {
                    body = '<ol class="steps">' + s.entries.map(function (e) {
                        return '<li class="steps__item"><h3>' + UI.esc(e.head.join(' | ')) + '</h3><p>' + UI.inline(e.text) + '</p></li>';
                    }).join('') + '</ol>';
                } else if (/faq|question/i.test(s.name)) {
                    body = '<div class="faq">' + s.entries.map(function (e) {
                        return '<details class="faq__item"><summary>' + UI.esc(e.head.join(' | ')) + '</summary><p>' + UI.inline(e.text) + '</p></details>';
                    }).join('') + '</div>';
                } else {
                    body = '<div class="card-grid card-grid--two">' + s.entries.map(function (e) {
                        var f = e.fields;
                        return '<article class="card card--text"><h3>' + UI.esc(e.head.join(' | ')) + '</h3><p>' + UI.inline(e.text) + '</p>' +
                            (f['for'] ? '<p class="meta-line"><span class="meta-label">For</span>' + UI.inline(f['for']) + '</p>' : '') +
                            (f.lead ? '<p class="meta-line"><span class="meta-label">Lead</span>' + UI.inline(f.lead) + '</p>' : '') +
                            (f.link ? '<div class="tag-row">' + UI.button('Learn more', f.link) + '</div>' : '') +
                            '</article>';
                    }).join('') + '</div>';
                }
                return '<section class="section fade-in" id="' + Content.slug(s.name) + '">' + UI.sectionLabel(s.name) + body + '</section>';
            }).join('');
            done(el);
            jumpToHash();
        });
    }

    /* ── Member profile: publications + awards by alias ── */
    function profile(id) {
        var pubsEl = $('profile-publications'), awardsEl = $('profile-awards');
        Promise.all([Content.people(), Content.publications(), Content.awards()]).then(function (r) {
            var everyone = r[0] || [], pubs = r[1] || [], awards = r[2] || [];
            var me = everyone.filter(function (p) { return p.id === id; })[0];
            var patterns = UI.aliasPatterns(everyone);
            var mine = me ? UI.aliasPatterns([me]) : [];

            if (pubsEl) {
                var list = pubs.filter(function (p) { return involves(p.authors, mine); });
                if (!list.length) { pubsEl.innerHTML = UI.note('No publications listed yet.'); }
                else {
                    var g = groupByYear(list);
                    /* Recent years first (at least ~8 papers); older years behind "Show all" */
                    var shown = 0, cut = g.years.length;
                    for (var yi = 0; yi < g.years.length; yi++) {
                        if (shown >= 8) { cut = yi; break; }
                        shown += g.groups[g.years[yi]].length;
                    }
                    var group = function (y) {
                        return '<section class="entry-group"><h3 class="entry-group__title">' + UI.esc(y) + '</h3><div class="entry-list">' +
                            g.groups[y].map(function (p) { return UI.pub(p, { patterns: patterns }); }).join('') + '</div></section>';
                    };
                    var rest = g.years.slice(cut);
                    pubsEl.innerHTML = '<p class="filter-count">' + list.length + ' publications</p>' +
                        g.years.slice(0, cut).map(group).join('') +
                        (rest.length ? '<div id="profile-older" hidden>' + rest.map(group).join('') + '</div>' +
                            '<button type="button" class="btn btn-secondary profile-more" aria-expanded="false" aria-controls="profile-older">' +
                            'Show all ' + list.length + ' publications</button>' : '');
                    var more = pubsEl.querySelector('.profile-more');
                    if (more) more.addEventListener('click', function () {
                        var older = $('profile-older');
                        older.hidden = false;
                        more.remove();
                        var first = older.querySelector('.entry-group__title');
                        if (first) { first.setAttribute('tabindex', '-1'); first.focus(); }
                    });
                }
            }
            /* "At a glance" charts, inserted after the profile header so every profile page gets them */
            if (me && window.Viz) {
                var prep = prepare(pubs.slice(), awards.slice(), everyone);
                var entry = prep.authors.filter(function (a) { return a.person === me; })[0];
                var header = document.querySelector('main .about');
                if (entry && header) {
                    var sec = document.createElement('section');
                    sec.className = 'section';
                    sec.innerHTML = '<h2 class="section-label">At a glance</h2><div id="profile-glance"></div>';
                    header.insertAdjacentElement('afterend', sec);
                    try { Viz.profileGlance($('profile-glance'), prep, entry); }
                    catch (err) { console.error('Viz: profile charts failed', err); sec.remove(); }
                }
            }
            if (awardsEl) {
                var won = awards.filter(function (a) { return involves(a.team, mine); }).sort(byNewest);
                if (won.length) awardsEl.innerHTML = '<div class="entry-list">' + won.map(function (a) { return UI.award(a, { patterns: patterns }); }).join('') + '</div>';
                else hideSection(awardsEl);
            }
        });
    }

    var RENDERERS = { home: home, research: research, people: people, publications: publications, join: join };

    function run() {
        var body = document.body;
        var person = body.getAttribute('data-person');
        if (person) return profile(person);
        var fn = RENDERERS[body.getAttribute('data-page')];
        if (fn) fn();
    }

    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', run);
    else run();

    return RENDERERS;
})();
