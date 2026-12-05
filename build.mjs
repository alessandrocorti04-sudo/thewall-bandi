// THE WALL — il muro delle opere e la bacheca dei bandi d'arte, in italiano e in inglese.
// Genera il sito statico da due database Notion: "Opere — THE WALL" e "Open call artisti — THE WALL".
// Italiano alla radice del sito, inglese in /en/. I testi dell'interfaccia sono in i18n.mjs.
// Uso:  node build.mjs            (legge Notion se c'è NOTION_TOKEN, altrimenti data/bandi.json e data/opere.json)
// Env:  NOTION_TOKEN, SITE_URL, PREVIEW=1 (link con index.html espliciti), TODAY=YYYY-MM-DD (test)

import { readFile, writeFile, mkdir, rm, copyFile, readdir } from 'node:fs/promises';
import path from 'node:path';
import { T, TIPI, DISCIPLINE, SPECIALI, OFFRE, ETA, TIPO_SINGOLARE } from './i18n.mjs';
import { REGIONI, PIU_REGIONI, regioneDi, MESI } from './regioni.mjs';

const ROOT = path.dirname(new URL(import.meta.url).pathname);
const OUT = path.join(ROOT, 'dist');
const cfg = JSON.parse(await readFile(path.join(ROOT, 'site.config.json'), 'utf8'));
const SITE = (process.env.SITE_URL || cfg.siteUrl).replace(/\/$/, '');
const PREVIEW = process.env.PREVIEW === '1';
const TZ = cfg.timezone || 'Europe/Rome';
const TODAY = process.env.TODAY || new Intl.DateTimeFormat('en-CA', { timeZone: TZ }).format(new Date());
const EMAIL = (cfg.email || '').trim();
const FORM = (cfg.uploadFormUrl || '').trim();
const PRIVACY_CONTACT = (cfg.privacyContact || '').trim();
// Statistiche senza cookie (GoatCounter): basta il codice del sito, per esempio "thewall" per thewall.goatcounter.com
const STATS = (cfg.goatcounterCode || '').trim().replace(/[^a-z0-9-]/gi, '');
const PRIVACY_DATE = '2026-12-02'; // da aggiornare quando cambia il testo della pagina privacy
const LANGS = ['it', 'en'];
const WALL_FIRST_AT = 12; // con almeno 12 opere la home si apre con il muro, prima con i bandi
let FOOT_REGIONS = [];   // le 4 regioni con più bandi aperti, per il piè di pagina

// ---------------------------------------------------------------- Notion

const txt = a => (a || []).map(t => t.plain_text).join('').trim();

// Legge tutte le righe di un database. Prova l'API nuova (data source), poi quella classica.
async function queryNotion(token, dataSourceId, databaseId) {
  const pages = [];
  let cursor;
  let mode = 'datasource';
  for (;;) {
    const body = JSON.stringify({ page_size: 100, ...(cursor ? { start_cursor: cursor } : {}) });
    let res;
    if (mode === 'datasource') {
      res = await fetch(`https://api.notion.com/v1/data_sources/${dataSourceId}/query`, {
        method: 'POST', body,
        headers: { Authorization: `Bearer ${token}`, 'Notion-Version': '2025-09-03', 'Content-Type': 'application/json' },
      });
      if (!res.ok && !cursor) { mode = 'database'; continue; }
    } else {
      res = await fetch(`https://api.notion.com/v1/databases/${databaseId}/query`, {
        method: 'POST', body,
        headers: { Authorization: `Bearer ${token}`, 'Notion-Version': '2022-06-28', 'Content-Type': 'application/json' },
      });
    }
    if (!res.ok) { const e = new Error(`Notion ${res.status}: ${await res.text()}`); e.status = res.status; throw e; }
    const json = await res.json();
    for (const page of json.results) if (!page.in_trash && !page.archived) pages.push(page);
    if (!json.has_more) break;
    cursor = json.next_cursor;
  }
  return pages;
}

function mapBando(page) {
  const p = page.properties;
  return {
    id: page.id.replace(/-/g, ''),
    titolo: txt(p['Titolo']?.title),
    ente: txt(p['Ente']?.rich_text),
    ambito: p['Ambito']?.select?.name || null,
    discipline: (p['Disciplina']?.multi_select || []).map(o => o.name),
    scadenza: p['Scadenza']?.date?.start?.slice(0, 10) || null,
    quota: typeof p['Quota di iscrizione']?.number === 'number' ? p['Quota di iscrizione'].number : null,
    premio: txt(p['Cosa si ottiene']?.rich_text),
    premioEn: txt(p['Cosa si ottiene EN']?.rich_text),
    chi: txt(p['Chi puo partecipare']?.rich_text),
    chiEn: txt(p['Chi puo partecipare EN']?.rich_text),
    link: p['Link']?.url || null,
    stato: p['Stato']?.status?.name || p['Stato']?.select?.name || null,
    tipo: p['Tipo']?.select?.name || null,
    regione: p['Regione']?.select?.name || null,
    offre: (p['Cosa offre']?.multi_select || []).map(o => o.name),
    eta: p['Limite di eta']?.select?.name || null,
    segnalata: (p['Segnalata il']?.created_time || page.created_time || '').slice(0, 10),
  };
}

function mapOpera(page) {
  const p = page.properties;
  const f = (p['Immagine']?.files || [])[0];
  return {
    id: page.id.replace(/-/g, ''),
    titolo: txt(p['Titolo']?.title),
    artista: txt(p['Artista']?.rich_text),
    instagram: p['Instagram']?.url || null,
    imageUrl: f?.file?.url || f?.external?.url || null,
    discipline: (p['Disciplina']?.multi_select || []).map(o => o.name),
    tecnica: txt(p['Tecnica']?.rich_text),
    anno: typeof p['Anno']?.number === 'number' ? p['Anno'].number : null,
    descrizione: txt(p['Descrizione']?.rich_text),
    descrizioneEn: txt(p['Descrizione EN']?.rich_text),
    consenso: p['Consenso artista']?.checkbox === true,
    evidenza: p['In evidenza']?.checkbox === true,
    stato: p['Stato']?.status?.name || null,
    aggiunta: (p['Aggiunta il']?.created_time || page.created_time || '').slice(0, 10),
  };
}

async function loadBandi(token) {
  if (token) {
    const rows = (await queryNotion(token, cfg.notionDataSourceId, cfg.notionDatabaseId)).map(mapBando);
    if (!rows.length) throw new Error('Notion ha restituito 0 bandi: build interrotta per non pubblicare un sito vuoto.');
    await writeFile(path.join(ROOT, 'data', 'bandi.json'), JSON.stringify(rows, null, 2));
    console.log(`Notion: ${rows.length} bandi letti`);
    return rows;
  }
  console.log('NOTION_TOKEN assente: uso data/bandi.json');
  return JSON.parse(await readFile(path.join(ROOT, 'data', 'bandi.json'), 'utf8'));
}

async function loadOpere(token) {
  if (token && cfg.notionOpereDataSourceId) {
    try {
      const rows = (await queryNotion(token, cfg.notionOpereDataSourceId, cfg.notionOpereDatabaseId)).map(mapOpera);
      console.log(`Notion: ${rows.length} opere lette`);
      return rows;
    } catch (e) {
      // 404 / 403 = il database delle opere non è collegato alla connessione: il sito esce senza opere.
      if (e.status === 404 || e.status === 403) {
        console.warn('ATTENZIONE: database "Opere — THE WALL" non raggiungibile. Collegalo alla connessione Notion (••• → Connessioni). Il sito esce senza opere.');
        return [];
      }
      throw e;
    }
  }
  // Senza token: data/opere.json, con "file" = percorso di un'immagine locale (solo per prove).
  return JSON.parse(await readFile(path.join(ROOT, 'data', 'opere.json'), 'utf8'));
}

// ---------------------------------------------------------------- immagini

function imageSize(buf) {
  if (buf.length > 24 && buf.readUInt32BE(0) === 0x89504e47) return { w: buf.readUInt32BE(16), h: buf.readUInt32BE(20) };
  if (buf[0] === 0xff && buf[1] === 0xd8) {
    let i = 2;
    while (i < buf.length - 9) {
      if (buf[i] !== 0xff) { i++; continue; }
      const m = buf[i + 1];
      if (m >= 0xc0 && m <= 0xcf && m !== 0xc4 && m !== 0xc8 && m !== 0xcc) return { w: buf.readUInt16BE(i + 7), h: buf.readUInt16BE(i + 5) };
      i += 2 + buf.readUInt16BE(i + 2);
    }
  }
  if (buf.toString('ascii', 0, 4) === 'RIFF' && buf.toString('ascii', 8, 12) === 'WEBP') {
    const k = buf.toString('ascii', 12, 16);
    if (k === 'VP8X') return { w: 1 + buf.readUIntLE(24, 3), h: 1 + buf.readUIntLE(27, 3) };
    if (k === 'VP8 ') return { w: buf.readUInt16LE(26) & 0x3fff, h: buf.readUInt16LE(28) & 0x3fff };
    if (k === 'VP8L') { const b = buf.readUInt32LE(21); return { w: 1 + (b & 0x3fff), h: 1 + ((b >> 14) & 0x3fff) }; }
  }
  return { w: 4, h: 5 };
}
function extFor(buf, ct = '') {
  if (buf.readUInt32BE(0) === 0x89504e47) return 'png';
  if (buf.toString('ascii', 8, 12) === 'WEBP') return 'webp';
  if (ct.includes('gif')) return 'gif';
  return 'jpg';
}

