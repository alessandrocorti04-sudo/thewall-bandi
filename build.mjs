// THE WALL — Bandi d'arte
// Genera il sito statico dal database Notion "Open call artisti — THE WALL".
// Uso:  node build.mjs            (legge Notion se c'è NOTION_TOKEN, altrimenti data/bandi.json)
// Env:  NOTION_TOKEN, SITE_URL, PREVIEW=1 (link con index.html espliciti), TODAY=YYYY-MM-DD (test)

import { readFile, writeFile, mkdir, rm, copyFile } from 'node:fs/promises';
import path from 'node:path';

const ROOT = path.dirname(new URL(import.meta.url).pathname);
const OUT = path.join(ROOT, 'dist');
const cfg = JSON.parse(await readFile(path.join(ROOT, 'site.config.json'), 'utf8'));
const SITE = (process.env.SITE_URL || cfg.siteUrl).replace(/\/$/, '');
const PREVIEW = process.env.PREVIEW === '1';
const TZ = cfg.timezone || 'Europe/Rome';
const TODAY = process.env.TODAY || new Intl.DateTimeFormat('en-CA', { timeZone: TZ }).format(new Date());

// ---------------------------------------------------------------- categorie

const TIPI = [
  { key: 'Premio e concorso', slug: 'premi-e-concorsi', label: 'Premi e concorsi', h1: "Premi e concorsi d'arte aperti", intro: "Concorsi con premi in denaro, mostre per i vincitori o acquisizione dell'opera." },
  { key: 'Residenza', slug: 'residenze-artistiche', label: 'Residenze', h1: 'Residenze artistiche aperte', intro: 'Periodi di lavoro in un altro luogo, spesso con studio, alloggio e una borsa.' },
  { key: 'Commissione e arte pubblica', slug: 'arte-pubblica', label: 'Arte pubblica', h1: 'Commissioni e bandi di arte pubblica', intro: "Opere su commissione per spazi pubblici, teatri e città, con fee e produzione pagate." },
  { key: 'Mostra e festival', slug: 'mostre-e-festival', label: 'Mostre e festival', h1: 'Call per mostre e festival', intro: 'Selezioni per esporre, presentare o andare in scena in festival e rassegne.' },
  { key: 'Borsa e grant', slug: 'borse-e-grant', label: 'Borse e grant', h1: 'Borse e grant per artisti', intro: 'Contributi in denaro per sostenere la pratica o un progetto.' },
  { key: 'Studio e spazi', slug: 'studi-e-spazi', label: 'Studi e spazi', h1: 'Studi e spazi per artisti', intro: 'Assegnazioni di studi e spazi di lavoro.' },
];
const DISCIPLINE = [
  { key: 'Visual art', slug: 'pittura-e-arti-visive', label: 'Visual art', h1: 'Bandi di pittura, fotografia e arti visive' },
  { key: 'Street art', slug: 'street-art', label: 'Street art', h1: 'Bandi di street art e muralismo' },
  { key: 'Fumetto e pop art', slug: 'fumetto-e-illustrazione', label: 'Fumetto e pop art', h1: 'Bandi di fumetto, illustrazione e pop art' },
  { key: 'Scultura', slug: 'scultura', label: 'Scultura', h1: 'Bandi di scultura e installazione' },
  { key: 'Audio e sound art', slug: 'sound-art', label: 'Sound art', h1: 'Bandi di sound art e musica' },
  { key: 'Performance', slug: 'performance-danza-teatro', label: 'Performance', h1: 'Bandi per performance, danza e teatro' },
  { key: 'Digitale e new media', slug: 'arte-digitale', label: 'Arte digitale', h1: 'Bandi di arte digitale e new media' },
];
const OFFRE_LABEL = { 'Denaro': 'Denaro', 'Mostra': 'Mostra', 'Residenza': 'Residenza', 'Produzione coperta': 'Produzione pagata', 'Viaggio e alloggio': 'Viaggio e alloggio', 'Visibilita': 'Visibilità' };
const SPECIALI = [
  { slug: 'bandi-gratuiti', label: 'Gratuiti', h1: "Bandi d'arte gratuiti", intro: 'Nessuna quota di iscrizione.', test: b => b.quota === 0 },
  { slug: 'bandi-italia', label: 'In Italia', h1: "Bandi d'arte in Italia", intro: 'Promossi da enti italiani o con sede in Italia.', test: b => b.ambito === 'Italia' },
  { slug: 'bandi-internazionali', label: 'Internazionali', h1: 'Open call internazionali aperte agli artisti italiani', intro: 'Bandi esteri a cui si può candidare chi vive in Italia.', test: b => b.ambito === 'Internazionale' },
  { slug: 'giovani-artisti', label: 'Giovani artisti', h1: 'Bandi per giovani artisti under 30, 35 e 40', intro: 'Bandi con un limite di età.', test: b => b.eta && b.eta !== 'Nessun limite' },
  { slug: 'in-scadenza', label: 'In scadenza', h1: "Bandi d'arte in scadenza nei prossimi 14 giorni", intro: 'Da preparare subito.', test: b => b.giorni !== null && b.giorni <= 14 },
];

