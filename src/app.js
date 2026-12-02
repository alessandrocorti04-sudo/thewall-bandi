// THE WALL — ricerca e filtri dei bandi (nessuna dipendenza)
(function () {
  var box = document.querySelector('[data-filters]');
  var wall = document.querySelector('[data-wall]');
  if (!box || !wall) return;

  var bricks = Array.prototype.slice.call(wall.querySelectorAll('.brick'));
  var countEl = document.querySelector('[data-count]');
  var labelEl = document.querySelector('[data-count-label]');
  var emptyEl = document.querySelector('[data-empty]');
  var activeEl = document.querySelector('[data-active]');
  var resets = Array.prototype.slice.call(document.querySelectorAll('[data-reset]'));
  var q = document.getElementById('q');
  var clearBtn = box.querySelector('[data-clear]');
  var sortSel = document.getElementById('ordina');
  var sheet = box.querySelector('[data-sheet]');
  var openBtn = box.querySelector('[data-open-filters]');
  var moreN = box.querySelector('[data-more-n]');
  var showBtn = box.querySelector('[data-show-btn]');
  var days = parseInt(box.dataset.days, 10) || 7;
  var TOGGLES = ['gratis', 'italia', 'giovani', 'presto'];
  function blank() { return { q: '', tipo: '', disc: '', gratis: false, italia: false, giovani: false, presto: false, sort: 'scad' }; }
  var state = blank();

  function norm(s) { return (s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, ''); }
  var today = new Date(); today.setHours(0, 0, 0, 0);
  var limit = new Date(today.getTime() + days * 86400000).toISOString().slice(0, 10);
  bricks.forEach(function (b) { b._text = norm(b.dataset.text); });

  function labelOf(attr, v) {
    var el = box.querySelector('[data-f="' + attr + '"][data-v="' + (window.CSS && CSS.escape ? CSS.escape(v) : v) + '"]');
    return el ? el.dataset.label : v;
  }

  function syncButtons() {
    box.querySelectorAll('[data-f]').forEach(function (c) { c.setAttribute('aria-pressed', String(state[c.dataset.f] === c.dataset.v)); });
    box.querySelectorAll('[data-t]').forEach(function (c) { c.setAttribute('aria-pressed', String(!!state[c.dataset.t])); });
    if (q && q.value !== state.q) q.value = state.q;
    if (clearBtn) clearBtn.hidden = !state.q;
    if (sortSel) sortSel.value = state.sort;
    var n = (state.tipo ? 1 : 0) + (state.disc ? 1 : 0);
    if (moreN) { moreN.hidden = !n; moreN.textContent = n; }
    if (openBtn) openBtn.classList.toggle('is-on', !!n);
  }

  function renderActive() {
    if (!activeEl) return;
    var items = [];
    if (state.q) items.push(['q', box.dataset.searchFor + ' “' + state.q + '”']);
    if (state.tipo) items.push(['tipo', labelOf('tipo', state.tipo)]);
    if (state.disc) items.push(['disc', labelOf('disc', state.disc)]);
    TOGGLES.forEach(function (k) {
      if (state[k]) { var el = box.querySelector('[data-t="' + k + '"]'); if (el) items.push([k, el.dataset.label]); }
    });
    activeEl.innerHTML = '';
    items.forEach(function (it) {
      var b = document.createElement('button');
      b.type = 'button'; b.className = 'active-chip'; b.dataset.key = it[0];
      b.setAttribute('aria-label', box.dataset.remove + ': ' + it[1]);
      b.textContent = it[1];
      var x = document.createElement('span'); x.setAttribute('aria-hidden', 'true'); x.textContent = '×';
      b.appendChild(x);
      activeEl.appendChild(b);
    });
    resets.forEach(function (r) { if (r.classList.contains('link-reset')) r.hidden = items.length < 2; });
  }

  function saveUrl() {
    if (!window.history || !history.replaceState) return;
    var p = new URLSearchParams();
    if (state.q) p.set('q', state.q);
    if (state.tipo) p.set('tipo', state.tipo);
    if (state.disc) p.set('disciplina', state.disc);
    TOGGLES.forEach(function (k) { if (state[k]) p.set(k, '1'); });
    if (state.sort !== 'scad') p.set('ordina', state.sort);
    var qs = p.toString();
    history.replaceState(null, '', location.pathname + (qs ? '?' + qs : '') + location.hash);
  }

  function apply() {
    var words = norm(state.q).split(/\s+/).filter(Boolean);
    var shown = 0;
    bricks.forEach(function (b) {
      var d = b.dataset;
      var ok = (!state.tipo || d.tipo === state.tipo)
        && (!state.disc || d.disc.split('|').indexOf(state.disc) !== -1)
        && (!state.gratis || d.gratis === '1')
        && (!state.italia || d.ambito === 'Italia')
        && (!state.giovani || d.giovani === '1')
        && (!state.presto || d.scad <= limit)
        && words.every(function (w) { return b._text.indexOf(w) !== -1; });
      b.hidden = !ok;
      if (ok) shown++;
    });
    var sorted = bricks.slice().sort(function (a, c) {
      return state.sort === 'added'
        ? (c.dataset.added || '').localeCompare(a.dataset.added || '')
        : a.dataset.scad.localeCompare(c.dataset.scad);
    });
    sorted.forEach(function (b) { wall.appendChild(b); });
    if (countEl) countEl.textContent = shown;
    if (labelEl) labelEl.textContent = shown === 1 ? labelEl.dataset.one : labelEl.dataset.many;
    if (emptyEl) emptyEl.hidden = shown !== 0;
    if (showBtn) showBtn.textContent = shown === 1 ? box.dataset.showOne : box.dataset.showMany.replace('{n}', shown);
    syncButtons(); renderActive(); saveUrl();
  }

  // Stato iniziale dall'indirizzo: /bandi/?q=residenza&gratis=1 si può condividere
  try {
    var params = new URLSearchParams(location.search);
    state.q = params.get('q') || '';
    state.tipo = params.get('tipo') || '';
    state.disc = params.get('disciplina') || '';
    TOGGLES.forEach(function (k) { state[k] = params.get(k) === '1'; });
    if (params.get('ordina') === 'added') state.sort = 'added';
    if (state.tipo && !box.querySelector('[data-f="tipo"][data-v="' + state.tipo.replace(/"/g, '') + '"]')) state.tipo = '';
    if (state.disc && !box.querySelector('[data-f="disc"][data-v="' + state.disc.replace(/"/g, '') + '"]')) state.disc = '';
  } catch (e) {}

  box.addEventListener('click', function (e) {
    var chip = e.target.closest('button.chip');
    if (!chip || chip.hasAttribute('data-open-filters')) return;
    if (chip.dataset.f) state[chip.dataset.f] = chip.dataset.v;
    else if (chip.dataset.t) state[chip.dataset.t] = !state[chip.dataset.t];
    apply();
  });
  if (activeEl) activeEl.addEventListener('click', function (e) {
    var b = e.target.closest('.active-chip'); if (!b) return;
    var k = b.dataset.key;
    if (k === 'q' || k === 'tipo' || k === 'disc') state[k] = ''; else state[k] = false;
    apply();
  });
  var timer;
  if (q) q.addEventListener('input', function () { clearTimeout(timer); timer = setTimeout(function () { state.q = q.value.trim(); apply(); }, 120); });
  var form = box.querySelector('[data-search-form]');
  if (form) form.addEventListener('submit', function (e) {
    e.preventDefault(); state.q = q.value.trim(); apply(); q.blur();
    var r = document.getElementById('risultati'); if (r && r.getBoundingClientRect().top > window.innerHeight * 0.6) r.scrollIntoView({ behavior: 'smooth' });
  });
  if (clearBtn) clearBtn.addEventListener('click', function () { state.q = ''; apply(); q.focus(); });
  if (sortSel) sortSel.addEventListener('change', function () { state.sort = sortSel.value; apply(); });
  resets.forEach(function (r) { r.addEventListener('click', function () { var s = state.sort; state = blank(); state.sort = s; apply(); }); });

  // "/" porta il cursore nella ricerca (come su molti siti), se non si sta già scrivendo
  document.addEventListener('keydown', function (e) {
    if (e.key === '/' && q && !/input|textarea|select/i.test((document.activeElement || {}).tagName || '')) { e.preventDefault(); q.focus(); }
  });

  // Tipo e disciplina: su telefono si aprono a tutto schermo, su computer si aprono sotto la ricerca
  var lastFocus = null;
  function isSheet() { return window.matchMedia('(max-width: 760px)').matches; }
  function openSheet() {
    lastFocus = document.activeElement;
    box.classList.add('is-open'); openBtn.setAttribute('aria-expanded', 'true');
    if (isSheet()) {
      document.documentElement.classList.add('sheet-lock');
      sheet.setAttribute('role', 'dialog'); sheet.setAttribute('aria-modal', 'true');
      var first = sheet.querySelector('[aria-pressed="true"], button'); if (first) first.focus();
    }
  }
  function closeSheet() {
    box.classList.remove('is-open'); openBtn.setAttribute('aria-expanded', 'false');
    document.documentElement.classList.remove('sheet-lock');
    sheet.removeAttribute('role'); sheet.removeAttribute('aria-modal');
    if (lastFocus && lastFocus.focus) lastFocus.focus();
  }
  if (openBtn && sheet) {
    openBtn.addEventListener('click', function () { box.classList.contains('is-open') ? closeSheet() : openSheet(); });
    sheet.querySelectorAll('[data-close-filters]').forEach(function (b) { b.addEventListener('click', closeSheet); });
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && box.classList.contains('is-open')) closeSheet(); });
    if (state.tipo || state.disc) { if (!isSheet()) { box.classList.add('is-open'); openBtn.setAttribute('aria-expanded', 'true'); } }
  }

  apply();
})();

// Filtro del muro delle opere per disciplina
(function () {
  var group = document.querySelector('[data-work-filters]');
  var works = document.querySelector('[data-works]');
  if (!group || !works) return;
  group.addEventListener('click', function (e) {
    var chip = e.target.closest('button.chip');
    if (!chip) return;
    var v = chip.dataset.v;
    group.querySelectorAll('button.chip').forEach(function (c) { c.setAttribute('aria-pressed', String(c === chip)); });
    works.querySelectorAll('.work').forEach(function (w) {
      w.hidden = !!v && w.dataset.disc.split('|').indexOf(v) === -1;
    });
  });
})();

// Condividi: menu del telefono dove c'è, altrimenti copia il link
(function () {
  document.querySelectorAll('[data-share]').forEach(function (btn) {
    var label = btn.textContent;
    function done(text) {
      btn.textContent = text;
      setTimeout(function () { btn.textContent = label; }, 2200);
    }
    btn.addEventListener('click', function () {
      var url = location.href.split('#')[0];
      if (navigator.share) {
        navigator.share({ title: btn.dataset.title || document.title, url: url }).catch(function () {});
        return;
      }
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(url).then(function () { done(btn.dataset.copied || 'Link copiato'); }, function () { done(url); });
      } else {
        done(url);
      }
    });
  });
})();
