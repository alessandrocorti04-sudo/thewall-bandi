// THE WALL — filtri e ricerca sul muro dei bandi (nessuna dipendenza)
(function () {
  var box = document.querySelector('[data-filters]');
  var wall = document.querySelector('[data-wall]');
  if (!box || !wall) return;

  var bricks = Array.prototype.slice.call(wall.querySelectorAll('.brick'));
  var countEl = document.querySelector('[data-count]');
  var labelEl = document.querySelector('[data-count-label]');
  var emptyEl = document.querySelector('[data-empty]');
  var q = document.getElementById('q');
  var sortSel = document.getElementById('ordina');
  var state = { q: '', tipo: '', disc: '', gratis: false, italia: false, giovani: false, sort: 'scad' };

  function norm(s) { return (s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, ''); }
  bricks.forEach(function (b) { b._text = norm(b.dataset.text); });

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
  }

  box.addEventListener('click', function (e) {
    var chip = e.target.closest('button.chip');
    if (!chip) return;
    if (chip.dataset.f) {
      state[chip.dataset.f] = chip.dataset.v;
      box.querySelectorAll('[data-f="' + chip.dataset.f + '"]').forEach(function (c) {
        c.setAttribute('aria-pressed', String(c === chip));
      });
    } else if (chip.dataset.t) {
      state[chip.dataset.t] = !state[chip.dataset.t];
      chip.setAttribute('aria-pressed', String(state[chip.dataset.t]));
    }
    apply();
  });
  if (q) q.addEventListener('input', function () { state.q = q.value; apply(); });
  if (sortSel) sortSel.addEventListener('change', function () { state.sort = sortSel.value; apply(); });

  var reset = document.querySelector('[data-reset]');
  if (reset) reset.addEventListener('click', function () {
    state = { q: '', tipo: '', disc: '', gratis: false, italia: false, giovani: false, sort: state.sort };
    if (q) q.value = '';
    box.querySelectorAll('[data-f]').forEach(function (c) { c.setAttribute('aria-pressed', String(c.dataset.v === '')); });
    box.querySelectorAll('[data-t]').forEach(function (c) { c.setAttribute('aria-pressed', 'false'); });
    apply();
  });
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