// ---------------------------------------------------------------- dati

async function fromNotion(token) {
  const props = p => p.properties;
  const txt = a => (a || []).map(t => t.plain_text).join('').trim();
  const rows = [];
  let cursor;
  let mode = 'datasource';
  for (;;) {
    const body = JSON.stringify({ page_size: 100, ...(cursor ? { start_cursor: cursor } : {}) });
    let res;
    if (mode === 'datasource') {
      res = await fetch(`https://api.notion.com/v1/data_sources/${cfg.notionDataSourceId}/query`, {
        method: 'POST', body,
        headers: { Authorization: `Bearer ${token}`, 'Notion-Version': '2025-09-03', 'Content-Type': 'application/json' },
      });
      if (!res.ok && !cursor) { mode = 'database'; continue; }
    } else {
      res = await fetch(`https://api.notion.com/v1/databases/${cfg.notionDatabaseId}/query`, {
        method: 'POST', body,
        headers: { Authorization: `Bearer ${token}`, 'Notion-Version': '2022-06-28', 'Content-Type': 'application/json' },
      });
    }
    if (!res.ok) throw new Error(`Notion ${res.status}: ${await res.text()}`);
    const json = await res.json();
    for (const page of json.results) {
      if (page.in_trash || page.archived) continue;
      const p = props(page);
      rows.push({
        id: page.id.replace(/-/g, ''),
        titolo: txt(p['Titolo']?.title),
        ente: txt(p['Ente']?.rich_text),
        ambito: p['Ambito']?.select?.name || null,
        discipline: (p['Disciplina']?.multi_select || []).map(o => o.name),
        scadenza: p['Scadenza']?.date?.start?.slice(0, 10) || null,
        quota: typeof p['Quota di iscrizione']?.number === 'number' ? p['Quota di iscrizione'].number : null,
        premio: txt(p['Cosa si ottiene']?.rich_text),
        chi: txt(p['Chi puo partecipare']?.rich_text),
        link: p['Link']?.url || null,
        stato: p['Stato']?.status?.name || p['Stato']?.select?.name || null,
        tipo: p['Tipo']?.select?.name || null,
        offre: (p['Cosa offre']?.multi_select || []).map(o => o.name),
        eta: p['Limite di eta']?.select?.name || null,
        segnalata: (p['Segnalata il']?.created_time || page.created_time || '').slice(0, 10),
      });
    }
    if (!json.has_more) break;
    cursor = json.next_cursor;
  }
  return rows;
}

async function loadBandi() {
  const token = process.env.NOTION_TOKEN;
  if (token) {
    const rows = await fromNotion(token);
    if (!rows.length) throw new Error('Notion ha restituito 0 bandi: build interrotta per non pubblicare un sito vuoto.');
    await writeFile(path.join(ROOT, 'data', 'bandi.json'), JSON.stringify(rows, null, 2));
    console.log(`Notion: ${rows.length} bandi letti`);
    return rows;
  }
  console.log('NOTION_TOKEN assente: uso data/bandi.json');
  return JSON.parse(await readFile(path.join(ROOT, 'data', 'bandi.json'), 'utf8'));
}

// ---------------------------------------------------------------- utilità

const esc = s => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const slugify = s => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
  .replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
function slugFor(b) {
  let s = slugify(b.titolo);
  if (s.length > 64) s = s.slice(0, 64).replace(/-[^-]*$/, '');
  return `${s}-${b.id.slice(-6)}`;
}
const dayMs = 86400000;
const daysBetween = (a, b) => Math.round((Date.parse(b + 'T00:00:00Z') - Date.parse(a + 'T00:00:00Z')) / dayMs);
const fmtDate = (iso, opts = { day: 'numeric', month: 'long', year: 'numeric' }) =>
  new Intl.DateTimeFormat('it-IT', { ...opts, timeZone: 'UTC' }).format(new Date(iso + 'T00:00:00Z'));
