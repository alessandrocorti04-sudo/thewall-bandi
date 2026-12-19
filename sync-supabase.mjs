// Porta i bandi di THE WALL (database Notion, letti da build.mjs in data/bandi.json) nel database Supabase
// del sito officialthewall.com, tabella "bandi". Gira ogni mattina subito dopo la build.
//
// Regole:
// - un bando già presente sul sito del socio (stesso link, oppure stesso sito e titolo simile, oppure stessa scadenza
//   e titolo simile) NON viene aggiunto di nuovo;
// - le righe scritte da questo script (fonte = FONTE) vengono aggiornate se in Notion cambia qualcosa, e nascoste
//   (pubblicato = false) se in Notion il bando diventa "Scartata";
// - le righe inserite dal socio o dal suo agente non vengono mai toccate;
// - non cancella mai niente.
//
// Env: SUPABASE_SECRET_KEY (segreto GitHub). Senza chiave lo script non fa nulla ed esce senza errori.
// Prova senza scrivere: DRY_RUN=1, con SUPABASE_ROWS_FILE=percorso.json al posto della lettura da Supabase
// e BANDI_FILE=percorso.json al posto di data/bandi.json.

import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { REGIONI, PIU_REGIONI, regioneDi, cittaDi } from './regioni.mjs';

const ROOT = path.dirname(new URL(import.meta.url).pathname);
const cfg = JSON.parse(await readFile(path.join(ROOT, 'site.config.json'), 'utf8'));
const URL_SB = (cfg.supabaseUrl || '').replace(/\/$/, '');
const KEY = (process.env.SUPABASE_SECRET_KEY || '').trim();
const DRY = process.env.DRY_RUN === '1';
const FONTE = 'agente THE WALL';
const TZ = cfg.timezone || 'Europe/Rome';
const TODAY = process.env.TODAY || new Intl.DateTimeFormat('en-CA', { timeZone: TZ }).format(new Date());

if (!URL_SB || (!KEY && !DRY)) {
  console.log('Sync Supabase: chiave assente, salto (aggiungi il segreto SUPABASE_SECRET_KEY per attivarla).');
  process.exit(0);
}

// ---------------------------------------------------------------- confronto tra bandi

