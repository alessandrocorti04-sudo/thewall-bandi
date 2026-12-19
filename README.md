# THE WALL — il muro delle opere e dei bandi d'arte

Sito pubblico con due parti, entrambe lette da Notion e ricostruite ogni mattina:

- **Il muro** (home): le opere del database **"Opere — THE WALL"**, con una pagina per opera in `/opera/…/` che suggerisce i bandi aperti della stessa disciplina.
- **I bandi** (`/bandi/` e pagine per categoria): il database **"Open call artisti — THE WALL"**. I bandi nuovi compaiono, quelli scaduti passano in archivio.

## Come si pubblica un'opera

1. In Notion apri **Opere — THE WALL** e aggiungi una riga.
2. Compila Titolo, Artista, Disciplina, carica **una** immagine in "Immagine" (JPG o PNG, meglio sotto i 2 MB, almeno 1200 px sul lato lungo). Tecnica, Anno, Descrizione, Instagram sono facoltativi.
3. Spunta **Consenso artista** solo quando l'artista ha dato il permesso scritto a pubblicare immagine e nome.
4. Metti **Stato → Pubblicata**. Il mattino dopo l'opera è sul muro (o subito, con *Actions → Run workflow*).
5. **In evidenza** = l'opera apre la home (le prime tre). Per togliere un'opera: **Stato → Ritirata**.

Il database delle opere va collegato alla connessione Notion "THE WALL sito" una volta sola (`•••` → Connessioni). Se non è collegato, il sito esce lo stesso ma senza opere, e nel log di Actions compare un avviso.

## Candidature degli artisti e pannello

La pagina `/carica-la-tua-opera/` (e un blocco in home) porta al **modulo Google "Candidatura artisti"**. Il link è in `site.config.json` → `"uploadFormUrl"`.

Il pannello amministratore è in Notion, pagina **Pannello THE WALL** (dentro "FOLLIA ARTE — regia"):
- ogni mattina un task di Claude copia le nuove risposte del modulo nel database **Artisti** con Stato "Nuova candidatura";
- chi gestisce mette Confermato o Scartato; per i Confermati Claude prepara in Gmail una bozza con il link per caricare le opere (non la invia);
- le opere caricate finiscono in **Opere — THE WALL**, collegate alla scheda dell'artista: si spunta il consenso e si mette Pubblicata.

## Privacy e cookie

Il sito non usa cookie né strumenti di tracciamento, quindi non serve il banner dei cookie: basta l'informativa su `/privacy/` (link nel piè di pagina). Anche i caratteri sono ospitati sul sito (`src/fonts`), così le visite non passano da Google Fonts.
- L'indirizzo per le richieste privacy va in `site.config.json` → `"privacyContact"`.
- **Statistiche senza cookie (GoatCounter)**: si accendono scrivendo il codice del sito in `site.config.json` → `"goatcounterCode"` (es. `"thewall"` per thewall.goatcounter.com). Lo script è servito dal sito (`src/count.js`), conta le pagine viste e i clic su "Vai al bando ufficiale" e "Candidati ora"; la pagina privacy si aggiorna da sola. Per non contare le proprie visite: aprire una volta il sito con `#toggle-goatcounter` in fondo all'indirizzo.
- **Se un giorno si aggiungono video incorporati, mappe o pixel social**, la pagina privacy va aggiornata e per i servizi che tracciano serve il consenso (banner). Meglio scegliere statistiche senza cookie.

## Bandi anche su officialthewall.com (sito del socio)

Ogni mattina, dopo la build, `sync-supabase.mjs` scrive i bandi aperti di Notion nella tabella `bandi` del database Supabase di officialthewall.com.
- Un bando che il socio ha già (stesso link, oppure stesso sito o stessa scadenza con titolo simile) non viene aggiunto.
- Le righe scritte da qui hanno `fonte = "agente THE WALL"`: vengono aggiornate quando cambia qualcosa in Notion e nascoste (`pubblicato = false`) se il bando diventa "Scartata". Le righe del socio non vengono mai toccate; niente viene mai cancellato.
- Serve il segreto `SUPABASE_SECRET_KEY` (Supabase → Project Settings → API Keys → chiave segreta). Senza, il passo non fa nulla. L'indirizzo del database è in `site.config.json` → `supabaseUrl`.
- Prova senza scrivere: `DRY_RUN=1 node sync-supabase.mjs` (con `SUPABASE_ROWS_FILE` e `BANDI_FILE` per lavorare su file locali).

## Pagine per regione e per mese (per Google)

- `/bandi-arte-<regione>/` (es. `/bandi-arte-lombardia/`) e l'indice `/bandi-per-regione/`. La regione viene dalla colonna Notion **Regione**; se è vuota il sito la ricava dalla città dell'ente (`regioni.mjs`). "Più regioni" = bandi nazionali, mostrati in tutte le pagine regione.
- `/scadenze/<mese-anno>/` (es. `/scadenze/gennaio-2027/`) e l'indice `/scadenze/`.
- Le pagine con meno di 3 bandi aperti esistono ma non vanno su Google (`noindex`) e non stanno nella sitemap, finché non si riempiono.
- Ogni pagina bando rimanda alla sua regione e al suo mese. In home, finché il muro ha meno di 12 opere, si parte dai bandi; da 12 opere in su si parte dal muro.
- Anteprima per i link condivisi: `src/og-thewall.png` e `src/og-thewall-en.png`.

## Ricerca dei bandi

