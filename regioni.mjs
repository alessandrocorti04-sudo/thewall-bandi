// Regioni italiane per le pagine "bandi d'arte in <regione>".
// La colonna Notion "Regione" ha la precedenza; se è vuota la regione si ricava dal testo dell'ente
// (città, provincia tra parentesi o nome della regione), prendendo il riferimento che compare per primo.

export const REGIONI = [
  { key: 'Lombardia', slug: 'lombardia', it: 'Lombardia', en: 'Lombardy', city: 'Milano', cityEn: 'Milan', in: 'in' },
  { key: 'Lazio', slug: 'lazio', it: 'Lazio', en: 'Lazio', city: 'Roma', cityEn: 'Rome', in: 'nel' },
  { key: 'Piemonte', slug: 'piemonte', it: 'Piemonte', en: 'Piedmont', city: 'Torino', cityEn: 'Turin', in: 'in' },
  { key: 'Veneto', slug: 'veneto', it: 'Veneto', en: 'Veneto', city: 'Venezia', cityEn: 'Venice', in: 'in' },
  { key: 'Emilia-Romagna', slug: 'emilia-romagna', it: 'Emilia-Romagna', en: 'Emilia-Romagna', city: 'Bologna', cityEn: 'Bologna', in: 'in' },
  { key: 'Toscana', slug: 'toscana', it: 'Toscana', en: 'Tuscany', city: 'Firenze', cityEn: 'Florence', in: 'in' },
  { key: 'Campania', slug: 'campania', it: 'Campania', en: 'Campania', city: 'Napoli', cityEn: 'Naples', in: 'in' },
  { key: 'Sicilia', slug: 'sicilia', it: 'Sicilia', en: 'Sicily', city: 'Palermo', cityEn: 'Palermo', in: 'in' },
  { key: 'Puglia', slug: 'puglia', it: 'Puglia', en: 'Apulia', city: 'Bari', cityEn: 'Bari', in: 'in' },
  { key: 'Liguria', slug: 'liguria', it: 'Liguria', en: 'Liguria', city: 'Genova', cityEn: 'Genoa', in: 'in' },
  { key: 'Sardegna', slug: 'sardegna', it: 'Sardegna', en: 'Sardinia', city: 'Cagliari', cityEn: 'Cagliari', in: 'in' },
  { key: 'Friuli-Venezia Giulia', slug: 'friuli-venezia-giulia', it: 'Friuli-Venezia Giulia', en: 'Friuli Venezia Giulia', city: 'Trieste', cityEn: 'Trieste', in: 'in' },
  { key: 'Trentino-Alto Adige', slug: 'trentino-alto-adige', it: 'Trentino-Alto Adige', en: 'Trentino-South Tyrol', city: 'Trento', cityEn: 'Trento', in: 'in' },
  { key: 'Umbria', slug: 'umbria', it: 'Umbria', en: 'Umbria', city: 'Perugia', cityEn: 'Perugia', in: 'in' },
  { key: 'Marche', slug: 'marche', it: 'Marche', en: 'Marche', city: 'Ancona', cityEn: 'Ancona', in: 'nelle' },
  { key: 'Abruzzo', slug: 'abruzzo', it: 'Abruzzo', en: 'Abruzzo', city: 'Pescara', cityEn: 'Pescara', in: 'in' },
  { key: 'Calabria', slug: 'calabria', it: 'Calabria', en: 'Calabria', city: 'Reggio Calabria', cityEn: 'Reggio Calabria', in: 'in' },
  { key: 'Basilicata', slug: 'basilicata', it: 'Basilicata', en: 'Basilicata', city: 'Matera', cityEn: 'Matera', in: 'in' },
  { key: 'Molise', slug: 'molise', it: 'Molise', en: 'Molise', city: 'Campobasso', cityEn: 'Campobasso', in: 'in' },
  { key: "Valle d Aosta", slug: 'valle-d-aosta', it: "Valle d'Aosta", en: 'Aosta Valley', city: 'Aosta', cityEn: 'Aosta', in: 'in' },
];
export const PIU_REGIONI = 'Più regioni';