async function prepareImage(o) {
  let buf, ct = '';
  if (o.imageUrl) {
    const res = await fetch(o.imageUrl);
    if (!res.ok) throw new Error(`immagine non scaricabile (${res.status})`);
    ct = res.headers.get('content-type') || '';
    buf = Buffer.from(await res.arrayBuffer());
  } else if (o.file) {
    buf = await readFile(path.join(ROOT, o.file));
  } else return null;
  const rel = `img/opere/${o.slug}.${extFor(buf, ct)}`;
  await mkdir(path.join(OUT, 'img', 'opere'), { recursive: true });
  await writeFile(path.join(OUT, rel), buf);
  if (buf.length > 3 * 1024 * 1024) console.warn(`Immagine pesante (${(buf.length / 1048576).toFixed(1)} MB): "${o.titolo}". Meglio sotto i 2 MB.`);
  return { src: rel, ...imageSize(buf) };
}

// ---------------------------------------------------------------- il muro colorato
// Mattoni sfalsati (running bond) disegnati in SVG con colori scelti da un generatore deterministico,
// così il muro è uguale a ogni build ma non sembra un motivo ripetuto.

function rng(seed) { let s = seed >>> 0; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); }

// Muro dell'hero: colori presi dai token del CSS, così segue il tema chiaro/scuro.
function heroWall() {
  const W = 120, H = 52, G = 8, cols = 13, rows = 9, r = rng(222);
  const fills = ['var(--c1)', 'var(--c2)', 'var(--c3)', 'var(--c4)', 'var(--c5)', 'var(--c6)'];
  let rects = '';
  for (let y = 0; y < rows; y++) {
    const off = y % 2 ? -W / 2 : 0;
    for (let x = 0; x < cols + 1; x++) {
      const v = r();
      const fill = v < 0.34 ? 'var(--brick-plain)' : fills[Math.floor(r() * fills.length)];
      rects += `<rect x="${off + x * (W + G)}" y="${y * (H + G)}" width="${W}" height="${H}" rx="6" fill="${fill}"/>`;
    }
  }
  return `<svg class="hero-bricks" viewBox="0 0 ${cols * (W + G)} ${rows * (H + G)}" preserveAspectRatio="xMidYMid slice" aria-hidden="true" focusable="false">${rects}</svg>`;
}