const fmtShort = iso => fmtDate(iso, { day: 'numeric', month: 'short' });
const quotaLabel = q => q === null || q === undefined ? 'Quota n.d.' : q === 0 ? 'Gratis' : `€${String(q).replace('.', ',')}`;
const cut = (s, n) => s.length <= n ? s : s.slice(0, n).replace(/\s+\S*$/, '') + '…';

// link relativi: funzionano su dominio, sottocartella GitHub Pages e anteprima
function href(fromDepth, target) {
  const up = '../'.repeat(fromDepth);
  if (target === '') return up + (PREVIEW ? 'index.html' : (up ? '' : './'));
  if (/\.[a-z]+$/.test(target)) return up + target;
  return up + target + '/' + (PREVIEW ? 'index.html' : '');
}
const abs = target => `${SITE}/${target ? target + '/' : ''}`;

// ---------------------------------------------------------------- template

const BRAND_SVG = `<svg class="cube" viewBox="0 0 32 32" aria-hidden="true"><path d="M16 2 29 9.5v13L16 30 3 22.5v-13Z" fill="var(--accent)"/><path d="M16 2 29 9.5 16 17 3 9.5Z" fill="var(--accent-hi)"/><path d="M16 17v13L3 22.5v-13Z" fill="var(--accent-lo)"/></svg>`;

function layout({ depth, title, description, canonical, body, jsonld = [], noindex = false, active = '' }) {
  const nav = [
    ['', 'Tutti i bandi'],
    ['in-scadenza', 'In scadenza'],
    ['bandi-gratuiti', 'Gratuiti'],
  ];
  return `<!doctype html>
<html lang="it">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>${esc(title)}</title>
<meta name="claude:viewport-fit-sides" content="cover">
<meta name="description" content="${esc(description)}">
${noindex ? '<meta name="robots" content="noindex, follow">' : ''}
${cfg.googleVerification ? `<meta name="google-site-verification" content="${esc(cfg.googleVerification)}">` : ''}
<link rel="canonical" href="${esc(canonical)}">
<meta property="og:type" content="website">
<meta property="og:site_name" content="THE WALL">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(description)}">
<meta property="og:url" content="${esc(canonical)}">
<meta property="og:locale" content="it_IT">
<link rel="icon" href="${href(depth, 'favicon.svg')}" type="image/svg+xml">
<link rel="alternate" type="application/rss+xml" title="Nuovi bandi d'arte — THE WALL" href="${href(depth, 'feed.xml')}">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Inter:wght@300;400;600&family=Plus+Jakarta+Sans:wght@700;800&display=swap">
<link rel="stylesheet" href="${href(depth, 'assets/style.css')}">
${jsonld.map(j => `<script type="application/ld+json">${JSON.stringify(j).replace(/</g, '\\u003c')}</script>`).join('\n')}
</head>
<body>
<a class="skip" href="#contenuto">Vai ai bandi</a>
<header class="site-head">
  <nav class="nav" aria-label="Principale">
    <a class="brand" href="${href(depth, '')}">${BRAND_SVG}<span>THE WALL</span><em>Bandi</em></a>
    <div class="nav-links">
      ${nav.map(([t, l]) => `<a href="${href(depth, t)}"${active === t ? ' aria-current="page"' : ''}>${l}</a>`).join('')}
    </div>
    <a class="nav-cta" href="${href(depth, '')}#pubblica">Pubblica una call</a>
  </nav>
</header>
<main id="contenuto">
${body}
</main>
${footer(depth)}
<script src="${href(depth, 'assets/app.js')}" defer></script>
</body>
</html>`;
}