// Parole che indicano una regione. Maiuscole volute: si cercano solo nomi propri.
export const WORDS = {
  'Lombardia': ['Lombardia', 'Milano', 'Bergamo', 'Bergamasca', 'Brescia', 'Como', 'Monza', 'Varese', 'Pavia', 'Cremona', 'Mantova', 'Lecco', 'Sondrio', 'Lodi', 'Valtellina'],
  'Lazio': ['Lazio', 'Roma', 'Viterbo', 'Latina', 'Frosinone', 'Rieti', 'Bellegra', 'Tivoli', 'Ostia'],
  'Piemonte': ['Piemonte', 'Torino', 'Torinese', 'Collegno', 'Novara', 'Asti', 'Cuneo', 'Alessandria', 'Biella', 'Vercelli', 'Langhe'],
  'Veneto': ['Veneto', 'Venezia', 'Mestre', 'Verona', 'Padova', 'Vicenza', 'Treviso', 'Rovigo', 'Belluno', 'Bassano'],
  'Emilia-Romagna': ['Emilia-Romagna', 'Emilia', 'Romagna', 'Bologna', 'Modena', 'Sassuolo', 'Parma', 'Reggio Emilia', 'Piacenza', 'Ferrara', 'Ravenna', 'Rimini', 'Cesena', 'Forlì', 'Faenza', 'Mercato Saraceno'],
  'Toscana': ['Toscana', 'Firenze', 'Pisa', 'Livorno', 'Lucca', 'Siena', 'Arezzo', 'Prato', 'Pistoia', 'Quarrata', 'Grosseto', 'Massa', 'Carrara', 'Sansepolcro', 'Arcidosso'],
  'Campania': ['Campania', 'Napoli', 'Salerno', 'Caserta', 'Avellino', 'Benevento'],
  'Sicilia': ['Sicilia', 'Palermo', 'Catania', 'Messina', 'Siracusa', 'Trapani', 'Agrigento', 'Ragusa'],
  'Puglia': ['Puglia', 'Bari', 'Lecce', 'Taranto', 'Foggia', 'Brindisi', 'Salento'],
  'Liguria': ['Liguria', 'Genova', 'La Spezia', 'Savona', 'Imperia', 'Sanremo'],
  'Sardegna': ['Sardegna', 'Cagliari', 'Sassari', 'Nuoro', 'Oristano', 'Alghero'],
  'Friuli-Venezia Giulia': ['Friuli', 'Trieste', 'Udine', 'Pordenone', 'Gorizia'],
  'Trentino-Alto Adige': ['Trentino', 'Alto Adige', 'Südtirol', 'Trento', 'Bolzano', 'Rovereto', 'Riva del Garda', 'Cavalese', 'Merano'],
  'Umbria': ['Umbria', 'Perugia', 'Terni', 'Todi', 'Spoleto', 'Assisi', 'Orvieto'],
  'Marche': ['Marche', 'Ancona', 'Pesaro', 'Urbino', 'Macerata', 'Ascoli', 'Fermo'],
  'Abruzzo': ['Abruzzo', 'Pescara', "L'Aquila", 'Chieti', 'Teramo'],
  'Calabria': ['Calabria', 'Reggio Calabria', 'Cosenza', 'Catanzaro', 'Crotone'],
  'Basilicata': ['Basilicata', 'Potenza', 'Matera', 'Pignola'],
  'Molise': ['Molise', 'Campobasso', 'Isernia'],
  "Valle d Aosta": ["Valle d'Aosta", 'Aosta'],
};
// Sigle di provincia tra parentesi, es. "(BS)"
const PROV = {
  'Lombardia': 'MI BG BS CO MB VA PV CR MN LC SO LO', 'Lazio': 'RM VT LT FR RI', 'Piemonte': 'TO NO AT CN AL BI VC VB',
  'Veneto': 'VE VR PD VI TV RO BL', 'Emilia-Romagna': 'BO MO PR RE PC FE RA RN FC', 'Toscana': 'FI PI LI LU SI AR PO PT GR MS',
  'Campania': 'NA SA CE AV BN', 'Sicilia': 'PA CT ME SR TP AG RG CL EN', 'Puglia': 'BA LE TA FG BR BT', 'Liguria': 'GE SP SV IM',
  'Sardegna': 'CA SS NU OR SU', 'Friuli-Venezia Giulia': 'TS UD PN GO', 'Trentino-Alto Adige': 'TN BZ', 'Umbria': 'PG TR',
  'Marche': 'AN PU MC AP FM', 'Abruzzo': 'PE AQ CH TE', 'Calabria': 'RC CS CZ KR VV', 'Basilicata': 'PZ MT', 'Molise': 'CB IS', 'Valle d Aosta': 'AO',
};

const esc = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const RULES = [];
for (const [reg, words] of Object.entries(WORDS)) for (const w of words) RULES.push([reg, new RegExp(`(^|[^\\p{L}])${esc(w)}(?![\\p{L}])`, 'u')]);
for (const [reg, codes] of Object.entries(PROV)) for (const c of codes.split(' ')) RULES.push([reg, new RegExp(`\\(${c}\\)`)]);

export function regioneDi(b) {
  if (b.ambito !== 'Italia') return null;
  if (b.regione) return b.regione;
  const text = `${b.ente || ''} · ${b.titolo || ''}`;
  let best = null, pos = Infinity;
  for (const [reg, re] of RULES) {
    const m = re.exec(text);
    if (m && m.index < pos) { pos = m.index; best = reg; }
  }
  return best;
}

// Mesi, per le pagine "bandi in scadenza a <mese>"
export const MESI = {
  it: ['gennaio', 'febbraio', 'marzo', 'aprile', 'maggio', 'giugno', 'luglio', 'agosto', 'settembre', 'ottobre', 'novembre', 'dicembre'],
  en: ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'],
};

// Il primo nome di città (non di regione) citato nel testo dell'ente: "Casa degli Artisti, Milano" -> "Milano"
const REGION_NAMES = new Set(['Lombardia','Lazio','Piemonte','Veneto','Emilia-Romagna','Emilia','Romagna','Toscana','Campania','Sicilia','Puglia','Liguria','Sardegna','Friuli','Trentino','Alto Adige','Südtirol','Umbria','Marche','Abruzzo','Calabria','Basilicata','Molise',"Valle d'Aosta",'Bergamasca','Torinese','Langhe','Valtellina','Salento']);
const CITY_RULES = [];
for (const words of Object.values(WORDS)) for (const w of words) if (!REGION_NAMES.has(w)) CITY_RULES.push([w, new RegExp(`(^|[^\\p{L}])${esc(w)}(?![\\p{L}])`, 'u')]);
export function cittaDi(text) {
  let best = null, pos = Infinity;
  for (const [w, re] of CITY_RULES) { const m = re.exec(text || ''); if (m && m.index < pos) { pos = m.index; best = w; } }
  return best;
}