const strip = s => (s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
const normLink = u => strip(u).replace(/^https?:\/\//, '').replace(/^www\./, '').replace(/[#?].*$/, '').replace(/\/+$/, '');
const host = u => normLink(u).split('/')[0];
const STOP = new Set('il lo la i gli le di del della dei delle da in con per su tra fra a e o un una uno al alla ai agli alle the of for and to call open bando concorso premio edizione artisti artist artists 2026 2027 2028'.split(' '));
const words = s => new Set(strip(s).replace(/[^a-z0-9#]+/g, ' ').split(' ').filter(w => w.length > 1 && !STOP.has(w)));
function overlap(a, b) {
  const A = words(a), B = words(b);
  if (!A.size || !B.size) return 0;
  let n = 0; for (const w of A) if (B.has(w)) n++;
  return n / Math.min(A.size, B.size);
}
// Siti che pubblicano molti bandi diversi: lo stesso sito da solo non basta
const AGGREGATORI = new Set(['giovaniartisti.it', 'artapartofculture.net', 'artribune.com', 'exibart.com', 'drive.google.com', 'docs.google.com', 'arteaporte.com']);

function sameBando(ours, theirs) {
  if (ours.link && theirs.link && normLink(ours.link) === normLink(theirs.link)) return 'link';
  const ov = overlap(ours.titolo, theirs.titolo);
  const sameHost = ours.link && theirs.link && host(ours.link) === host(theirs.link);
  if (sameHost && !AGGREGATORI.has(host(ours.link)) && ov >= 0.3) return 'sito';
  if (ours.scadenza && ours.scadenza === theirs.scadenza && ov >= 0.4) return 'data+titolo';
  if (ov >= 0.75 && words(ours.titolo).size >= 3) return 'titolo';
  return null;
}

// ---------------------------------------------------------------- da Notion al formato del sito del socio

const CATEGORIA = {
  'Premio e concorso': 'Premio', 'Residenza': 'Residenza', 'Commissione e arte pubblica': 'Arte pubblica',
  'Mostra e festival': 'Mostra', 'Borsa e grant': 'Borsa di studio', 'Studio e spazi': 'Open call',
};
const cut = (s, n) => !s || s.length <= n ? (s || '') : s.slice(0, n).replace(/\s+\S*$/, '') + '…';

function luogo(b) {
  const ente = b.ente || '';
  if (b.ambito === 'Italia') {
    const reg = b.reg;
    const city = cittaDi(ente) || (ente.match(/([A-ZÀ-Ý][\p{L}'’ .-]{2,30}?) \(([A-Z]{2})\)/u) || [])[1]?.replace(/^(Comune di|Città di)\s+/, '');
    if (reg === PIU_REGIONI) return city ? `${city} e altre città` : 'Italia, più regioni';
    if (city) return city;
    const r = REGIONI.find(x => x.key === reg);
    return r ? r.it : 'Italia';
  }
  // Estero: prima città e primo paese conosciuti citati nell'ente, es. "Mall Galleries, Londra" -> "Londra, Regno Unito"
  const text = ente.split(';')[0];
  const city = firstOf(text, CITTA_ESTERO), country = firstOf(text, PAESI);
  const between = city && country ? text.slice(text.indexOf(city), text.indexOf(country)) : '';
  const near = city && country && text.indexOf(country) > text.indexOf(city) && between.length < 40 && !/\b(con|e|with|and)\b|;/.test(between);
  if (near && !city.includes(country)) return `${city}, ${country}`;
  if (city || country) return city || country;
  const segs = text.replace(/\([^()]*\)/g, '').split(',').map(x => x.trim()).filter(x => x && x.length <= 30 && /^[A-ZÀ-Ý]/.test(x) && !/\d/.test(x));
  return segs.length > 1 ? segs.pop() : 'Estero';
}
const PAESI = ['Regno Unito', 'Irlanda del Nord', 'Stati Uniti', 'USA', 'Arabia Saudita', 'Emirati Arabi', 'Paesi Bassi', 'Nuova Zelanda', 'Corea del Sud', 'Repubblica Ceca',
  'Austria', 'Germania', 'Francia', 'Spagna', 'Portogallo', 'Irlanda', 'Scozia', 'Inghilterra', 'Galles', 'Belgio', 'Svizzera', 'Grecia', 'Slovenia', 'Croazia', 'Polonia',
  'Bulgaria', 'Romania', 'Canada', 'Messico', 'Giappone', 'Cina', 'Taiwan', 'Australia', 'Danimarca', 'Svezia', 'Norvegia', 'Finlandia', 'Islanda', 'Ungheria', 'Serbia',
  'Turchia', 'Israele', 'Brasile', 'Argentina', 'Cile', 'Colombia', 'Panama', 'Venezuela', 'Estonia', 'Lettonia', 'Lituania', 'Lussemburgo', 'Malta', 'Cipro', 'Albania',
  'Montenegro', 'Ucraina', 'Georgia', 'Marocco', 'Tunisia', 'Egitto', 'Libano', 'Qatar', 'India', 'Sudafrica', 'Slovacchia'];
const CITTA_ESTERO = ['Londra', 'Parigi', 'Berlino', 'Amsterdam', 'Rotterdam', 'Bruxelles', 'Anversa', 'Vienna', 'Madrid', 'Barcellona', 'Valencia', 'Saragozza', 'Girona', 'Gijón',
  'Bilbao', 'Siviglia', 'Lisbona', 'Porto', 'Atene', 'New York', 'Brooklyn', 'Los Angeles', 'San Francisco', 'Chicago', 'Houston', 'Madison', 'Ann Arbor', 'Santa Fe', 'Tokyo',
  'Yokohama', 'Osaka', 'Seoul', 'Zurigo', 'Ginevra', 'Genève', 'Geneva', 'Basilea', 'Monaco di Baviera', 'Amburgo', 'Colonia', 'Lipsia', 'Dresda', 'Francoforte', 'Karlsruhe', 'Osnabruck',
  'Schwabach', 'Marsiglia', 'Lione', 'Bordeaux', 'Avallon', 'Copenaghen', 'Stoccolma', 'Oslo', 'Helsinki', 'Praga', 'Budapest', 'Varsavia', 'Cracovia', 'Lubiana', 'Zagabria',
  'Belgrado', 'Bucarest', 'Sofia', 'Burgas', 'Istanbul', 'Dublino', 'Edimburgo', 'Glasgow', 'Belfast', 'Ullapool', 'Waterford', 'Riyad', 'Dubai', 'Città del Messico',
  'Buenos Aires', 'Montréal', 'Toronto', 'Sydney', 'Melbourne', 'Panama City', 'Caracas', 'Hollabrunn'];
function firstOf(text, list) {
  let best = null, pos = Infinity;
  for (const w of list) { const m = new RegExp(`(^|[^\\p{L}])${w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![\\p{L}])`, 'u').exec(text); if (m && m.index < pos) { pos = m.index; best = w; } }
  return best;
}

function toRow(b) {
  return {
    titolo: cut(b.titolo, 200),
    ente: cut((b.ente || '').split(';')[0].split(' — ')[0], 160),
    luogo: luogo(b),
    scadenza: b.scadenza,
    categoria: CATEGORIA[b.tipo] || 'Open call',
    premio: cut(b.premio, 400),
    costo: b.quota === 0 ? 'Gratis' : (typeof b.quota === 'number' ? `${String(b.quota).replace('.', ',')} €` : ''),
    descrizione: cut(b.chi, 600),
    link: b.link || '',
    pubblicato: true,
    fonte: FONTE,
    automatico: true,
  };
}

// ---------------------------------------------------------------- Supabase

function headers(extra = {}) {
  // Chiavi nuove (sb_secret_…) solo in "apikey"; chiavi vecchie (service_role, un JWT) anche in Authorization
  const h = { apikey: KEY, 'Content-Type': 'application/json', ...extra };
  if (!KEY.startsWith('sb_')) h.Authorization = `Bearer ${KEY}`;
  return h;
}
async function sb(method, q, body, extra) {
  const res = await fetch(`${URL_SB}/rest/v1/${q}`, { method, headers: headers(extra), body: body ? JSON.stringify(body) : undefined });
  if (!res.ok) throw new Error(`Supabase ${method} ${q.split('?')[0]}: ${res.status} ${await res.text()}`);
  return res.status === 204 ? null : res.json().catch(() => null);
}

// ---------------------------------------------------------------- sincronizzazione

const bandi = JSON.parse(await readFile(process.env.BANDI_FILE || path.join(ROOT, 'data', 'bandi.json'), 'utf8'));
for (const b of bandi) b.reg = regioneDi(b);
const open = bandi.filter(b => b.titolo && b.link && b.scadenza && b.scadenza >= TODAY && b.stato !== 'Scartata');
const scartati = bandi.filter(b => b.stato === 'Scartata' && b.link);

const theirs = process.env.SUPABASE_ROWS_FILE
  ? JSON.parse(await readFile(process.env.SUPABASE_ROWS_FILE, 'utf8'))
  : await sb('GET', 'bandi?select=id,titolo,link,scadenza,fonte,ente,luogo,categoria,premio,costo,descrizione,pubblicato&limit=2000');
const nostre = theirs.filter(r => r.fonte === FONTE);
const loro = theirs.filter(r => r.fonte !== FONTE);

const toInsert = [], toUpdate = [], skipped = [];
const used = new Set();
// Fra le nostre righe sceglie la più somigliante (due bandi diversi possono avere lo stesso link)
function bestOf(b, rows) {
  let best = null, score = 0;
  for (const r of rows) {
    if (used.has(r.id) || !sameBando(b, r)) continue;
    const sc = overlap(b.titolo, r.titolo) + (normLink(b.link) === normLink(r.link) ? 1 : 0) + (b.scadenza === r.scadenza ? 0.5 : 0);
    if (sc > score) { score = sc; best = r; }
  }
  return best;
}
for (const b of open) {
  const row = toRow(b);
  const mine = bestOf(b, nostre);
  if (mine) {
    used.add(mine.id);
    const diff = Object.fromEntries(Object.entries(row).filter(([k, v]) => k !== 'fonte' && k !== 'automatico' && mine[k] !== undefined && mine[k] !== v
      && !(k === 'link' && normLink(v) === normLink(mine[k]))));
    if (Object.keys(diff).length) toUpdate.push({ id: mine.id, titolo: b.titolo, diff });
    continue;
  }
  const dup = loro.map(r => [r, sameBando(b, r)]).find(([, why]) => why);
  if (dup) { skipped.push(`${b.titolo}  =  ${dup[0].titolo}  [${dup[1]}]`); continue; }
  toInsert.push(row);
}
// Si nasconde una nostra riga solo se nessun bando aperto la usa e in Notion il suo bando è stato scartato
const toHide = nostre.filter(r => !used.has(r.id) && r.pubblicato !== false && scartati.some(b => sameBando(b, r)));

console.log(`Sync Supabase ${DRY ? '(prova, nessuna scrittura)' : ''}: ${open.length} bandi aperti in Notion, ${theirs.length} righe sul sito del socio (${nostre.length} nostre).`);
console.log(`  da aggiungere: ${toInsert.length} · da aggiornare: ${toUpdate.length} · da nascondere: ${toHide.length} · già presenti (del socio): ${skipped.length}`);
if (DRY || process.env.VERBOSE === '1') {
  for (const s of skipped) console.log('  = già presente:', s);
  for (const r of toInsert) console.log('  + aggiungo:', r.scadenza, '|', r.categoria, '·', r.luogo, '|', r.titolo, '|', r.costo);
  for (const u of toUpdate) console.log('  ~ aggiorno:', u.titolo, Object.keys(u.diff).join(', '));
  for (const r of toHide) console.log('  - nascondo:', r.titolo);
}
if (DRY && process.env.DUMP_FILE) { const { writeFile } = await import('node:fs/promises'); await writeFile(process.env.DUMP_FILE, JSON.stringify(toInsert)); }
if (DRY) process.exit(0);

// Il sito del socio non accetta due bandi con lo stesso link: a un bando diverso che condivide il link
// si aggiunge un'ancora (#titolo), che apre comunque la stessa pagina.
const slug = t => strip(t).replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40);
const taken = new Set(theirs.map(r => (r.link || '').toLowerCase()));
for (const r of toInsert) {
  if (taken.has(r.link.toLowerCase())) r.link = `${r.link.replace(/#.*$/, '')}#${slug(r.titolo)}`;
  taken.add(r.link.toLowerCase());
}
// A blocchi; se un blocco viene rifiutato si riprova uno per uno, così un solo bando non ferma gli altri
let added = 0;
const failed = [];
for (let i = 0; i < toInsert.length; i += 50) {
  const chunk = toInsert.slice(i, i + 50);
  try { await sb('POST', 'bandi', chunk, { Prefer: 'return=minimal' }); added += chunk.length; }
  catch {
    for (const r of chunk) {
      try { await sb('POST', 'bandi', [r], { Prefer: 'return=minimal' }); added++; }
      catch (e) { failed.push(`${r.titolo}: ${e.message.slice(0, 160)}`); }
    }
  }
}
console.log(`  aggiunti: ${added}${failed.length ? ` · non accettati: ${failed.length}` : ''}`);
for (const f of failed) console.log('  ! non accettato:', f);
for (const u of toUpdate) {
  try { await sb('PATCH', `bandi?id=eq.${encodeURIComponent(u.id)}&fonte=eq.${encodeURIComponent(FONTE)}`, u.diff, { Prefer: 'return=minimal' }); }
  catch (e) { console.log('  ! aggiornamento non accettato:', u.titolo, e.message.slice(0, 160)); }
}
for (const r of toHide) {
  try { await sb('PATCH', `bandi?id=eq.${encodeURIComponent(r.id)}&fonte=eq.${encodeURIComponent(FONTE)}`, { pubblicato: false }, { Prefer: 'return=minimal' }); }
  catch (e) { console.log('  ! non nascosto:', r.titolo, e.message.slice(0, 160)); }
}
console.log('Sync Supabase: fatto.');