function footer(depth) {
  const col = (title, items) => `<div><h2>${title}</h2><ul>${items.map(([s, l]) => `<li><a href="${href(depth, s)}">${esc(l)}</a></li>`).join('')}</ul></div>`;
  return `<footer class="site-foot">
  <div class="foot-grid">
    <div class="foot-about">
      <a class="brand" href="${href(depth, '')}">${BRAND_SVG}<span>THE WALL</span></a>
      <p>Il muro dove le opportunità per artisti si attaccano ogni giorno. Leave your mark.</p>
      <p class="foot-meta">Aggiornato il ${fmtDate(TODAY)}. Le informazioni sono riassunte dai bandi ufficiali: prima di candidarti controlla sempre requisiti e scadenze sul sito dell'ente.</p>
    </div>
    ${col('Per tipo', TIPI.map(t => [t.slug, t.label]))}
    ${col('Per disciplina', DISCIPLINE.map(d => [d.slug, d.label]))}
    ${col('Filtri rapidi', [...SPECIALI.map(s => [s.slug, s.label]), ['bandi-scaduti', 'Archivio scaduti']])}
  </div>
  <p class="foot-legal">© ${TODAY.slice(0, 4)} THE WALL · <a href="${href(depth, 'feed.xml')}">Feed RSS</a> · <a href="${href(depth, 'bandi.json')}">Dati aperti (JSON)</a></p>
</footer>`;
}

function countdown(b) {
  if (b.giorni === null) return `<span class="count"><b>—</b><small>senza data</small></span>`;
  if (b.giorni < 0) return `<span class="count is-closed"><b>chiuso</b><small>${fmtShort(b.scadenza)}</small></span>`;
  if (b.giorni === 0) return `<span class="count is-urgent"><b>oggi</b><small>ultimo giorno</small></span>`;
  return `<span class="count${b.giorni <= cfg.urgentDays ? ' is-urgent' : ''}"><b>${b.giorni}</b><small>${b.giorni === 1 ? 'giorno' : 'giorni'} · ${fmtShort(b.scadenza)}</small></span>`;
}

function brick(b, depth) {
  const text = [b.titolo, b.ente, ...b.discipline, b.tipo, b.premio].join(' ').toLowerCase();
  const offre = b.offre.slice(0, 3).map(o => `<span class="tag">${esc(OFFRE_LABEL[o] || o)}</span>`).join('');
  return `<a class="brick" href="${href(depth, 'bando/' + b.slug)}"
  data-tipo="${esc(b.tipo || '')}" data-disc="${esc(b.discipline.join('|'))}" data-gratis="${b.quota === 0 ? 1 : 0}"
  data-ambito="${esc(b.ambito || '')}" data-giovani="${b.eta && b.eta !== 'Nessun limite' ? 1 : 0}"
  data-scad="${b.scadenza || '9999-12-31'}" data-added="${b.segnalata || ''}" data-text="${esc(text)}">
  <span class="brick-top"><span class="kicker">${esc(b.tipo || 'Open call')}</span>${countdown(b)}</span>
  <span class="brick-title">${esc(b.titolo)}</span>
  <span class="brick-ente">${esc(cut(b.ente, 90))}</span>
  <span class="brick-foot">
    <span class="tag tag-strong">${quotaLabel(b.quota)}</span>
    <span class="tag">${b.ambito === 'Italia' ? 'Italia' : 'Internazionale'}</span>
    ${b.eta && b.eta !== 'Nessun limite' ? `<span class="tag">${esc(b.eta)}</span>` : ''}
    ${offre}
  </span>
</a>`;
}

function filters(list, { tipo = true, disc = true } = {}) {
  const present = (key, vals) => vals.filter(v => list.some(b => key === 'tipo' ? b.tipo === v.key : b.discipline.includes(v.key)));
  const group = (name, label, vals, attr) => `<div class="fgroup" role="group" aria-label="${label}">
    <span class="flabel">${label}</span>
    <button type="button" class="chip" data-f="${attr}" data-v="" aria-pressed="true">Tutti</button>
    ${vals.map(v => `<button type="button" class="chip" data-f="${attr}" data-v="${esc(v.key)}" aria-pressed="false">${esc(v.label)}</button>`).join('')}
  </div>`;
  return `<div class="filters" data-filters>
  <div class="frow">
    <label class="search" for="q"><span class="sr">Cerca un bando</span>
      <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg>
      <input id="q" type="search" placeholder="Cerca: murales, fotografia, Parigi, residenza…" autocomplete="off">
    </label>
    <div class="toggles">
      <button type="button" class="chip toggle" data-t="gratis" aria-pressed="false">Gratis</button>
      <button type="button" class="chip toggle" data-t="italia" aria-pressed="false">In Italia</button>
      <button type="button" class="chip toggle" data-t="giovani" aria-pressed="false">Con limite d'età</button>
    </div>
    <label class="sort" for="ordina">Ordina
      <select id="ordina"><option value="scad">Scadenza più vicina</option><option value="added">Ultimi aggiunti</option></select>
    </label>
  </div>
  ${tipo ? group('tipo', 'Tipo', present('tipo', TIPI), 'tipo') : ''}
  ${disc ? group('disc', 'Disciplina', present('disc', DISCIPLINE), 'disc') : ''}
</div>`;
}