// Motivo di sfondo della pagina: un riquadro di mattoni pastello che si ripete senza giunture.
function patternTile(dark) {
  const W = 72, H = 30, G = 5, cols = 6, rows = 8, r = rng(dark ? 77 : 41);
  const bg = dark ? '#141313' : '#fffaf5';
  const pal = dark
    ? ['#1c1a19', '#1c1a19', '#1c1a19', '#2b1c14', '#2a2414', '#2a1823', '#152230', '#142621', '#1f1a30']
    : ['#ffffff', '#ffffff', '#ffffff', '#ffe5d6', '#fff1cc', '#ffe0ee', '#dcf1ff', '#d8f5eb', '#ebe5ff'];
  const tw = cols * (W + G), th = rows * (H + G);
  let s = `<rect width="${tw}" height="${th}" fill="${bg}"/>`;
  for (let y = 0; y < rows; y++) {
    const off = y % 2 ? (W + G) / 2 : 0;
    for (let x = 0; x < cols; x++) {
      const c = pal[Math.floor(r() * pal.length)];
      const px = off + x * (W + G);
      s += `<rect x="${px}" y="${y * (H + G)}" width="${W}" height="${H}" rx="4" fill="${c}"/>`;
      if (px + W > tw) s += `<rect x="${px - tw}" y="${y * (H + G)}" width="${W}" height="${H}" rx="4" fill="${c}"/>`;
    }
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${tw}" height="${th}" viewBox="0 0 ${tw} ${th}">${s}</svg>`;
}

// ---------------------------------------------------------------- utilità

const esc = s => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const slugify = s => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
function slugFor(title, id) {
  let s = slugify(title) || 'senza-titolo';
  if (s.length > 64) s = s.slice(0, 64).replace(/-[^-]*$/, '');
  return `${s}-${id.slice(-6)}`;
}
const dayMs = 86400000;
const daysBetween = (a, b) => Math.round((Date.parse(b + 'T00:00:00Z') - Date.parse(a + 'T00:00:00Z')) / dayMs);
const cut = (s, n) => !s || s.length <= n ? (s || '') : s.slice(0, n).replace(/\s+\S*$/, '') + '…';

// Percorsi. Le pagine inglesi vivono sotto /en/, i file condivisi (css, js, immagini) restano alla radice.
const pagePath = (lang, target) => lang === 'en' ? (target ? `en/${target}` : 'en') : target;
function href(depth, full) {
  const up = '../'.repeat(depth);
  if (full === '') return up + (PREVIEW ? 'index.html' : (up ? '' : './'));
  return up + full + '/' + (PREVIEW ? 'index.html' : '');
}
const asset = (depth, p) => '../'.repeat(depth) + p;
const abs = (lang, target) => { const p = pagePath(lang, target); return `${SITE}/${p ? p + '/' : ''}`; };

// Un contesto per pagina: lingua, profondità, e le funzioni che ne dipendono.
function ctx(lang, baseDepth) {
  const t = T[lang];
  const depth = baseDepth + (lang === 'en' ? 1 : 0);
  return {
    lang, t, depth,
    u: target => href(depth, pagePath(lang, target)),
    a: p => asset(depth, p),
    date: (iso, opts = { day: 'numeric', month: 'long', year: 'numeric' }) => new Intl.DateTimeFormat(t.locale, { ...opts, timeZone: 'UTC' }).format(new Date(iso + 'T00:00:00Z')),
    short: iso => new Intl.DateTimeFormat(t.locale, { day: 'numeric', month: 'short', timeZone: 'UTC' }).format(new Date(iso + 'T00:00:00Z')),
    tipo: k => { const x = TIPI.find(z => z.key === k); return x ? x[lang].label : k; },
    tipo1: k => TIPO_SINGOLARE[lang](k),
    disc: k => { const d = DISCIPLINE.find(x => x.key === k); return d ? d[lang].label : k; },
    offre: k => OFFRE[lang][k] || k,
    eta: k => ETA[lang][k] || k,
    ambito: k => k === 'Italia' ? t.italy : t.intl,
    quota: q => q === null || q === undefined ? t.feeNA : q === 0 ? t.free : `€${lang === 'it' ? String(q).replace('.', ',') : q}`,
  };
}

// ---------------------------------------------------------------- template

const BRAND_SVG = `<svg class="cube" viewBox="0 0 32 32" aria-hidden="true"><path d="M16 2 29 9.5v13L16 30 3 22.5v-13Z" fill="var(--c1)"/><path d="M16 2 29 9.5 16 17 3 9.5Z" fill="var(--accent-hi)"/><path d="M16 17v13L3 22.5v-13Z" fill="var(--accent-lo)"/></svg>`;

// here = percorso della pagina relativo alla radice della lingua: serve per canonical, hreflang e il cambio lingua.
function layout(c, { title, description, path: here, body, jsonld = [], noindex = false, active = '', image = null }) {
  const { t, lang } = c;
  const other = t.other;
  const nav = [['', t.nav.wall], ['bandi', t.nav.bandi], ['in-scadenza', t.nav.soon]];
  const altHref = href(c.depth, pagePath(other, here));
  return `<!doctype html>
<html lang="${t.htmlLang}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>${esc(title)}</title>
<meta name="claude:viewport-fit-sides" content="cover">
<meta name="description" content="${esc(description)}">
${noindex ? '<meta name="robots" content="noindex, follow">' : ''}
${cfg.googleVerification ? `<meta name="google-site-verification" content="${esc(cfg.googleVerification)}">` : ''}
<link rel="canonical" href="${esc(abs(lang, here))}">
<link rel="alternate" hreflang="it" href="${esc(abs('it', here))}">
<link rel="alternate" hreflang="en" href="${esc(abs('en', here))}">
<link rel="alternate" hreflang="x-default" href="${esc(abs('it', here))}">
<meta property="og:type" content="website">
<meta property="og:site_name" content="THE WALL">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(description)}">
<meta property="og:url" content="${esc(abs(lang, here))}">
<meta property="og:locale" content="${t.ogLocale}">
<meta property="og:image" content="${esc(SITE + '/' + (image || (lang === 'en' ? 'assets/og-thewall-en.png' : 'assets/og-thewall.png')))}">
<meta name="twitter:card" content="summary_large_image">
<link rel="icon" href="${c.a('favicon.svg')}" type="image/svg+xml">
<link rel="alternate" type="application/rss+xml" title="${esc(t.feedTitle)}" href="${c.a(lang === 'en' ? 'en/feed.xml' : 'feed.xml')}">
<link rel="preload" href="${c.a('assets/fonts/inter-latin-300-normal.woff2')}" as="font" type="font/woff2" crossorigin>
<link rel="preload" href="${c.a('assets/fonts/plus-jakarta-sans-latin-800-normal.woff2')}" as="font" type="font/woff2" crossorigin>
<link rel="stylesheet" href="${c.a('assets/style.css')}">
${jsonld.map(j => `<script type="application/ld+json">${JSON.stringify(j).replace(/</g, '\\u003c')}</script>`).join('\n')}
</head>
<body>
<a class="skip" href="#contenuto">${t.skip}</a>
<header class="site-head">
  <nav class="nav" aria-label="${lang === 'en' ? 'Main' : 'Principale'}">
    <a class="brand" href="${c.u('')}">${BRAND_SVG}<span>THE WALL</span></a>
    <div class="nav-links">
      ${nav.map(([tg, l]) => `<a href="${c.u(tg)}"${active === tg ? ' aria-current="page"' : ''}>${l}</a>`).join('')}
    </div>
    <a class="lang" href="${altHref}" hreflang="${other}" title="${esc(t.switchAria)}" data-lang="${other}"><span class="sr">${esc(t.switchAria)}: </span><span class="lang-on">${lang.toUpperCase()}</span><span class="lang-sep" aria-hidden="true">/</span><span>${t.switchShort}</span></a>
    <a class="nav-cta" href="${c.u('carica-la-tua-opera')}">${t.nav.upload}</a>
  </nav>
</header>
<main id="contenuto">
${body}
</main>
${footer(c)}
<script src="${c.a('assets/app.js')}" defer></script>
${STATS ? `<script data-goatcounter="https://${STATS}.goatcounter.com/count" async src="${c.a('assets/count.js')}"></script>` : ''}
</body>
</html>`;
}

function footer(c) {
  const { t, lang } = c;
  const col = (title, items) => `<div><h2>${title}</h2><ul>${items.map(([s, l]) => `<li><a href="${c.u(s)}">${esc(l)}</a></li>`).join('')}</ul></div>`;
  return `<footer class="site-foot">
  <div class="foot-bricks" aria-hidden="true"><span></span><span></span><span></span><span></span><span></span><span></span></div>
  <div class="foot-grid">
    <div class="foot-about">
      <a class="brand" href="${c.u('')}">${BRAND_SVG}<span>THE WALL</span></a>
      <p>${t.footAbout}</p>
      <p class="foot-meta">${t.footMeta(c.date(TODAY))}</p>
    </div>
    ${col(t.footSite, [['', t.nav.wall], ['carica-la-tua-opera', t.nav.upload], ['bandi', t.allBandi], ...SPECIALI.map(s => [s.slug, s[lang].label]), ['bandi-scaduti', t.archive]])}
    ${col(t.footTipo, TIPI.map(x => [x.slug, x[lang].label]))}
    ${col(t.footDisc, DISCIPLINE.map(d => [d.slug, d[lang].label]))}
    ${col(t.footWhere, [['bandi-per-regione', t.byRegion], ['scadenze', t.byMonth], ['bandi-internazionali', t.abroad], ...FOOT_REGIONS.map(r => [regPath(r), lang === 'en' ? r.en : r.it])])}
  </div>
  <p class="foot-legal">© ${TODAY.slice(0, 4)} THE WALL · <a href="${c.u('privacy')}">${t.privacyLink}</a> · <a href="${c.a(lang === 'en' ? 'en/feed.xml' : 'feed.xml')}">${t.feed}</a> · <a href="${c.a('bandi.json')}">${t.openData}</a></p>
  <p class="foot-legal foot-nocookie">${t.noCookieLine}</p>
</footer>`;
}

// ---- mattone bando

function countdown(c, b) {
  const { t } = c;
  if (b.giorni === null) return `<span class="count"><b>—</b><small>${t.noDate}</small></span>`;
  if (b.giorni < 0) return `<span class="count is-closed"><b>${t.closedW}</b><small>${c.short(b.scadenza)}</small></span>`;
  if (b.giorni === 0) return `<span class="count is-urgent"><b>${t.today}</b><small>${t.lastDay}</small></span>`;
  return `<span class="count${b.giorni <= cfg.urgentDays ? ' is-urgent' : ''}"><b>${b.giorni}</b><small>${b.giorni === 1 ? t.day : t.days} · ${c.short(b.scadenza)}</small></span>`;
}

function brick(c, b) {
  const text = [b.titolo, b.ente, ...b.discipline.map(c.disc), c.tipo(b.tipo), c.lang === 'en' ? (b.premioEn || b.premio) : b.premio].join(' ').toLowerCase();
  const tipo = TIPI.find(x => x.key === b.tipo);
  const offre = b.offre.slice(0, 3).map(o => `<span class="tag">${esc(c.offre(o))}</span>`).join('');
  return `<a class="brick ${tipo ? 'tc-' + tipo.color : ''}" href="${c.u('bando/' + b.slug)}"
  data-tipo="${esc(b.tipo || '')}" data-disc="${esc(b.discipline.join('|'))}" data-gratis="${b.quota === 0 ? 1 : 0}"
  data-ambito="${esc(b.ambito || '')}" data-giovani="${b.eta && b.eta !== 'Nessun limite' ? 1 : 0}"
  data-scad="${b.scadenza || '9999-12-31'}" data-added="${b.segnalata || ''}" data-text="${esc(text)}">
  <span class="brick-top"><span class="kicker">${esc(b.tipo ? c.tipo1(b.tipo) : c.t.openCall)}</span>${countdown(c, b)}</span>
  <span class="brick-title">${esc(b.titolo)}</span>
  <span class="brick-ente">${esc(cut(b.ente, 90))}</span>
  <span class="brick-foot">
    <span class="tag tag-strong">${c.quota(b.quota)}</span>
    <span class="tag">${c.ambito(b.ambito)}</span>
    ${b.eta && b.eta !== 'Nessun limite' ? `<span class="tag">${esc(b.eta)}</span>` : ''}
    ${offre}
  </span>
</a>`;
}

// ---- mattone opera

function work(c, o, { big = false } = {}) {
  const alt = `${o.titolo}${o.artista ? ', ' + c.t.by + ' ' + o.artista : ''}`;
  return `<a class="work${big ? ' work-big' : ''}" href="${c.u('opera/' + o.slug)}" data-disc="${esc(o.discipline.join('|'))}">
  <span class="work-img" style="aspect-ratio:${o.img.w} / ${o.img.h}"><img src="${c.a(o.img.src)}" alt="${esc(alt)}" width="${o.img.w}" height="${o.img.h}" loading="${big ? 'eager' : 'lazy'}" decoding="async"></span>
  <span class="work-cap"><strong>${esc(o.titolo)}</strong><span>${esc(o.artista || c.t.anon)}${o.discipline[0] ? ' · ' + esc(c.disc(o.discipline[0])) : ''}</span></span>
</a>`;
}

function worksWall(c, list, { filters = true } = {}) {
  const present = DISCIPLINE.filter(d => list.some(o => o.discipline.includes(d.key)));
  return `${filters && present.length > 1 ? `<div class="fgroup work-filters" role="group" aria-label="${c.t.worksFilterAria}" data-work-filters>
    <button type="button" class="chip" data-v="" aria-pressed="true">${c.t.allF}</button>
    ${present.map(d => `<button type="button" class="chip" data-v="${esc(d.key)}" aria-pressed="false">${esc(d[c.lang].label)}</button>`).join('')}
  </div>` : ''}
<div class="works" data-works>
${list.map(o => work(c, o)).join('\n')}
</div>`;
}

// ---- ricerca e filtri bandi
// Un pannello unico: barra di ricerca grande, filtri veloci, e "Tipo e disciplina" che su telefono si apre a tutto schermo.

function finder(c, list, { tipo = true, disc = true, big = false } = {}) {
  const { t, lang } = c;
  const present = (key, vals) => vals.filter(v => list.some(b => key === 'tipo' ? b.tipo === v.key : b.discipline.includes(v.key)));
  const soon = list.filter(b => b.giorni !== null && b.giorni <= cfg.urgentDays).length;
  const group = (label, vals, attr) => `<fieldset class="fgroup">
      <legend class="flabel">${label}</legend>
      <div class="fchips">
        <button type="button" class="chip" data-f="${attr}" data-v="" data-label="" aria-pressed="true">${t.all}</button>
        ${vals.map(v => `<button type="button" class="chip${v.color ? ' tc-' + v.color : ''}" data-f="${attr}" data-v="${esc(v.key)}" data-label="${esc(v[lang].label)}" aria-pressed="false">${esc(v[lang].label)}</button>`).join('')}
      </div>
    </fieldset>`;
  const quick = [['gratis', t.fFree], ['italia', t.fItaly], ['giovani', t.fYoung], ...(soon ? [['presto', t.fSoon]] : [])];
  return `<div class="finder${big ? ' finder-big' : ''}" data-filters data-days="${cfg.urgentDays}"
  data-show-one="${esc(t.showN(1))}" data-show-many="${esc(t.showN(2).replace('2', '{n}'))}" data-remove="${esc(t.removeF)}" data-search-for="${esc(t.searchFor)}">
  <form class="finder-search" role="search" action="" data-search-form>
    <label for="q" class="sr">${t.searchLabel}</label>
    <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg>
    <input id="q" name="q" type="search" placeholder="${esc(t.searchPh)}" autocomplete="off" enterkeyhint="search">
    <button type="button" class="finder-clear" data-clear aria-label="${esc(t.clearQ)}" hidden>×</button>
  </form>
  <div class="quick" role="group" aria-label="${esc(t.quickAria)}">
    ${quick.map(([k, l]) => `<button type="button" class="chip chip-quick toggle" data-t="${k}" data-label="${esc(l)}" aria-pressed="false">${l}</button>`).join('')}
    <button type="button" class="chip chip-more" data-open-filters aria-expanded="false" aria-controls="filtri">${t.filtersBtn}<span class="more-n" data-more-n hidden></span></button>
  </div>
  <div class="finder-more" id="filtri" data-sheet>
    <div class="sheet-head"><h2>${t.filtersH}</h2><button type="button" class="sheet-x" data-close-filters aria-label="${esc(t.closeF)}">×</button></div>
    ${tipo ? group(t.gTipo, present('tipo', TIPI), 'tipo') : ''}
    ${disc ? group(t.gDisc, present('disc', DISCIPLINE), 'disc') : ''}
    <label class="sort" for="ordina">${t.sort}
      <select id="ordina"><option value="scad">${t.sortDeadline}</option><option value="added">${t.sortAdded}</option></select>
    </label>
    <div class="sheet-foot"><button type="button" class="btn sheet-show" data-close-filters data-show-btn>${t.showN(list.length)}</button></div>
  </div>
</div>`;
}

function bandiResults(c, list) {
  const { t } = c;
  return `<div class="result-bar">
  <p class="result" aria-live="polite"><span data-count>${list.length}</span> <span data-count-label data-one="${esc(t.oneOpen)}" data-many="${esc(t.manyOpen)}">${list.length === 1 ? t.oneOpen : t.manyOpen}</span></p>
  <div class="active" data-active></div>
  <button type="button" class="link-reset" data-reset hidden>${t.resetAll}</button>
</div>
<div class="wall" data-wall>
${list.map(b => brick(c, b)).join('\n')}
</div>
<div class="empty" data-empty hidden>
  <p>${t.emptyFilter}</p>
  <button type="button" class="btn btn-ghost" data-reset>${t.resetBtn}</button>
</div>`;
}

function bandiWall(c, list, opts) {
  return `${finder(c, list, opts)}\n${bandiResults(c, list)}`;
}

function rulesBlock(c, tag = 'h3') {
  return `<div class="rules">
    <${tag} class="h3">${c.t.rulesH}</${tag}>
    <p>${c.t.rulesP}</p>
    <ul>${c.t.rules.map(r => `<li>${r}</li>`).join('')}</ul>
  </div>`;
}

// ---- sezione "Carica la tua opera" (home e pagina dedicata)

function uploadBlock(c, { headingTag = 'h2', id = 'carica' } = {}) {
  const { t } = c;
  return `<section class="band upload" id="${id}" aria-labelledby="${id}-t">
  <div class="upload-card">
    <div class="upload-main">
      <p class="eyebrow">${t.upEyebrow}</p>
      <${headingTag} id="${id}-t">${t.upH}</${headingTag}>
      <p class="upload-lede">${t.upLede}</p>
      <ol class="steps">${t.upSteps.map(s => `<li>${s}</li>`).join('')}</ol>
      ${FORM
        ? `<p class="upload-cta"><a class="btn btn-accent" href="${esc(FORM)}" target="_blank" rel="noopener" data-goatcounter-click="candidatura-${c.lang}" data-goatcounter-title="Candidati">${t.upBtn} <span aria-hidden="true">↗</span></a>${t.upFormNote ? `<small>${t.upFormNote}</small>` : ''}</p>`
        : `<p class="upload-cta"><span class="btn btn-ghost" aria-disabled="true">${t.upBtn}</span><small>${t.upPending}</small></p>`}
    </div>
    <div class="upload-rules">
      <h3>${t.upRulesH}</h3>
      <ul>${t.upRules.map(r => `<li>${r}</li>`).join('')}</ul>
    </div>
  </div>
</section>`;
}

// ---------------------------------------------------------------- pagine

// ---- regioni e mesi
const monthKey = iso => iso.slice(0, 7);                                   // "2027-01"
const monthSlug = key => `${MESI.it[+key.slice(5, 7) - 1]}-${key.slice(0, 4)}`; // "gennaio-2027"
const monthName = (lang, key) => MESI[lang][+key.slice(5, 7) - 1];
const regPath = r => `bandi-arte-${r.slug}`;
const MIN_INDEX = 3; // sotto questa soglia la pagina esiste ma non va su Google (contenuto troppo scarno)
// Da ottobre i bandi guardano già all'anno dopo: nei titoli "2026-2027"
const SEASON = +TODAY.slice(5, 7) >= 10 ? `${TODAY.slice(0, 4)}-${+TODAY.slice(0, 4) + 1}` : TODAY.slice(0, 4);

function regionCounts(open) {
  return REGIONI.map(r => ({ r, n: open.filter(b => b.reg === r.key).length })).filter(x => x.n).sort((a, z) => z.n - a.n);
}
function monthCounts(open) {
  const m = {};
  for (const b of open) if (b.scadenza) m[monthKey(b.scadenza)] = (m[monthKey(b.scadenza)] || 0) + 1;
  return Object.entries(m).sort();
}
function regionChips(c, open) {
  return regionCounts(open).map(({ r, n }) => `<a class="chip chip-count" href="${c.u(regPath(r))}">${esc(c.lang === 'en' ? r.en : r.it)} <b>${n}</b></a>`).join('');
}
function monthChips(c, open) {
  return monthCounts(open).map(([k, n]) => `<a class="chip chip-count" href="${c.u('scadenze/' + monthSlug(k))}">${esc(monthName(c.lang, k))} ${k.slice(0, 4)} <b>${n}</b></a>`).join('');
}

function regionPage(c, r, open) {
  const { t, lang } = c;
  const list = open.filter(b => b.reg === r.key);
  const national = open.filter(b => b.reg === PIU_REGIONI);
  const y = SEASON;
  const extra = national.length ? `<section class="band"><div class="band-head"><h2>${t.regNational}</h2></div><div class="strip">${national.map(b => brick(c, b)).join('\n')}</div></section>` : '';
  return categoryPage(c, { slug: regPath(r), key: null, label: lang === 'en' ? r.en : r.it, h1: t.regH1(r), intro: t.regIntro(r),
    title: t.regTitle(r, list.length, y), desc: t.regDesc(r, list.length), extra, noindex: list.length < MIN_INDEX,
    crumb: [t.byRegion, 'bandi-per-regione'] }, list, {}, open);
}
function monthPage(c, key, open, closed) {
  const { t, lang } = c;
  const m = monthName(lang, key), y = key.slice(0, 4);
  const list = open.filter(b => b.scadenza && monthKey(b.scadenza) === key);
  const past = key < monthKey(TODAY);
  const extra = past ? `<section class="band"><div class="empty"><p>${t.monPast(m, y)}</p><div class="links">${monthChips(c, open)}</div></div></section>` : '';
  return categoryPage(c, { slug: 'scadenze/' + monthSlug(key), key: null, label: `${m} ${y}`, h1: t.monH1(m, y), intro: t.monIntro(m, y),
    title: t.monTitle(m, y, list.length), desc: t.monDesc(m, y, list.length), extra, noindex: past || list.length < MIN_INDEX,
    crumb: [t.byMonth, 'scadenze'] }, list, {}, open);
}
function indexPage(c, { path: here, h1, lede, title, chips, crumbLabel }) {
  const { t, lang } = c;
  const body = `
<section class="hero hero-compact">
  <nav class="crumbs" aria-label="${lang === 'en' ? 'Breadcrumb' : 'Percorso'}"><a href="${c.u('bandi')}">${t.crumbBandi}</a><span aria-hidden="true">/</span><span>${crumbLabel}</span></nav>
  <h1>${h1}</h1>
  <p class="lede">${lede}</p>
</section>
<section class="band"><div class="index-chips">${chips}</div></section>`;
  return layout(c, { title, description: lede, path: here, active: 'bandi', body });
}

function homePage(c, open, opere) {
  const { t, lang } = c;
  const urgent = open.filter(b => b.giorni !== null && b.giorni <= cfg.urgentDays);
  const soon = open.slice(0, 8);
  const ev = opere.filter(o => o.evidenza);
  const featured = (ev.length ? ev : opere).slice(0, 3);
  const tipiCount = TIPI.map(x => ({ ...x, n: open.filter(b => b.tipo === x.key).length }));
  const mini = r => r.map(x => `<a class="mini tc-${x.color}" href="${c.u(x.slug)}"><b>${x.n}</b><span>${esc(x[lang].label)}</span></a>`).join('');
  const half = '<span class="half" aria-hidden="true"></span>';

  const heroSide = featured.length
    ? `<div class="featured featured-${featured.length}" aria-label="${lang === 'en' ? 'Featured works' : 'Opere in evidenza'}">${featured.map(o => work(c, o, { big: true })).join('')}</div>`
    : `<div class="mini-wall" aria-label="${lang === 'en' ? 'Open calls by type' : 'Bandi aperti per tipo'}">${mini(tipiCount.slice(0, 3))}${half}${half}${mini(tipiCount.slice(3))}</div>`;

  const num = s => s.replace(/^(\d+) /, '<b>$1</b> ');
  const stats = [opere.length ? num(t.statWorks(opere.length)) : '', num(t.statOpen(open.length)), num(t.statSoon(urgent.length, cfg.urgentDays))].filter(Boolean).join(' · ');

  const bandiFirst = opere.length < WALL_FIRST_AT;
  const recent = [...open].sort((a, z) => (z.segnalata || '').localeCompare(a.segnalata || '')).slice(0, 4);
  const searchBox = `<form class="home-search" action="${c.u('bandi')}" method="get" role="search">
        <label for="hq" class="sr">${t.searchLabel}</label>
        <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg>
        <input id="hq" name="q" type="search" placeholder="${esc(t.homePh)}" autocomplete="off" enterkeyhint="search">
        <button class="btn" type="submit">${t.homeSearchBtn}</button>
      </form>
      <nav class="home-quick" aria-label="${t.homeShortcuts}">
        <a class="chip" href="${c.u('bandi')}?gratis=1">${t.fFree}</a>
        <a class="chip" href="${c.u('bandi')}?italia=1">${t.fItaly}</a>
        <a class="chip" href="${c.u('bandi')}?presto=1">${t.fSoon}</a>
        <a class="chip hide-mob" href="${c.u('bandi-per-regione')}">${t.byRegion}</a>
        <a class="chip hide-mob" href="${c.u('scadenze')}">${t.byMonth}</a>
      </nav>`;
  const wallBand = `<section class="band" id="muro" aria-labelledby="muro-t">
  <div class="band-head"><h2 id="muro-t">${t.wallH}</h2>${opere.length ? `<p class="band-note">${t.wallNote(opere.length)}</p>` : ''}</div>
  ${opere.length ? worksWall(c, opere) : `<div class="empty empty-wall">
    <p>${t.wallEmpty1}</p>
    <p>${t.wallEmpty2(open.length)}</p>
  </div>`}
</section>`;
  const bandiBands = `<section class="band" aria-labelledby="presto">
  <div class="band-head"><h2 id="presto">${t.soonH}</h2><a href="${c.u('bandi')}">${t.allBandiN(open.length)}</a></div>
  <div class="strip">${soon.map(b => brick(c, b)).join('\n')}</div>
</section>
<section class="band" aria-labelledby="nuovi">
  <div class="band-head"><h2 id="nuovi">${t.newH}</h2><a href="${c.u('bandi')}?ordina=added">${t.allBandiN(open.length)}</a></div>
  <div class="wall">${recent.map(b => brick(c, b)).join('\n')}</div>
</section>
<section class="band band-index" aria-labelledby="dove">
  <div><h2 id="dove">${t.regionsH}</h2><div class="index-chips">${regionChips(c, open)}</div></div>
  <div><h2>${t.monthsH}</h2><div class="index-chips">${monthChips(c, open)}</div></div>
</section>`;
  const body = `
<section class="hero hero-home">
  ${heroWall()}
  <div class="hero-inner">
    <div class="hero-copy hero-card">
      <p class="eyebrow"><span class="dot" aria-hidden="true"></span>${t.updated} ${c.date(TODAY, { weekday: 'long', day: 'numeric', month: 'long' })}</p>
      <h1>${bandiFirst ? t.heroH1B : t.heroH1}</h1>
      <p class="lede">${bandiFirst ? t.heroLedeB : t.heroLede}</p>
      <p class="stats">${stats}</p>
      ${searchBox}
    </div>
    ${heroSide}
  </div>
</section>

${bandiFirst ? `${bandiBands}
${uploadBlock(c)}
${wallBand}` : `${wallBand}
${uploadBlock(c)}
${bandiBands}`}

${EMAIL ? `<section class="band band-split" aria-labelledby="enti-t">
  <div>
    <p class="eyebrow">${t.entiEyebrow}</p>
    <h2 id="enti-t">${t.entiH}</h2>
    <p>${t.entiP}</p>
    <p class="contact"><a class="btn btn-ghost" href="mailto:${esc(EMAIL)}?subject=${encodeURIComponent(t.entiSubject)}">${t.entiBtn}</a> <span>${esc(EMAIL)}</span></p>
  </div>
  ${rulesBlock(c)}
</section>` : ''}`;

  return layout(c, {
    title: bandiFirst ? t.homeTitleB : t.homeTitle, description: bandiFirst ? t.homeDescB(open.length) : t.homeDesc(open.length), path: '', active: '', body,
    image: featured[0]?.img.src || null,
    jsonld: [{ '@context': 'https://schema.org', '@type': 'WebSite', name: 'THE WALL', url: abs(lang, ''), inLanguage: t.locale }],
  });
}

function uploadPage(c, opere) {
  const { t, lang } = c;
  const body = `
<section class="hero hero-compact hero-crumbs">
  <nav class="crumbs" aria-label="${lang === 'en' ? 'Breadcrumb' : 'Percorso'}"><a href="${c.u('')}">${t.nav.wall}</a><span aria-hidden="true">/</span><span>${t.nav.upload}</span></nav>
</section>
${uploadBlock(c, { headingTag: 'h1', id: 'carica' })}
${opere.length ? `<section class="band"><div class="band-head"><h2>${t.wallH}</h2><a href="${c.u('')}#muro">${t.wholeWall}</a></div>${worksWall(c, opere.slice(0, 8), { filters: false })}</section>` : ''}`;
  return layout(c, { title: `${t.upPageTitle} | THE WALL`, description: t.upPageDesc, path: 'carica-la-tua-opera', active: '', body });
}

function bandiPage(c, open) {
  const { t, lang } = c;
  const urgent = open.filter(b => b.giorni !== null && b.giorni <= cfg.urgentDays);
  const gratis = open.filter(b => b.quota === 0).length;
  const body = `
<section class="hero hero-compact hero-finder">
  <p class="eyebrow"><span class="dot" aria-hidden="true"></span>${t.updated} ${c.date(TODAY, { weekday: 'long', day: 'numeric', month: 'long' })}</p>
  <h1>${t.bandiH1}</h1>
  <p class="stats">${t.statsBandi(open.length, gratis, urgent.length, cfg.urgentDays)}</p>
  ${finder(c, open, { big: true })}
</section>
<section class="band" id="risultati" aria-label="${esc(t.allH)}">
  ${bandiResults(c, open)}
</section>
<section class="band band-split">
  ${rulesBlock(c, 'h2')}
  <div>
    <p class="eyebrow">${t.dailyEyebrow}</p>
    <h2 class="h3">${t.dailyH}</h2>
    <p>${t.bandiLede}</p>
    <p>${t.dailyP(`<a href="${c.u('bandi-scaduti')}">${t.dailyArchive}</a>`)}</p>
  </div>
</section>`;
  return layout(c, {
    title: t.bandiTitle, description: t.bandiDesc(open.length), path: 'bandi', active: 'bandi', body,
    jsonld: [{ '@context': 'https://schema.org', '@type': 'ItemList', name: t.bandiH1, numberOfItems: open.length,
      itemListElement: open.slice(0, 50).map((b, i) => ({ '@type': 'ListItem', position: i + 1, url: abs(lang, 'bando/' + b.slug), name: b.titolo })) }],
  });
}

function categoryPage(c, { slug, h1, intro, label, key, title, desc, noindex, extra = '', crumb = null }, list, opts, allOpen, opere = []) {
  const { t, lang } = c;
  const others = [...TIPI, ...SPECIALI].filter(x => x.slug !== slug);
  const relWorks = key ? opere.filter(o => o.discipline.includes(key)).slice(0, 8) : [];
  const body = `
<section class="hero hero-compact">
  <nav class="crumbs" aria-label="${lang === 'en' ? 'Breadcrumb' : 'Percorso'}"><a href="${c.u('bandi')}">${t.crumbBandi}</a><span aria-hidden="true">/</span>${crumb ? `<a href="${c.u(crumb[1])}">${esc(crumb[0])}</a><span aria-hidden="true">/</span>` : ''}<span>${esc(label)}</span></nav>
  <h1>${esc(h1)}</h1>
  <p class="lede">${esc(t.catLede(intro, list.length))}</p>
</section>
<section class="band">
  ${list.length ? bandiWall(c, list, opts) : `<div class="empty"><p><a href="${c.u('bandi')}">${esc(t.catEmpty(allOpen.length))}</a></p></div>`}
</section>
${extra}
${relWorks.length ? `<section class="band"><div class="band-head"><h2>${esc(t.worksOf(label))}</h2><a href="${c.u('')}#muro">${t.wholeWall}</a></div>${worksWall(c, relWorks, { filters: false })}</section>` : ''}
<section class="band">
  <div class="band-head"><h2>${t.otherBoards}</h2></div>
  <div class="links">${others.map(x => `<a class="chip" href="${c.u(x.slug)}">${esc(x[lang].label)}</a>`).join('')}${DISCIPLINE.filter(d => d.slug !== slug).map(d => `<a class="chip" href="${c.u(d.slug)}">${esc(d[lang].label)}</a>`).join('')}</div>
</section>`;
  return layout(c, {
    title: title || t.catTitle(h1, SEASON), description: desc || t.catDesc(h1, list.length, intro),
    path: slug, active: slug, body, noindex: noindex ?? list.length === 0,
    jsonld: [{ '@context': 'https://schema.org', '@type': 'BreadcrumbList', itemListElement: [
      { '@type': 'ListItem', position: 1, name: t.crumbBandi, item: abs(lang, 'bandi') },
      { '@type': 'ListItem', position: 2, name: label, item: abs(lang, slug) }] }],
  });
}

function bandoPage(c, b, open) {
  const { t, lang } = c;
  const tipo = TIPI.find(x => x.key === b.tipo);
  const closed = b.giorni !== null && b.giorni < 0;
  const premio = lang === 'en' && b.premioEn ? b.premioEn : b.premio;
  const chi = lang === 'en' && b.chiEn ? b.chiEn : b.chi;
  const itOnly = lang === 'en' && (!b.premioEn || !b.chiEn);
  const similar = open.filter(o => o.id !== b.id)
    .map(o => ({ o, s: (o.tipo === b.tipo ? 2 : 0) + o.discipline.filter(d => b.discipline.includes(d)).length }))
    .filter(x => x.s > 0).sort((a, z) => z.s - a.s || a.o.giorni - z.o.giorni).slice(0, 3).map(x => x.o);
  const fact = (k, v) => `<div class="fact"><dt>${k}</dt><dd>${v}</dd></div>`;
  const discLinks = b.discipline.map(d => { const x = DISCIPLINE.find(z => z.key === d); return x ? `<a class="chip" href="${c.u(x.slug)}">${esc(x[lang].label)}</a>` : ''; }).join('');
  const dl = b.scadenza ? c.date(b.scadenza) : t.notStated;
  const body = `
<article class="bando">
  <nav class="crumbs" aria-label="${lang === 'en' ? 'Breadcrumb' : 'Percorso'}"><a href="${c.u('bandi')}">${t.crumbBandi}</a><span aria-hidden="true">/</span>${tipo ? `<a href="${c.u(tipo.slug)}">${esc(tipo[lang].label)}</a>` : `<span>${t.openCall}</span>`}</nav>
  ${closed ? `<p class="closed-banner">${t.closedBanner(c.date(b.scadenza))}</p>` : ''}
  <header class="bando-head ${tipo ? 'tc-' + tipo.color : ''}">
    <p class="kicker">${esc(b.tipo ? c.tipo1(b.tipo) : t.openCall)} · ${c.ambito(b.ambito)}</p>
    <h1>${esc(b.titolo)}</h1>
    <p class="ente">${esc(b.ente)}</p>
  </header>
  <div class="bando-grid">
    <div class="bando-body">
      ${itOnly ? `<p class="it-note">${t.itOnly}</p>` : ''}
      <section><h2>${t.whatYouGet}</h2><p${lang === 'en' && !b.premioEn ? ' lang="it"' : ''}>${esc(premio)}</p></section>
      <section><h2>${t.whoCanApply}</h2><p${lang === 'en' && !b.chiEn ? ' lang="it"' : ''}>${esc(chi)}</p></section>
      ${discLinks ? `<section><h2>${t.disciplines}</h2><div class="links">${discLinks}</div></section>` : ''}
    </div>
    <aside class="facts" aria-label="${lang === 'en' ? 'At a glance' : 'In breve'}">
      <div class="facts-count">${countdown(c, b)}</div>
      <dl>
        ${fact(t.fDeadline, b.scadenza && MONTH_PAGES.has(monthKey(b.scadenza)) ? `${dl}<br><a class="fact-link" href="${c.u('scadenze/' + monthSlug(monthKey(b.scadenza)))}">${esc(t.monMore(monthName(lang, monthKey(b.scadenza)), b.scadenza.slice(0, 4)))}</a>` : dl)}
        ${fact(t.fWhere, (() => { const r = REGIONI.find(x => x.key === b.reg); return r && REGION_PAGES.has(r.key) ? `<a href="${c.u(regPath(r))}">${esc(lang === 'en' ? r.en : r.it)}</a>` : r ? esc(lang === 'en' ? r.en : r.it) : b.reg === PIU_REGIONI ? (lang === 'en' ? 'Several Italian regions' : 'Più regioni italiane') : esc(c.ambito(b.ambito)); })())}
        ${fact(t.fFee, b.quota === 0 ? t.fFreeFee : b.quota == null ? t.notStated : t.approx(c.quota(b.quota)))}
        ${fact(t.fAge, esc(b.eta ? c.eta(b.eta) : t.notStated))}
        ${b.offre.length ? fact(t.fOffers, b.offre.map(o => esc(c.offre(o))).join(', ')) : ''}
      </dl>
      ${b.link ? `<a class="btn btn-official" href="${esc(b.link)}" target="_blank" rel="noopener nofollow" data-goatcounter-click="bando-ufficiale/${b.slug}" data-goatcounter-title="${esc(b.titolo)}">${t.goOfficial} <span aria-hidden="true">↗</span></a>` : ''}
      <button type="button" class="btn btn-ghost btn-share" data-share data-title="${esc(b.titolo)}" data-copied="${esc(t.copied)}">${t.shareCall}</button>
      <p class="fine">${t.fine}</p>
    </aside>
  </div>
</article>
${similar.length ? `<section class="band"><div class="band-head"><h2>${t.similarH}</h2></div><div class="wall wall-3">${similar.map(o => brick(c, o)).join('\n')}</div></section>` : ''}`;
  const desc = `${b.tipo ? c.tipo1(b.tipo) : t.openCall} ${b.ambito === 'Italia' ? t.inItaly : t.international} · ${t.deadlineW} ${dl} · ${b.quota === 0 ? t.freeW : t.feeW + ' ' + c.quota(b.quota)}. ${cut(premio, 110)}`;
  return layout(c, {
    title: t.bandoTitle(cut(b.titolo, 70), dl), description: desc, path: 'bando/' + b.slug,
    noindex: closed && daysBetween(b.scadenza, TODAY) > 30, active: 'bandi', body,
    jsonld: [{ '@context': 'https://schema.org', '@type': 'BreadcrumbList', itemListElement: [
      { '@type': 'ListItem', position: 1, name: t.crumbBandi, item: abs(lang, 'bandi') },
      ...(tipo ? [{ '@type': 'ListItem', position: 2, name: tipo[lang].label, item: abs(lang, tipo.slug) }] : []),
      { '@type': 'ListItem', position: tipo ? 3 : 2, name: b.titolo, item: abs(lang, 'bando/' + b.slug) }] }],
  });
}

function operaPage(c, o, opere, open) {
  const { t, lang } = c;
  const discs = o.discipline.map(d => DISCIPLINE.find(x => x.key === d)).filter(Boolean);
  const desc = lang === 'en' && o.descrizioneEn ? o.descrizioneEn : o.descrizione;
  const descLang = lang === 'en' && !o.descrizioneEn && o.descrizione ? ' lang="it"' : '';
  const forArtist = open.filter(b => b.discipline.some(d => o.discipline.includes(d))).slice(0, 6);
  const more = opere.filter(x => x.id !== o.id)
    .sort((a, z) => (z.discipline.some(d => o.discipline.includes(d)) - a.discipline.some(d => o.discipline.includes(d))))
    .slice(0, 8);
  const fact = (k, v) => v ? `<div class="fact"><dt>${k}</dt><dd>${v}</dd></div>` : '';
  const discWords = discs.map(d => d[lang].noun).join(` ${t.and} `);
  const body = `
<article class="opera">
  <nav class="crumbs" aria-label="${lang === 'en' ? 'Breadcrumb' : 'Percorso'}"><a href="${c.u('')}#muro">${t.nav.wall}</a><span aria-hidden="true">/</span><span>${esc(o.titolo)}</span></nav>
  <div class="opera-grid">
    <figure class="opera-fig">
      <img src="${c.a(o.img.src)}" alt="${esc(o.titolo)}${o.artista ? ', ' + t.by + ' ' + esc(o.artista) : ''}" width="${o.img.w}" height="${o.img.h}">
    </figure>
    <div class="opera-info">
      <p class="kicker">${discs.map(d => esc(d[lang].label)).join(' · ')}</p>
      <h1>${esc(o.titolo)}</h1>
      <p class="artist">${esc(o.artista || t.anon)}</p>
      ${desc ? `<p class="opera-desc"${descLang}>${esc(desc)}</p>` : ''}
      <dl class="opera-facts">
        ${fact(t.technique, esc(o.tecnica))}
        ${fact(t.year, o.anno ? String(o.anno) : '')}
        ${fact(t.since, o.aggiunta ? c.date(o.aggiunta) : '')}
      </dl>
      <div class="opera-actions">
        ${o.instagram ? `<a class="btn" href="${esc(o.instagram)}" target="_blank" rel="noopener">${t.artistProfile} <span aria-hidden="true">↗</span></a>` : ''}
        <button type="button" class="btn btn-ghost btn-share" data-share data-title="${esc(o.titolo)}" data-copied="${esc(t.copied)}">${t.share}</button>
      </div>
      <p class="fine">${t.consentFine}</p>
    </div>
  </div>
</article>
${forArtist.length ? `<section class="band" aria-labelledby="per-te">
  <div class="band-head"><h2 id="per-te">${esc(t.forYouH(discWords || t.forArtists))}</h2>${discs[0] ? `<a href="${c.u(discs[0].slug)}">${t.allArrow}</a>` : ''}</div>
  <div class="strip">${forArtist.map(b => brick(c, b)).join('\n')}</div>
</section>` : ''}
${more.length ? `<section class="band"><div class="band-head"><h2>${t.moreWorks}</h2></div>${worksWall(c, more, { filters: false })}</section>` : ''}`;
  return layout(c, {
    title: `${o.titolo}${o.artista ? ' — ' + o.artista : ''} | THE WALL`,
    description: cut(t.operaDesc(o.titolo, o.artista, o.tecnica, desc), 160),
    path: 'opera/' + o.slug, active: '', body, image: o.img.src,
    jsonld: [{ '@context': 'https://schema.org', '@type': 'VisualArtwork', name: o.titolo, image: `${SITE}/${o.img.src}`,
      ...(o.artista ? { creator: { '@type': 'Person', name: o.artista, ...(o.instagram ? { sameAs: o.instagram } : {}) } } : {}),
      ...(o.tecnica ? { artMedium: o.tecnica } : {}), ...(o.anno ? { dateCreated: String(o.anno) } : {}), url: abs(lang, 'opera/' + o.slug) }],
  });
}

function privacyPage(c) {
  const { t, lang } = c;
  const P = t.privacy;
  const contact = PRIVACY_CONTACT ? P.contact(esc(PRIVACY_CONTACT)) : P.contactPending;
  const body = `
<section class="hero hero-compact">
  <h1>${P.h1}</h1>
  <p class="lede">${STATS ? P.ledeStats : P.lede}</p>
  <p class="fine">${P.updated(c.date(PRIVACY_DATE))}</p>
</section>
<section class="band">
  <div class="legal">
    ${(STATS ? [...P.sectionsStats, ...P.sections.slice(2)] : P.sections).map(x => `<section><h2>${x.h}</h2>${x.p.map(q => `<p>${q}</p>`).join('')}</section>`).join('\n    ')}
    <section><h2>${P.whoH}</h2><p>${contact}</p></section>
  </div>
</section>`;
  return layout(c, { title: `${P.h1} | THE WALL`, description: P.lede, path: 'privacy', active: '', body });
}

function archivePage(c, closed) {
  const { t, lang } = c;
  const body = `
<section class="hero hero-compact">
  <nav class="crumbs" aria-label="${lang === 'en' ? 'Breadcrumb' : 'Percorso'}"><a href="${c.u('bandi')}">${t.crumbBandi}</a><span aria-hidden="true">/</span><span>${t.crumbArch}</span></nav>
  <h1>${t.archH1}</h1>
  <p class="lede">${t.archLede}</p>
</section>
<section class="band"><div class="wall">${closed.map(b => brick(c, b)).join('\n')}</div></section>`;
  return layout(c, { title: t.archTitle, description: t.archDesc, path: 'bandi-scaduti', active: 'bandi', body });
}

// ---------------------------------------------------------------- scrittura

async function put(rel, html) {
  const file = path.join(OUT, rel);
  await mkdir(path.dirname(file), { recursive: true });
  await writeFile(file, html);
}
const pageFile = (lang, rel) => (lang === 'en' ? 'en/' : '') + rel;

const token = process.env.NOTION_TOKEN;
const [rawBandi, rawOpere] = await Promise.all([loadBandi(token), loadOpere(token)]);

const bandi = rawBandi
  .filter(b => b.titolo && b.stato !== 'Scartata')
  .map(b => ({ ...b, slug: slugFor(b.titolo, b.id), giorni: b.scadenza ? daysBetween(TODAY, b.scadenza) : null, discipline: b.discipline || [], offre: b.offre || [] }));
const byDeadline = (a, b) => (a.scadenza || '9999').localeCompare(b.scadenza || '9999');
for (const b of bandi) b.reg = regioneDi(b);
const open = bandi.filter(b => b.giorni === null || b.giorni >= 0).sort(byDeadline);
FOOT_REGIONS = regionCounts(open).slice(0, 4).map(x => x.r);
const REGION_PAGES = new Set(regionCounts(open).map(x => x.r.key));
const MONTH_PAGES = new Set(monthCounts(open).map(([k]) => k));
for (let i = 1; i <= 2; i++) { const d = new Date(TODAY + 'T00:00:00Z'); d.setUTCDate(1); d.setUTCMonth(d.getUTCMonth() - i); MONTH_PAGES.add(d.toISOString().slice(0, 7)); }
const closed = bandi.filter(b => b.giorni !== null && b.giorni < 0).sort((a, b) => b.scadenza.localeCompare(a.scadenza));

await rm(OUT, { recursive: true, force: true });
await mkdir(path.join(OUT, 'assets'), { recursive: true });
// Foglio di stile compresso: via commenti e spazi superflui (circa un terzo in meno da scaricare)
const css = (await readFile(path.join(ROOT, 'src', 'style.css'), 'utf8'))
  .replace(/\/\*[\s\S]*?\*\//g, '').replace(/\s+/g, ' ').replace(/\s*([{};,>])\s*/g, '$1').replace(/;}/g, '}').trim();
await writeFile(path.join(OUT, 'assets', 'style.css'), css);
await copyFile(path.join(ROOT, 'src', 'og-thewall.png'), path.join(OUT, 'assets', 'og-thewall.png'));
await copyFile(path.join(ROOT, 'src', 'og-thewall-en.png'), path.join(OUT, 'assets', 'og-thewall-en.png'));
await copyFile(path.join(ROOT, 'src', 'app.js'), path.join(OUT, 'assets', 'app.js'));
if (STATS) await copyFile(path.join(ROOT, 'src', 'count.js'), path.join(OUT, 'assets', 'count.js'));
await copyFile(path.join(ROOT, 'src', 'favicon.svg'), path.join(OUT, 'favicon.svg'));
// Caratteri serviti dal sito stesso: nessuna richiesta a Google Fonts, quindi nessun indirizzo IP dei visitatori a terzi.
await mkdir(path.join(OUT, 'assets', 'fonts'), { recursive: true });
for (const f of await readdir(path.join(ROOT, 'src', 'fonts'))) await copyFile(path.join(ROOT, 'src', 'fonts', f), path.join(OUT, 'assets', 'fonts', f));
await writeFile(path.join(OUT, 'assets', 'bricks-light.svg'), patternTile(false));
await writeFile(path.join(OUT, 'assets', 'bricks-dark.svg'), patternTile(true));

// Opere: solo Pubblicata + consenso + immagine. Un'immagine che non si scarica salta quell'opera, non la build.
const opere = [];
const skipped = [];
for (const o of rawOpere) {
  if (!o.titolo || o.stato !== 'Pubblicata') continue;
  if (!o.consenso) { skipped.push(`${o.titolo}: manca la casella "Consenso artista"`); continue; }
  if (!o.imageUrl && !o.file) { skipped.push(`${o.titolo}: manca l'immagine`); continue; }
  const item = { ...o, discipline: o.discipline || [], slug: slugFor(o.titolo, o.id) };
  try { item.img = await prepareImage(item); opere.push(item); }
  catch (e) { skipped.push(`${o.titolo}: ${e.message}`); }
}
opere.sort((a, b) => (b.evidenza - a.evidenza) || (b.aggiunta || '').localeCompare(a.aggiunta || ''));
for (const s of skipped) console.warn('Opera non pubblicata — ' + s);

for (const lang of LANGS) {
  const c0 = ctx(lang, 0), c1 = ctx(lang, 1), c2 = ctx(lang, 2);
  await put(pageFile(lang, 'index.html'), homePage(c0, open, opere));
  await put(pageFile(lang, 'carica-la-tua-opera/index.html'), uploadPage(c1, opere));
  await put(pageFile(lang, 'bandi/index.html'), bandiPage(c1, open));
  for (const x of TIPI) await put(pageFile(lang, `${x.slug}/index.html`), categoryPage(c1, { slug: x.slug, key: null, ...x[lang] }, open.filter(b => b.tipo === x.key), { tipo: false }, open));
  for (const d of DISCIPLINE) await put(pageFile(lang, `${d.slug}/index.html`), categoryPage(c1, { slug: d.slug, key: d.key, label: d[lang].label, h1: d[lang].h1, intro: T[lang].discIntro(d[lang].noun) }, open.filter(b => b.discipline.includes(d.key)), { disc: false }, open, opere));
  for (const s of SPECIALI) await put(pageFile(lang, `${s.slug}/index.html`), categoryPage(c1, { slug: s.slug, key: null, ...s[lang] }, open.filter(s.test), {}, open));
  await put(pageFile(lang, 'bandi-scaduti/index.html'), archivePage(c1, closed));
  await put(pageFile(lang, 'privacy/index.html'), privacyPage(c1));
  const t = T[lang];
  for (const { r } of regionCounts(open)) await put(pageFile(lang, `${regPath(r)}/index.html`), regionPage(c1, r, open));
  await put(pageFile(lang, 'bandi-per-regione/index.html'), indexPage(c1, { path: 'bandi-per-regione', h1: t.regIndexH1,
    lede: t.regIndexLede(open.filter(b => b.ambito === 'Italia').length), title: t.regIndexTitle, crumbLabel: t.byRegion,
    chips: regionChips(c1, open) + `<a class="chip chip-count" href="${c1.u('bandi-italia')}">${lang === 'en' ? 'All of Italy' : 'Tutta Italia'} <b>${open.filter(b => b.ambito === 'Italia').length}</b></a><a class="chip chip-count" href="${c1.u('bandi-internazionali')}">${t.abroad} <b>${open.filter(b => b.ambito !== 'Italia').length}</b></a>` }));
  for (const k of MONTH_PAGES) await put(pageFile(lang, `scadenze/${monthSlug(k)}/index.html`), monthPage(ctx(lang, 2), k, open, closed));
  await put(pageFile(lang, 'scadenze/index.html'), indexPage(c1, { path: 'scadenze', h1: t.monIndexH1, lede: t.monIndexLede,
    title: t.monIndexTitle, crumbLabel: t.byMonth, chips: monthChips(c1, open) }));
  for (const b of bandi) await put(pageFile(lang, `bando/${b.slug}/index.html`), bandoPage(c2, b, open));
  for (const o of opere) await put(pageFile(lang, `opera/${o.slug}/index.html`), operaPage(c2, o, opere, open));

  const cf = ctx(lang, 0);
  const recent = [...open].sort((a, b) => (b.segnalata || '').localeCompare(a.segnalata || '')).slice(0, 30);
  await put(pageFile(lang, 'feed.xml'), `<?xml version="1.0" encoding="UTF-8"?>\n<rss version="2.0"><channel><title>${esc(t.feedTitle)}</title><link>${abs(lang, 'bandi')}</link><description>${esc(t.feedDesc)}</description><language>${t.htmlLang}</language>\n${recent.map(b => `<item><title>${esc(b.titolo)}</title><link>${abs(lang, 'bando/' + b.slug)}</link><guid isPermaLink="false">${b.id}-${lang}</guid><pubDate>${new Date((b.segnalata || TODAY) + 'T07:00:00Z').toUTCString()}</pubDate><description>${esc(`${t.fDeadline} ${b.scadenza ? cf.date(b.scadenza) : t.notStated} · ${cf.quota(b.quota)} · ${cut(lang === 'en' ? (b.premioEn || b.premio) : b.premio, 200)}`)}</description></item>`).join('\n')}\n</channel></rss>\n`);
}

// 404: una sola pagina, nelle due lingue
await put('404.html', layout(ctx('it', 0), { title: T.it.nfTitle, description: T.it.nfTitle, path: '', noindex: true,
  body: `<section class="hero hero-compact"><h1>${T.it.nfH1}</h1><p class="lede">${T.it.nfP(SITE + '/', SITE + '/bandi/')}</p><p class="lede" lang="en">${T.en.nfH1} ${T.en.nfP(SITE + '/en/', SITE + '/en/bandi/')}</p></section>` }));

const hasOpen = test => open.some(test);
const LASTMOD = Object.fromEntries([...open.map(b => ['bando/' + b.slug, b.segnalata]), ...opere.map(o => ['opera/' + o.slug, o.aggiunta])].filter(([, d]) => d));
const paths = ['', 'bandi', 'carica-la-tua-opera', 'privacy', 'bandi-per-regione', 'scadenze',
  ...regionCounts(open).filter(x => x.n >= MIN_INDEX).map(x => regPath(x.r)),
  ...monthCounts(open).filter(([k, n]) => n >= MIN_INDEX && k >= monthKey(TODAY)).map(([k]) => 'scadenze/' + monthSlug(k)),
  ...TIPI.filter(x => hasOpen(b => b.tipo === x.key)).map(x => x.slug),
  ...DISCIPLINE.filter(d => hasOpen(b => b.discipline.includes(d.key))).map(d => d.slug),
  ...SPECIALI.filter(s => hasOpen(s.test)).map(s => s.slug),
  ...open.map(b => 'bando/' + b.slug),
  ...opere.map(o => 'opera/' + o.slug)];
await put('sitemap.xml', `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">\n${paths.flatMap(p => LANGS.map(l => `<url><loc>${abs(l, p)}</loc><lastmod>${LASTMOD[p] || TODAY}</lastmod><xhtml:link rel="alternate" hreflang="it" href="${abs('it', p)}"/><xhtml:link rel="alternate" hreflang="en" href="${abs('en', p)}"/></url>`)).join('\n')}\n</urlset>\n`);
await put('robots.txt', `User-agent: *\nAllow: /\nSitemap: ${SITE}/sitemap.xml\n`);
await put('bandi.json', JSON.stringify(open.map(({ id, slug, titolo, ente, tipo, ambito, discipline, offre, eta, scadenza, quota, link }) => ({ id, url: abs('it', 'bando/' + slug), url_en: abs('en', 'bando/' + slug), titolo, ente, tipo, ambito, discipline, offre, eta, scadenza, quota, link })), null, 1));

console.log(`Build ${TODAY}: ${opere.length} opere, ${open.length} bandi aperti, ${closed.length} scaduti, 2 lingue → dist/`);