In cima a `/bandi/` c'è la barra di ricerca grande, i filtri veloci (Gratuiti, In Italia, Per giovani artisti, Scadono entro 7 giorni) e "Tipo e disciplina", che su telefono si apre a tutto schermo. I filtri scelti finiscono nell'indirizzo, quindi una ricerca si può condividere: per esempio `/bandi/?q=residenza&gratis=1`. Il tasto `/` porta il cursore nella ricerca.

## Italiano e inglese

- Italiano alla radice (`/bandi/`), inglese sotto `/en/` (`/en/bandi/`): stessi indirizzi, con il pulsante **IT / EN** in alto che porta alla stessa pagina nell'altra lingua. Google riceve i collegamenti tra le due versioni (hreflang) e la sitemap le contiene tutte e due.
- I testi fissi del sito sono in **`i18n.mjs`**: per cambiare una scritta si modifica lì, in tutte e due le lingue.
- I contenuti in inglese vengono da colonne Notion apposite: **Cosa si ottiene EN** e **Chi puo partecipare EN** (bandi), **Descrizione EN** (opere). Se sono vuote la pagina inglese mostra il testo italiano con l'avviso "This summary is still in Italian".

## Come funziona

```
Task giornaliero di Claude  →  database Notion  →  GitHub Action (ogni mattina)  →  sito online
  (trova e classifica i bandi)    (Stato ≠ Scartata)    (node build.mjs)               (GitHub Pages)
```

- Va sul sito ogni bando con **Stato diverso da "Scartata"** e scadenza da oggi in poi.
- Per togliere un bando dal sito basta mettere **Stato → Scartata** in Notion: sparisce alla build successiva.
- I bandi scaduti restano come pagina (con avviso "chiuso" e bandi simili) e finiscono in `/bandi-scaduti/`.

## Categorie (colonne Notion)

| Colonna | Valori | Sul sito |
|---|---|---|
| **Tipo** (una sola) | Premio e concorso · Residenza · Commissione e arte pubblica · Mostra e festival · Borsa e grant · Studio e spazi | pagine `/premi-e-concorsi/`, `/residenze-artistiche/`, … e filtro "Tipo" |
| **Disciplina** (più valori) | Visual art · Street art · Fumetto e pop art · Scultura · Audio e sound art · Performance · Digitale e new media | pagine `/street-art/`, `/scultura/`, … e filtro "Disciplina" |
| **Cosa offre** (più valori) | Denaro · Mostra · Residenza · Produzione coperta · Viaggio e alloggio · Visibilita | etichette sulle card |
| **Limite di eta** | Under 30 · Under 35 · Under 40 · Nessun limite | pagina `/giovani-artisti/` e filtro |
| **Ambito** | Italia · Internazionale | pagine `/bandi-italia/`, `/bandi-internazionali/` |
| **Quota di iscrizione** | numero, 0 = gratis | pagina `/bandi-gratuiti/` e filtro "Gratis" |
| **Scadenza** | data | contatore giorni, pagina `/in-scadenza/` |

Le pagine per categoria servono a Google: chi cerca "residenze artistiche 2027" o "bandi street art" atterra direttamente sulla bacheca giusta.

## Mettere il sito online (una volta sola, ~20 minuti)

1. **Token Notion** — vai su <https://www.notion.so/profile/integrations> → *Nuova integrazione* → tipo *Interna*, nome "THE WALL sito", permesso **solo lettura contenuti**. Copia il token (inizia con `ntn_`).
2. **Collega il database** — apri "Open call artisti — THE WALL" in Notion → `•••` in alto a destra → *Connessioni* → aggiungi "THE WALL sito".
3. **Repository GitHub** — crea un repository (anche privato) e carica tutti i file di questa cartella.
4. **Segreto** — nel repository: *Settings → Secrets and variables → Actions → New repository secret*, nome `NOTION_TOKEN`, valore il token del punto 1.
5. **Pages** — *Settings → Pages → Source: GitHub Actions*.
6. **Primo avvio** — *Actions → Aggiorna sito bandi → Run workflow*. Dopo un paio di minuti il sito è su `https://<utente>.github.io/<repository>/`.

### Dominio proprio (consigliato per Google)
*Settings → Pages → Custom domain*, poi in *Settings → Secrets and variables → Actions → Variables* crea `SITE_URL` con l'indirizzo completo (es. `https://bandi.thewall.it`). Serve per canonical, sitemap e feed.

### Dopo la pubblicazione
- Registra il sito su **Google Search Console** e invia `sitemap.xml`.
- In `site.config.json` metti l'email a cui gli enti mandano le call (`"email"`): finché è vuota il pulsante "Pubblica una call" resta disattivato.

## Lavorare in locale

```bash
node build.mjs                       # usa data/bandi.json (snapshot) se non c'è NOTION_TOKEN
NOTION_TOKEN=ntn_xxx node build.mjs  # legge Notion e aggiorna lo snapshot
python3 -m http.server -d dist 8000  # apri http://localhost:8000
```

Nessuna dipendenza da installare: serve solo Node 18 o superiore.

## File

- `build.mjs` — legge Notion, genera `dist/` (home, una pagina per bando, categorie, archivio, `sitemap.xml`, `robots.txt`, `feed.xml`, `bandi.json`).
- `src/style.css`, `src/app.js` — stile (design system THE WALL) e filtri/ricerca lato browser.
- `site.config.json` — URL del sito, email, ID del database Notion.
- `data/bandi.json` — ultima copia dei dati, usata quando Notion non è raggiungibile.
- `.github/workflows/aggiorna-sito.yml` — build e pubblicazione ogni giorno alle 06:17 UTC.

Se Notion restituisce zero bandi (token sbagliato, database non collegato) la build si ferma e resta online la versione del giorno prima.