function wall(list, depth, opts) {
  return `${filters(list, opts)}
<p class="result" aria-live="polite"><span data-count>${list.length}</span> <span data-count-label>${list.length === 1 ? 'bando aperto' : 'bandi aperti'}</span></p>
<div class="wall" data-wall>
${list.map(b => brick(b, depth)).join('\n')}
</div>
<div class="empty" data-empty hidden>
  <p><strong>Nessun bando con questi filtri.</strong> Togli un filtro oppure cerca con un'altra parola.</p>
  <button type="button" class="btn btn-ghost" data-reset>Mostra tutti i bandi</button>
</div>`;
}

// ---------------------------------------------------------------- pagine

function homePage(open, all) {
  const urgent = open.filter(b => b.giorni !== null && b.giorni <= cfg.urgentDays);
  const gratis = open.filter(b => b.quota === 0).length;
  const tipiCount = TIPI.map(t => ({ ...t, n: open.filter(b => b.tipo === t.key).length }));
  const row1 = tipiCount.slice(0, 3), row2 = tipiCount.slice(3);
  const mini = r => r.map(t => `<a class="mini" href="${href(0, t.slug)}"><b>${t.n}</b><span>${esc(t.label)}</span></a>`).join('');
  const half = '<span class="half" aria-hidden="true"></span>';
  const body = `
<section class="hero">
  <div class="hero-copy">
    <p class="eyebrow"><span class="dot" aria-hidden="true"></span>Aggiornato ${fmtDate(TODAY, { weekday: 'long', day: 'numeric', month: 'long' })}</p>
    <h1>Bandi d'arte aperti, attaccati al muro ogni giorno.</h1>
    <p class="lede">Open call, premi, residenze e commissioni per artisti. Ogni bando è controllato sulla pagina ufficiale e riassunto in quello che conta: scadenza, costo, cosa si vince, chi può partecipare.</p>
    <p class="stats"><b>${open.length}</b> aperti · <b>${gratis}</b> gratuiti · <b>${urgent.length}</b> scadono entro ${cfg.urgentDays} giorni</p>
  </div>
  <div class="mini-wall" aria-label="Bandi aperti per tipo">
    ${mini(row1)}${half}${half}${mini(row2)}
  </div>
</section>

${urgent.length ? `<section class="band band-urgent" aria-labelledby="urgenti">
  <div class="band-head"><h2 id="urgenti">Scadono entro ${cfg.urgentDays} giorni</h2><a href="${href(0, 'in-scadenza')}">Tutti quelli in scadenza →</a></div>
  <div class="strip">${urgent.map(b => brick(b, 0)).join('\n')}</div>
</section>` : ''}

<section class="band" aria-labelledby="muro">
  <div class="band-head"><h2 id="muro">Il muro</h2></div>
  ${wall(open, 0)}
</section>

<section class="band band-split" id="pubblica" aria-labelledby="pubblica-t">
  <div>
    <p class="eyebrow">Per enti, gallerie e curatori</p>
    <h2 id="pubblica-t">Metti la tua call sul muro.</h2>
    <p>Hai un bando, un premio o una residenza? Mandaci il link alla pagina ufficiale: dopo una verifica lo pubblichiamo gratis e arriva agli artisti che cercano proprio quello.</p>
    ${cfg.email
      ? `<p class="contact"><span>Scrivi a</span> <a class="btn" href="mailto:${esc(cfg.email)}?subject=${encodeURIComponent('Call da pubblicare su THE WALL')}">${esc(cfg.email)}</a></p>`
      : `<p class="contact"><span class="btn btn-ghost" aria-disabled="true">Contatto in arrivo</span></p>`}
  </div>
  <div class="rules">
    <h3>Cosa non mettiamo sul muro</h3>
    <ul>
      <li>Call il cui unico premio è una mostra online o un catalogo a pagamento.</li>
      <li>Quote sopra i 50 euro senza premio in denaro, mostra fisica o residenza vera.</li>
      <li>Concorsi che chiedono di cedere i diritti o la proprietà dell'opera per partecipare.</li>
      <li>Bandi senza un ente riconoscibile dietro.</li>
    </ul>
  </div>
</section>`;
  return layout({
    depth: 0,
    title: `Bandi d'arte aperti oggi: open call, premi e residenze per artisti | THE WALL`,
    description: `${open.length} bandi d'arte aperti: concorsi, residenze artistiche, arte pubblica e borse per artisti in Italia e all'estero. Verificati e aggiornati ogni giorno.`,
    canonical: abs(''),
    active: '',
    body,
    jsonld: [
      { '@context': 'https://schema.org', '@type': 'WebSite', name: 'THE WALL — Bandi d\'arte', url: abs(''), inLanguage: 'it-IT' },
      { '@context': 'https://schema.org', '@type': 'ItemList', name: "Bandi d'arte aperti", numberOfItems: open.length,
        itemListElement: open.slice(0, 50).map((b, i) => ({ '@type': 'ListItem', position: i + 1, url: abs('bando/' + b.slug), name: b.titolo })) },
    ],
  });
}

