// Crop Log page. The CSV format matches the crop-log plugin for Claude; keep the two in step.
(function () {
  'use strict';
  const FIELDS = ['id', 'logged_at', 'date', 'activity', 'crop', 'variety', 'location', 'amount', 'unit', 'lot',
    'ph', 'ec_ms_cm', 'temperature', 'temperature_unit', 'humidity_percent', 'product', 'rate', 'notes', 'corrects', 'status',
    'time', 'initials', 'action_taken'];
  const OLD_FIELDS = FIELDS.slice(0, 20); // files saved before the last three columns were added
  const ACTIVITIES = ['seeded', 'transplanted', 'watered', 'fed', 'sprayed', 'reading', 'problem', 'harvested', 'packed', 'shipped', 'cleaned', 'other',
    'water-test', 'manure', 'animals', 'washed', 'cooled', 'held'];
  const NAMES = { 'water-test': 'Water test', manure: 'Raw manure spread', animals: 'Animal signs', held: 'Put on hold' };
  const GROUPS = [['Growing', ['seeded', 'transplanted', 'watered', 'fed', 'sprayed', 'reading', 'manure']],
    ['Harvest and after', ['harvested', 'washed', 'cooled', 'packed', 'shipped']],
    ['Checks and problems', ['water-test', 'animals', 'problem', 'held', 'cleaned', 'other']]];
  const TIPS = {
    harvested: 'Look over the area first. Leave anything with droppings on it, or likely to be contaminated. Give the harvest a lot code.',
    washed: 'Washing does not remove every germ, and dirty water can spread them to clean produce. Under Readings, note the sanitizer and the level you measured.',
    cooled: 'Cold slows most germs but does not kill them. Note the temperature you measured. Keep cut leafy greens at 41 °F or below. Basil is damaged below about 54 °F.',
    packed: 'Keep the same lot code from harvest to box, so you can trace it later.',
    shipped: 'Write who it went to in Notes, and the lot code. That is how you find it again in a recall.',
    cleaned: 'Clean first, then sanitize. Dirt uses up sanitizer. In Notes, say what you cleaned. Under Readings, note the sanitizer.',
    'water-test': 'Enter the generic E. coli result as the amount, with the unit "E. coli per 100 mL". In Notes, say which water and what you use it for.',
    manure: 'For untreated manure only. Enter the location, so harvests there can be checked against the 90 and 120 day waits.',
    animals: 'Droppings, tracks or eaten plants. Say where, and what you did, such as marking off an area you will not harvest.',
    held: 'Enter the lot, and why it is on hold. When you decide what happens to it, use Correct to fill in what you did.',
    problem: 'Say what went wrong and what you did about it.',
  };
  const LIMITS = { amount: [0, Infinity, 'Amount'], ph: [0, 14, 'pH'], ec_ms_cm: [0, 50, 'EC'], temperature: [-60, 160, 'Temperature'], humidity_percent: [0, 100, 'Humidity'] };
  const KEY = 'recallwatch.croplog.v1';
  const $ = (id) => document.getElementById(id);
  const form = $('form');
  let rows = [], editing = null, showAll = false;

  const isoDay = (d) => [d.getFullYear(), String(d.getMonth() + 1).padStart(2, '0'), String(d.getDate()).padStart(2, '0')].join('-');
  const daysAgo = (n) => { const d = new Date(); d.setDate(d.getDate() - n); return isoDay(d); };
  const name = (a) => NAMES[a] || a[0].toUpperCase() + a.slice(1);

  function check(r) {
    const d = /^\d{4}-\d{2}-\d{2}$/.test(r.date) && new Date(r.date + 'T12:00:00Z');
    if (!d || isNaN(d) || d.toISOString().slice(0, 10) !== r.date) return 'Choose a valid date.';
    if (!ACTIVITIES.includes(r.activity)) return 'Choose what happened.';
    for (const [f, [low, high, label]] of Object.entries(LIMITS)) {
      if (r[f] === '') continue;
      if (!/^-?\d+(\.\d+)?$/.test(r[f])) return label + ' must be a plain number, like 5.9.';
      if (+r[f] < low || +r[f] > high) return label + ' of ' + r[f] + ' looks wrong. Please check it.';
    }
    if (!['', 'F', 'C'].includes(r.temperature_unit) || (r.temperature && !r.temperature_unit)) return 'Choose °F or °C for the temperature.';
    if (r.time && !/^([01]\d|2[0-3]):[0-5]\d$/.test(r.time)) return 'Enter the time like 14:30.';
    if (r.amount && !r.unit) return 'Add a unit for the amount, such as trays, lb or cases.';
    return '';
  }

  // The log as it stands now. If one entry was corrected on two devices, the later correction counts.
  function current(all) {
    const byId = new Map(all.map((r) => [r.id, r]));
    const replaced = new Set(all.map((r) => r.corrects).filter(Boolean));
    const latest = new Map();
    for (const r of all) {
      if (replaced.has(r.id)) continue;
      let root = r.id; const seen = new Set();
      while (byId.has(root) && byId.get(root).corrects && !seen.has(root)) { seen.add(root); root = byId.get(root).corrects; }
      const other = latest.get(root);
      if (!other || r.logged_at >= other.logged_at) latest.set(root, r);
    }
    const key = (r) => r.date + r.logged_at; // ties keep file order, newest first
    return [...latest.values()].filter((r) => r.status !== 'void').reverse().sort((a, b) => (key(a) === key(b) ? 0 : key(a) < key(b) ? 1 : -1));
  }

  const place = (r) => r.location.trim().toLowerCase();
  // What still needs attention on an entry. Keep in step with followups() in the plugin.
  function followUps(r, now) {
    const out = [];
    if (['problem', 'animals', 'held'].includes(r.activity) && !r.action_taken) out.push('Say what was done about this.');
    if (r.activity === 'water-test' && +r.amount > 0 && /coli/i.test(r.unit) && !r.action_taken)
      out.push('E. coli was found. Water that touches produce during or after harvest must have none in 100 mL. Say what was done.');
    if (r.activity === 'harvested' && place(r) && !r.action_taken) {
      const days = now.filter((m) => m.activity === 'manure' && place(m) === place(r) && m.date <= r.date)
        .map((m) => Math.round((Date.parse(r.date) - Date.parse(m.date)) / 864e5));
      const since = Math.min(...days);
      if (since < 90) out.push('Raw manure was spread here ' + since + ' days before harvest. The organic standard is 120 days if the crop touches soil, 90 if not.');
      else if (since < 120) out.push('Raw manure was spread here ' + since + ' days before harvest. That is under the organic standard of 120 days for crops that touch soil.');
    }
    return out;
  }

  function toCsv(all) {
    const cell = (v) => (/[",\r\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v);
    return [FIELDS, ...all.map((r) => FIELDS.map((f) => r[f]))].map((line) => line.map(cell).join(',')).join('\n') + '\n';
  }

  function fromCsv(text) {
    const table = []; let line = [], cell = '', quoted = false;
    text = text.replace(/^\uFEFF/, '');
    for (let i = 0; i < text.length; i++) {
      const c = text[i];
      if (quoted) {
        if (c !== '"') cell += c;
        else if (text[i + 1] === '"') { cell += '"'; i++; } else quoted = false;
      } else if (c === '"') quoted = true;
      else if (c === ',') { line.push(cell); cell = ''; }
      else if (c === '\n' || c === '\r') {
        if (c === '\r' && text[i + 1] === '\n') i++;
        line.push(cell); cell = ''; if (line.length > 1 || line[0]) table.push(line); line = [];
      } else cell += c;
    }
    if (quoted) throw new Error('The file looks cut off.');
    if (cell || line.length) { line.push(cell); table.push(line); }
    const head = table.length ? table[0].join() : '';
    const width = head === FIELDS.join() ? FIELDS.length : head === OLD_FIELDS.join() ? OLD_FIELDS.length : 0;
    if (!width) throw new Error('That file is not a crop log.');
    return table.slice(1).map((cells, n) => {
      if (cells.length !== width) throw new Error('Row ' + (n + 2) + ' has the wrong number of columns.');
      const r = Object.fromEntries(FIELDS.map((f, i) => [f, cells[i] || '']));
      const bad = check(r) || (!r.id || !['ok', 'void'].includes(r.status) ? 'It has no id or status.' : '');
      if (bad) throw new Error('Row ' + (n + 2) + ': ' + bad);
      return r;
    });
  }

  function load() {
    const text = localStorage.getItem(KEY);
    rows = text ? fromCsv(text) : [];
  }
  function store(added) {
    load(); // another tab may have saved since
    const next = rows.concat(added);
    localStorage.setItem(KEY, toCsv(next));
    rows = next;
  }
  function stamp(r) {
    const hex = [...crypto.getRandomValues(new Uint8Array(3))].map((b) => b.toString(16).padStart(2, '0')).join('');
    return { ...r, id: r.date.replace(/-/g, '') + '-' + hex, logged_at: new Date().toISOString().replace(/\.\d+Z$/, 'Z') };
  }

  function say(id, text, bad) { const m = $(id); m.textContent = text; m.classList.toggle('bad', !!bad); }
  function el(tag, text, cls) { const n = document.createElement(tag); if (text) n.textContent = text; if (cls) n.className = cls; return n; }
  const amount = (r) => (r.amount ? r.amount + ' ' + r.unit : '');
  const totals = (list) => {
    const sums = new Map();
    for (const r of list) if (r.amount) { const k = r.unit + '\u0000' + (r.crop || 'unnamed crop'); sums.set(k, (sums.get(k) || 0) + +r.amount); }
    return [...sums].map(([k, v]) => { const [u, c] = k.split('\u0000'); return +v.toFixed(3) + ' ' + u + ' ' + c; });
  };

  function card(r, now) {
    const box = el('article', '', 'entry');
    box.append(el('span', name(r.activity), 'tag ' + r.activity), ' ', el('span', r.date, 'muted'));
    box.append(el('div', [amount(r), r.crop, r.variety].filter(Boolean).join(' · ') || r.product || name(r.activity), 'what'));
    const facts = [r.location, r.lot && 'Lot ' + r.lot, r.ph && 'pH ' + r.ph, r.ec_ms_cm && 'EC ' + r.ec_ms_cm + ' mS/cm',
      r.temperature && r.temperature + ' °' + r.temperature_unit, r.humidity_percent && r.humidity_percent + '% humidity',
      r.product && 'Applied ' + r.product, r.rate && 'at ' + r.rate, r.time, r.initials && 'by ' + r.initials, r.corrects && 'Corrected'].filter(Boolean);
    if (facts.length) box.append(el('div', facts.join(' · '), 'muted'));
    if (r.notes) { const n = el('div', r.notes); n.style.whiteSpace = 'pre-wrap'; box.append(n); }
    if (r.action_taken) box.append(el('div', 'What was done: ' + r.action_taken));
    for (const t of followUps(r, now)) box.append(el('div', 'To do: ' + t, 'todo'));
    const actions = el('div', '', 'row');
    for (const [label, run] of [['Correct', () => edit(r)], ['Withdraw', () => withdraw(r)]]) {
      const b = el('button', label, 'ghost small'); b.type = 'button'; b.addEventListener('click', run);
      b.setAttribute('aria-label', label + ' ' + r.activity + ' entry from ' + r.date); actions.append(b);
    }
    box.append(actions);
    return box;
  }

  // Practice for a recall: does what was shipped match what was harvested, and is every buyer written down?
  function lotCheck(lot, hits, filtered) {
    const box = $('lot-check'); box.replaceChildren(); box.hidden = !lot || filtered || !hits.length;
    if (box.hidden) return;
    const sums = new Map();
    for (const r of hits) if (r.amount && ['harvested', 'shipped'].includes(r.activity)) {
      const k = r.unit.toLowerCase() + '\u0000' + (r.crop || 'unnamed crop').toLowerCase();
      const s = sums.get(k) || { harvested: 0, shipped: 0 }; s[r.activity] += +r.amount; sums.set(k, s);
    }
    const lines = [...sums].map(([k, s]) => {
      const [unit, crop] = k.split('\u0000'), left = +(s.harvested - s.shipped).toFixed(3), what = ' ' + unit + ' ' + crop;
      return +s.harvested.toFixed(3) + what + ' harvested, ' + +s.shipped.toFixed(3) + ' shipped. '
        + (left > 0 ? left + ' ' + unit + ' to account for.' : left < 0 ? 'More shipped than harvested. Check the entries.' : 'All accounted for.');
    });
    const nameless = hits.filter((r) => r.activity === 'shipped' && !r.notes).length;
    if (nameless) lines.push(nameless + (nameless === 1 ? ' shipment does' : ' shipments do') + ' not say who it went to.');
    if (hits.some((r) => r.activity === 'held' && !r.action_taken)) lines.push('This lot is on hold.');
    if (!lines.length) lines.push('No harvested or shipped amounts recorded for this lot.');
    const ul = el('ul'); ul.append(...lines.map((t) => el('li', t))); box.append(el('div', 'Lot check', 'sub'), ul);
  }

  function render() {
    const now = current(rows), lot = $('lot').value.trim().toLowerCase(), text = $('text').value.trim().toLowerCase();
    const hits = now.filter((r) => (!lot || r.lot.trim().toLowerCase() === lot) && (!text || FIELDS.map((f) => r[f]).join(' ').toLowerCase().includes(text)));
    const shown = showAll ? hits : hits.slice(0, 20);
    $('list').replaceChildren(...shown.map((r) => card(r, now)));
    lotCheck(lot, hits, !!text);
    $('all').hidden = shown.length === hits.length;
    $('count').textContent = !rows.length ? 'Nothing logged yet. Your entries will show up here.'
      : !hits.length ? 'No record found.' : hits.length + (hits.length === 1 ? ' entry' : ' entries') + (shown.length < hits.length ? ', newest 20 shown' : '');

    const open = now.map((r) => [r, followUps(r, now)]).filter(([, t]) => t.length), todo = $('todo');
    todo.replaceChildren(); todo.hidden = !open.length;
    if (open.length) {
      const ul = el('ul');
      ul.append(...open.slice(0, 10).map(([r, t]) => el('li', name(r.activity) + ', ' + r.date + (r.location ? ', ' + r.location : '') + ': ' + t.join(' '))));
      todo.append(el('h2', 'To follow up'), ul, el('p', (open.length > 10 ? 'Newest 10 of ' + open.length + '. ' : '') + 'Find the entry below and choose Correct to add what was done.', 'muted'));
    }

    const week = now.filter((r) => r.date >= daysAgo(6) && r.date <= daysAgo(0)), box = $('week');
    box.replaceChildren();
    if (!week.length) box.append(el('p', 'No entries this week.', 'muted'));
    else {
      const of = (a) => week.filter((r) => r.activity === a);
      const missing = week.filter((r) => ['harvested', 'packed', 'shipped'].includes(r.activity) && !r.lot).length;
      const parts = [['Harvested', totals(of('harvested'))], ['Seeded', totals(of('seeded'))],
        ['Problems', of('problem').map((r) => r.date + ': ' + ([r.location, r.crop, r.notes].filter(Boolean).join(', ') || 'no details'))],
        ['Needs a detail', missing ? [missing + (missing === 1 ? ' entry has' : ' entries have') + ' no lot, so lot lookup will miss it.'] : []]];
      box.append(el('p', week.length + (week.length === 1 ? ' entry' : ' entries') + ' on ' + new Set(week.map((r) => r.date)).size + ' of 7 days'));
      for (const [title, items] of parts) if (items.length) {
        const ul = el('ul'); ul.append(...items.map((t) => el('li', t))); box.append(el('div', title, 'sub'), ul);
      }
    }
    for (const [id, f] of [['crops', 'crop'], ['places', 'location'], ['units', 'unit'], ['lots', 'lot']])
      $(id).replaceChildren(...[...new Set(now.map((r) => r[f]).filter(Boolean))].map((v) => { const o = el('option'); o.value = v; return o; }));
  }

  function reset() {
    const initials = form.elements.initials.value;
    editing = null; form.reset(); form.elements.initials.value = initials; form.elements.date.value = daysAgo(0); tip();
    $('form-title').textContent = 'New entry'; $('save').textContent = 'Save entry'; $('cancel').hidden = true;
  }
  function tip() { $('tip').textContent = TIPS[form.elements.activity.value] || ''; }
  function edit(r) {
    reset(); editing = r;
    for (const f of FIELDS) if (form.elements[f]) form.elements[f].value = r[f] || (f === 'temperature_unit' ? 'F' : '');
    tip();
    $('more').open = !!(r.ph || r.ec_ms_cm || r.temperature || r.humidity_percent || r.variety || r.product || r.rate);
    $('form-title').textContent = 'Correct entry'; $('save').textContent = 'Save correction'; $('cancel').hidden = false;
    say('form-msg', 'The original stays in your downloaded file.');
    $('form-title').scrollIntoView({ block: 'center' }); form.elements.date.focus({ preventScroll: true });
  }
  function attempt(id, run) {
    try { run(); return true; } catch (e) {
      say(id, e.name === 'QuotaExceededError' ? 'Not saved. This browser is out of storage space. Download your log first.' : 'Not saved. ' + e.message, true);
      return false;
    }
  }
  function withdraw(r) {
    const reason = prompt('Why withdraw this entry? The original stays in your downloaded file.');
    if (reason === null) return;
    if (!reason.trim()) { say('form-msg', 'Not withdrawn. A reason is needed.', true); return; }
    if (attempt('form-msg', () => store([stamp({ ...r, notes: reason.trim(), corrects: r.id, status: 'void' })]))) {
      if (editing && editing.id === r.id) reset();
      say('form-msg', 'Entry withdrawn.'); render();
    }
  }

  form.addEventListener('submit', (ev) => {
    ev.preventDefault();
    const r = Object.fromEntries(FIELDS.map((f) => [f, form.elements[f] ? form.elements[f].value.trim() : '']));
    if (!r.temperature) r.temperature_unit = '';
    if (!editing && !r.time && r.date === daysAgo(0)) r.time = new Date().toTimeString().slice(0, 5);
    r.corrects = editing ? editing.id : ''; r.status = 'ok';
    const bad = check(r);
    if (bad) { say('form-msg', bad, true); return; }
    const was = editing;
    if (attempt('form-msg', () => store([stamp(r)]))) { reset(); say('form-msg', was ? 'Correction saved.' : 'Saved.'); render(); }
  });
  $('cancel').addEventListener('click', () => { reset(); say('form-msg', ''); });
  for (const id of ['lot', 'text']) $(id).addEventListener('input', () => { showAll = false; render(); });
  $('all').addEventListener('click', () => { showAll = true; render(); });
  $('export').addEventListener('click', () => {
    if (!rows.length) { say('copy-msg', 'There is nothing to download yet.', true); return; }
    const a = el('a'); a.href = URL.createObjectURL(new Blob(['\uFEFF' + toCsv(rows)], { type: 'text/csv' }));
    a.download = 'crop-log-' + daysAgo(0) + '.csv'; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    say('copy-msg', 'Download started. Keep the file somewhere private.');
  });
  $('import').addEventListener('change', async (ev) => {
    const file = ev.target.files[0]; if (!file) return;
    let text;
    try { text = await file.text(); } catch (_) { say('copy-msg', 'That file could not be read. Nothing was added.', true); return; } finally { ev.target.value = ''; }
    attempt('copy-msg', () => {
      const incoming = fromCsv(text); load();
      const mine = new Map(rows.map((r) => [r.id, r])), added = new Map(); let different = 0;
      for (const r of incoming) {
        if (!mine.has(r.id)) { if (!added.has(r.id)) added.set(r.id, r); }
        else if (FIELDS.some((f) => mine.get(r.id)[f] !== r[f])) different++;
      }
      store([...added.values()]);
      say('copy-msg', added.size + ' added.' + (different ? ' ' + different + ' did not match your copy, so yours were kept.' : ''), !!different); render();
    });
  });
  window.addEventListener('storage', (e) => { if (e.key === KEY || e.key === null) { try { load(); render(); } catch (_) { /* keep the last good view */ } } });

  form.elements.activity.append(...GROUPS.map(([label, list]) => {
    const g = el('optgroup'); g.label = label;
    g.append(...list.map((a) => { const o = el('option', name(a)); o.value = a; return o; })); return g;
  }));
  form.elements.activity.addEventListener('change', tip);
  reset();
  try { load(); } catch (e) { say('form-msg', 'Your saved log could not be read (' + e.message + '). Nothing was changed.', true); }
  render();
})();