function categoryPage({ slug, h1, intro, label }, list, opts, allOpen) {
  const others = [...TIPI, ...SPECIALI].filter(c => c.slug !== slug);
  const body = `
<section class="hero hero-compact">
  <nav class="crumbs" aria-label="Percorso"><a href="${href(1, '')}">Bandi</a><span aria-hidden="true">/</span><span>${esc(label)}</span></nav>
  <h1>${esc(h1)}</h1>
  <p class="lede">${esc(intro)} ${list.length ? `Oggi sul muro ce ne sono ${list.length}, ordinati per scadenza.` : 'Oggi non ce ne sono di aperti: torna domani, il muro si aggiorna ogni mattina.'}</p>
</section>
<section class="band">
  ${list.length ? wall(list, 1, opts) : `<div class="empty"><p>Nel frattempo guarda <a href="${href(1, '')}">tutti i ${allOpen.length} bandi aperti</a>.</p></div>`}
</section>
<section class="band">
  <div class="band-head"><h2>Altre bacheche</h2></div>
  <div class="links">${others.map(c => `<a class="chip" href="${href(1, c.slug)}">${esc(c.label)}</a>`).join('')}${DISCIPLINE.filter(d => d.slug !== slug).map(d => `<a class="chip" href="${href(1, d.slug)}">${esc(d.label)}</a>`).join('')}</div>
</section>`;
  return layout({
    depth: 1, title: `${h1} — ${TODAY.slice(0, 4)} | THE WALL`,
    description: `${h1}: ${list.length} bandi aperti oggi. ${intro} Scadenze, quote e requisiti verificati sulla pagina ufficiale.`,
    canonical: abs(slug), active: slug, body, noindex: list.length === 0,
    jsonld: [{ '@context': 'https://schema.org', '@type': 'BreadcrumbList', itemListElement: [
      { '@type': 'ListItem', position: 1, name: 'Bandi', item: abs('') },
      { '@type': 'ListItem', position: 2, name: label, item: abs(slug) }] }],
  });
}

function bandoPage(b, open) {
  const tipo = TIPI.find(t => t.key === b.tipo);
  const closed = b.giorni !== null && b.giorni < 0;
  const similar = open.filter(o => o.id !== b.id)
    .map(o => ({ o, s: (o.tipo === b.tipo ? 2 : 0) + o.discipline.filter(d => b.discipline.includes(d)).length }))
    .filter(x => x.s > 0).sort((a, c) => c.s - a.s || a.o.giorni - c.o.giorni).slice(0, 3).map(x => x.o);
  const fact = (k, v, cls = '') => `<div class="fact${cls}"><dt>${k}</dt><dd>${v}</dd></div>`;
  const discLinks = b.discipline.map(d => { const x = DISCIPLINE.find(z => z.key === d); return x ? `<a class="chip" href="${href(2, x.slug)}">${esc(x.label)}</a>` : ''; }).join('');
  const body = `
<article class="bando">
  <nav class="crumbs" aria-label="Percorso"><a href="${href(2, '')}">Bandi</a><span aria-hidden="true">/</span>${tipo ? `<a href="${href(2, tipo.slug)}">${esc(tipo.label)}</a>` : '<span>Open call</span>'}</nav>
  ${closed ? `<p class="closed-banner">Questo bando è chiuso dal ${fmtDate(b.scadenza)}. Sotto trovi quelli simili ancora aperti.</p>` : ''}
  <header class="bando-head">
    <p class="kicker">${esc(b.tipo || 'Open call')} · ${b.ambito === 'Italia' ? 'Italia' : 'Internazionale'}</p>
    <h1>${esc(b.titolo)}</h1>
    <p class="ente">${esc(b.ente)}</p>
  </header>
  <div class="bando-grid">
    <div class="bando-body">
      <section><h2>Cosa si ottiene</h2><p>${esc(b.premio)}</p></section>
      <section><h2>Chi può partecipare</h2><p>${esc(b.chi)}</p></section>
      ${discLinks ? `<section><h2>Discipline</h2><div class="links">${discLinks}</div></section>` : ''}
    </div>
    <aside class="facts" aria-label="In breve">
      <div class="facts-count">${countdown(b)}</div>
      <dl>
        ${fact('Scadenza', b.scadenza ? fmtDate(b.scadenza) : 'Non indicata')}
        ${fact('Quota', b.quota === 0 ? 'Gratuita' : b.quota == null ? 'Non indicata' : `${quotaLabel(b.quota)} circa`)}
        ${fact('Età', esc(b.eta || 'Non indicata'))}
        ${b.offre.length ? fact('Offre', b.offre.map(o => esc(OFFRE_LABEL[o] || o)).join(', ')) : ''}
      </dl>
      ${b.link ? `<a class="btn btn-official" href="${esc(b.link)}" target="_blank" rel="noopener nofollow">Vai al bando ufficiale <span aria-hidden="true">↗</span></a>` : ''}
      <p class="fine">Riassunto da THE WALL. Requisiti, quote in valuta estera e scadenze vanno sempre confermati sul sito dell'ente.</p>
    </aside>
  </div>
</article>
${similar.length ? `<section class="band"><div class="band-head"><h2>Bandi simili ancora aperti</h2></div><div class="wall wall-3">${similar.map(o => brick(o, 2)).join('\n')}</div></section>` : ''}`;
  const desc = `${b.tipo || 'Open call'} ${b.ambito === 'Italia' ? 'in Italia' : 'internazionale'} · scadenza ${b.scadenza ? fmtDate(b.scadenza) : 'n.d.'} · ${b.quota === 0 ? 'gratuito' : 'quota ' + quotaLabel(b.quota)}. ${cut(b.premio, 110)}`;
  return layout({
    depth: 2,
    title: `${cut(b.titolo, 70)} — scadenza ${b.scadenza ? fmtDate(b.scadenza) : 'n.d.'} | THE WALL`,
    description: desc, canonical: abs('bando/' + b.slug),
    noindex: closed && daysBetween(b.scadenza, TODAY) > 30,
    body,
    jsonld: [{ '@context': 'https://schema.org', '@type': 'BreadcrumbList', itemListElement: [
      { '@type': 'ListItem', position: 1, name: 'Bandi', item: abs('') },
      ...(tipo ? [{ '@type': 'ListItem', position: 2, name: tipo.label, item: abs(tipo.slug) }] : []),
      { '@type': 'ListItem', position: tipo ? 3 : 2, name: b.titolo, item: abs('bando/' + b.slug) }] }],
  });
}

function archivePage(closed) {
  const body = `
<section class="hero hero-compact">
  <nav class="crumbs" aria-label="Percorso"><a href="${href(1, '')}">Bandi</a><span aria-hidden="true">/</span><span>Archivio</span></nav>
  <h1>Bandi d'arte scaduti</h1>
  <p class="lede">Molti tornano ogni anno con date simili: segnati quelli che ti interessano per la prossima edizione.</p>
</section>
<section class="band"><div class="wall">${closed.map(b => brick(b, 1)).join('\n')}</div></section>`;
  return layout({ depth: 1, title: "Archivio bandi d'arte scaduti | THE WALL", description: "Archivio delle open call per artisti chiuse di recente, utile per prepararsi alle prossime edizioni.", canonical: abs('bandi-scaduti'), body });
}

// ---------------------------------------------------------------- scrittura

async function put(rel, html) {
  const file = path.join(OUT, rel);
  await mkdir(path.dirname(file), { recursive: true });
  await writeFile(file, html);
}

const raw = await loadBandi();
const bandi = raw
  .filter(b => b.titolo && b.stato !== 'Scartata')
  .map(b => ({ ...b, slug: slugFor(b), giorni: b.scadenza ? daysBetween(TODAY, b.scadenza) : null, discipline: b.discipline || [], offre: b.offre || [] }));
const byDeadline = (a, b) => (a.scadenza || '9999').localeCompare(b.scadenza || '9999');
const open = bandi.filter(b => b.giorni === null || b.giorni >= 0).sort(byDeadline);
const closed = bandi.filter(b => b.giorni !== null && b.giorni < 0).sort((a, b) => b.scadenza.localeCompare(a.scadenza));

await rm(OUT, { recursive: true, force: true });
await mkdir(path.join(OUT, 'assets'), { recursive: true });
await copyFile(path.join(ROOT, 'src', 'style.css'), path.join(OUT, 'assets', 'style.css'));
await copyFile(path.join(ROOT, 'src', 'app.js'), path.join(OUT, 'assets', 'app.js'));
await copyFile(path.join(ROOT, 'src', 'favicon.svg'), path.join(OUT, 'favicon.svg'));

await put('index.html', homePage(open, bandi));
for (const t of TIPI) await put(`${t.slug}/index.html`, categoryPage(t, open.filter(b => b.tipo === t.key), { tipo: false }, open));
for (const d of DISCIPLINE) await put(`${d.slug}/index.html`, categoryPage({ ...d, intro: `Open call, premi e residenze per ${d.label.toLowerCase()}.` }, open.filter(b => b.discipline.includes(d.key)), { disc: false }, open));
for (const s of SPECIALI) await put(`${s.slug}/index.html`, categoryPage(s, open.filter(s.test), {}, open));
await put('bandi-scaduti/index.html', archivePage(closed));
for (const b of bandi) await put(`bando/${b.slug}/index.html`, bandoPage(b, open));

await put('404.html', layout({ depth: 0, title: 'Pagina non trovata | THE WALL', description: 'Pagina non trovata.', canonical: abs(''), noindex: true,
  body: `<section class="hero hero-compact"><h1>Questo mattone non c'è più.</h1><p class="lede">Il bando potrebbe essere stato rimosso. <a href="./">Torna a tutti i bandi aperti</a>.</p></section>` }));

const hasOpen = test => open.some(test);
const urls = [abs(''),
  ...TIPI.filter(t => hasOpen(b => b.tipo === t.key)).map(t => abs(t.slug)),
  ...DISCIPLINE.filter(d => hasOpen(b => b.discipline.includes(d.key))).map(d => abs(d.slug)),
  ...SPECIALI.filter(s => hasOpen(s.test)).map(s => abs(s.slug)),
  ...open.map(b => abs('bando/' + b.slug))];
await put('sitemap.xml', `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.map(u => `<url><loc>${u}</loc><lastmod>${TODAY}</lastmod></url>`).join('\n')}\n</urlset>\n`);
await put('robots.txt', `User-agent: *\nAllow: /\nSitemap: ${SITE}/sitemap.xml\n`);
const recent = [...open].sort((a, b) => (b.segnalata || '').localeCompare(a.segnalata || '')).slice(0, 30);
await put('feed.xml', `<?xml version="1.0" encoding="UTF-8"?>\n<rss version="2.0"><channel><title>THE WALL — Nuovi bandi d'arte</title><link>${abs('')}</link><description>Nuove open call per artisti, ogni giorno.</description><language>it</language>\n${recent.map(b => `<item><title>${esc(b.titolo)}</title><link>${abs('bando/' + b.slug)}</link><guid isPermaLink="false">${b.id}</guid><pubDate>${new Date((b.segnalata || TODAY) + 'T07:00:00Z').toUTCString()}</pubDate><description>${esc(`Scadenza ${b.scadenza ? fmtDate(b.scadenza) : 'n.d.'} · ${quotaLabel(b.quota)} · ${cut(b.premio, 200)}`)}</description></item>`).join('\n')}\n</channel></rss>\n`);
await put('bandi.json', JSON.stringify(open.map(({ id, slug, titolo, ente, tipo, ambito, discipline, offre, eta, scadenza, quota, link }) => ({ id, url: abs('bando/' + slug), titolo, ente, tipo, ambito, discipline, offre, eta, scadenza, quota, link })), null, 1));

console.log(`Build ${TODAY}: ${open.length} aperti, ${closed.length} scaduti, ${bandi.length} pagine bando → dist/`);
