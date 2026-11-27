function startApp() {
applyTexts();
const $ = s => document.querySelector(s);
const TYPE_NAME = { topic: 'Тема', region: 'Регион', country: 'Страна', age: 'Возраст', format: 'Формат' };
const REGION_ALL = 'Вся Россия (онлайн)';

/* ---------- словарь тегов ---------- */
const norm = s => s.toLowerCase().replace(/ё/g, 'е').replace(/[–—]/g, '-');
const stem = w => (w.length > 6 ? w.slice(0, -2) : w.length > 4 ? w.slice(0, -1) : w);
const keyOf = ws => ws.map(w => stem(norm(w))).join(' ');

const BY_KEY = new Map();   // нормализованная фраза -> тег
const NAMES = [];           // варианты для подсказок: что вставляется в строку
TAG_DEFS.forEach(t => {
  [t.label, ...(t.aliases || [])].forEach(n => {
    if (n.includes('/')) return; // названия со «/» вставлять нельзя, вместо них синонимы
    const k = keyOf(n.split(/\s+/));
    if (!BY_KEY.has(k)) BY_KEY.set(k, t);
    NAMES.push({ name: n, nrm: norm(n), tag: t });
  });
});

/* ---------- разбор строки ---------- */
function tokenize(s) {
  const r = [], re = /[^\s,;]+/g;
  let m;
  while ((m = re.exec(s))) r.push({ w: m[0], s: m.index, e: m.index + m[0].length });
  return r;
}
function parse(text, typingLast) {
  const tk = tokenize(text), out = [];
  let i = 0;
  while (i < tk.length) {
    let hit = null;
    for (let n = Math.min(4, tk.length - i); n >= 1; n--) {
      const t = BY_KEY.get(keyOf(tk.slice(i, i + n).map(x => x.w)));
      if (t) { hit = { t, n }; break; }
    }
    if (hit) {
      out.push({ kind: 'tag', tag: hit.t, s: tk[i].s, e: tk[i + hit.n - 1].e });
      i += hit.n;
    } else if (/^\d{1,2}$/.test(tk[i].w) && +tk[i].w > 0) {
      /* возраст числом: «15» или «15 лет» */
      const n = +tk[i].w, nx = tk[i + 1], len = nx && /^(лет|года|год)$/i.test(nx.w) ? 2 : 1;
      out.push({ kind: 'tag', tag: { type: 'age', label: n + ' лет', min: n, max: n }, s: tk[i].s, e: tk[i + len - 1].e });
      i += len;
    } else {
      const x = tk[i], last = i === tk.length - 1;
      const partial = last && NAMES.some(n => n.nrm.startsWith(norm(x.w) + ' '));
      const kind = last && (typingLast || partial) ? 'typing' : x.w.length < 3 ? 'skip' : 'unknown';
      out.push({ kind, w: x.w, s: x.s, e: x.e });
      i++;
    }
  }
  return out;
}

/* ---------- подсказки ---------- */
function suggest(ta) {
  const head = ta.value.slice(0, ta.selectionStart);
  if (!head.trim() || /[\s,;]$/.test(head)) return null;
  const hs = parse(head, false), lastSeg = hs[hs.length - 1];
  if (lastSeg && lastSeg.kind === 'tag' && lastSeg.e === head.length) return null; /* слово уже стало тегом, подсказка не нужна */
  const tk = tokenize(head);
  const used = new Set(parse(ta.value, false).filter(x => x.kind === 'tag').map(x => x.tag));
  for (let k = Math.min(3, tk.length); k >= 1; k--) {
    const frag = norm(tk.slice(-k).map(x => x.w).join(' '));
    let c = NAMES.filter(n => !used.has(n.tag) && n.nrm.startsWith(frag) && n.nrm !== frag);
    if (!c.length && k === 1) {
      c = NAMES.filter(n => !used.has(n.tag) && n.nrm !== frag && n.nrm.split(/\s+/).some(w => w.startsWith(frag)));
    }
    const seen = new Set();
    c = c.filter(n => !seen.has(n.tag) && seen.add(n.tag)).slice(0, 8);
    if (c.length) return { start: tk[tk.length - k].s, items: c };
  }
  return null;
}

/* ---------- поиск ---------- */
const esc = s => s.replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
/* strict: в запросе есть «очно» без «онлайн», тогда регион должен быть указан у фонда прямо */
function fundHas(f, t, strict) {
  if (t.type === 'topic') return f.tags.includes(t.label);
  if (t.type === 'region' || t.type === 'country') {
    return f.regions.includes(t.value) ||
      (!strict && f.regions.includes(REGION_ALL) && f.formats.includes('Онлайн') && !(f.except || []).includes(t.value));
  }
  if (t.type === 'format') return f.formats.includes(t.value);
  if (t.type === 'age') return f.age.min <= t.max && t.min <= f.age.max;
  return false;
}
function freeText(f, w) {
  const hay = norm([f.name, f.cat, f.short, ...(f.kw || [])].join(' '));
  return hay.includes(stem(norm(w)));
}
function searchFunds(tags, unknown) {
  const byType = {};
  tags.forEach(t => (byType[t.type] ||= []).push(t));
  const strict = tags.some(t => t.type === 'format' && t.value === 'Очно') && !tags.some(t => t.type === 'format' && t.value === 'Онлайн');
  return FUNDS.filter(f =>
    Object.entries(byType).every(([type, ts]) =>
      type === 'topic' ? ts.every(t => fundHas(f, t, strict)) : ts.some(t => fundHas(f, t, strict))) &&
    unknown.every(u => freeText(f, u.w)));
}

/* ---------- элементы ---------- */
const ta = $('#q'), mirror = $('#mirror'), sug = $('#sug'), note = $('#note');
let sgState = null, sgActive = -1;

function renderMirror(text, segs) {
  let pos = 0, h = '';
  segs.forEach(sg => {
    if (sg.kind !== 'tag' && sg.kind !== 'unknown') return;
    h += esc(text.slice(pos, sg.s));
    const inner = esc(text.slice(sg.s, sg.e));
    h += sg.kind === 'tag' ? `<span class="t t-${sg.tag.type}">${inner}</span>` : `<span class="u">${inner}</span>`;
    pos = sg.e;
  });
  mirror.innerHTML = h + esc(text.slice(pos)) + '​';
}

function tagChips(arr, type, hits) {
  const shown = arr.slice(0, 3);
  return shown.map(x => `<span class="tag t-${type}${hits.has(x) ? ' hit' : ''}">${esc(x)}</span>`).join('') +
    (arr.length > 3 ? `<span class="tag">+${arr.length - 3}</span>` : '');
}

function run() {
  ta.style.height = 'auto';
  ta.style.height = ta.scrollHeight + 'px';
  const text = ta.value;
  const typing = document.activeElement === ta && ta.selectionStart === text.length && ta.selectionEnd === text.length;
  const segs = parse(text, typing);
  renderMirror(text, segs);

  const active = text.trim().length > 0;
  $('#clear').hidden = !active;
  $('#hero').classList.toggle('compact', active);
  $('#sugg').hidden = active;
  $('#results').hidden = !active;

  const unknown = segs.filter(s => s.kind === 'unknown');
  const tags = [...new Set(segs.filter(s => s.kind === 'tag').map(s => s.tag))];

  /* заметка про отсутствующие теги */
  if (unknown.length) {
    note.hidden = false;
    note.innerHTML = unknown.map(u => {
      const p = norm(u.w).slice(0, Math.min(4, u.w.length));
      const sim = NAMES.filter(n => n.nrm.includes(p)).filter((n, i, a) => a.findIndex(x => x.tag === n.tag) === i).slice(0, 4);
      return `<div><b>Тега «${esc(u.w)}» нет в базе.</b> Ищу это слово в описаниях фондов.</div>` +
        (sim.length
          ? `<div class="sim">Похожие теги: ${sim.map(n => `<button class="chip" type="button" data-s="${u.s}" data-e="${u.e}" data-ins="${esc(n.name)}">${esc(n.name)}</button>`).join('')}</div>`
          : `<div class="sim">Похожих тегов нет. Попробуйте другое слово или сообщите администратору, что нужен новый тег.</div>`);
    }).join('');
  } else {
    note.hidden = true;
  }

  if (!active) return;
  const list = searchFunds(tags, unknown);
  /* при поиске по месту сначала показываем фонды из этого места, потом онлайн-фонды */
  const placeTags = tags.filter(t => t.type === 'region' || t.type === 'country');
  if (placeTags.length) { const here = f => placeTags.some(t => f.regions.includes(t.value)); list.sort((p, q) => here(q) - here(p)); }
  const hitTags = new Set(tags.map(t => t.label));
  const n = list.length, m10 = n % 10, m100 = n % 100;
  const w = m10 === 1 && m100 !== 11 ? 'фонд' : (m10 >= 2 && m10 <= 4 && (m100 < 12 || m100 > 14)) ? 'фонда' : 'фондов';
  /* заметка про ЛГБТК+: показываем, если в запросе есть соответствующий тег */
  const lg = $('#lgbtnote'), showLg = tags.some(t => t.label === 'лгбт' || t.label === 'т-персона') && T('lgbt_note').trim();
  lg.hidden = !showLg;
  if (showLg) {
    const ls = T('lgbt_note').split('\n').filter(Boolean);
    let html = '', open = false;
    ls.forEach((l, i) => {
      if (l.startsWith('* ')) { if (!open) { html += '<ul>'; open = true; } html += '<li>' + esc(l.slice(2)) + '</li>'; }
      else { if (open) { html += '</ul>'; open = false; } html += i === 0 ? '<h3>' + esc(l) + '</h3>' : '<p>' + esc(l) + '</p>'; }
    });
    lg.innerHTML = html + (open ? '</ul>' : '');
  }
  const regTags = tags.filter(t => t.type === 'region' || t.type === 'country');
  const onlyNational = n && regTags.length && list.every(f => !regTags.some(t => f.regions.includes(t.value)));
  $('#count').innerHTML = n ? `Найдено: <strong>${n} ${w}</strong>` + (onlyNational ? `. В регионе «${esc(regTags.map(t => t.label).join(', '))}» нет местных фондов, показаны онлайн-фонды, которые работают по всей России.` : '') : '';

  const hitRegion = v => tags.some(t => (t.type === 'region' && (t.value === v || v === REGION_ALL)) || (t.type === 'country' && t.value === v));
  const ageHit = f => tags.some(t => t.type === 'age' && f.age.min <= t.max && t.min <= f.age.max);
  const hitFormat = v => tags.some(t => t.type === 'format' && t.value === v);

  $('#grid').innerHTML = n ? list.map((f, i) => {
    const topics = [...f.tags].sort((a, b) => hitTags.has(b) - hitTags.has(a));
    const regs = f.regions.filter(r => r !== REGION_ALL), fmts = f.formats;
    const row = (label, inner, show) => show ? `<span class="p"><b>${label}</b><span class="v">${inner}</span></span>` : '';
    const chip = (arr, type, hit) => !arr.length ? '<span class="muted">не указан</span>' : arr.slice(0, 3).map(x => `<span class="tag t-${type}${hit(x) ? ' hit' : ''}">${esc(x)}</span>`).join('') +
      (arr.length > 3 ? `<span class="tag">+${arr.length - 3}</span>` : '');
    return `
   <div class="flip" style="--i:${i}" data-id="${f.id}">
    <button class="flip-in" type="button" aria-label="Открыть фонд: ${esc(f.name)}">
     <span class="face front">
      <span class="cat">${esc(f.cat)}${f.kind === 'service' ? (T('service_badge') ? `<span class="badge">${esc(T('service_badge'))}</span>` : '') : (T('partner_badge') ? `<span class="badge partner">${esc(T('partner_badge'))}</span>` : '')}</span>
      <h3>${esc(f.name)}</h3>
      <span class="params">
       ${row('Регион', chip(regs, 'region', hitRegion), regs.length)}
       ${row('Возраст', chip(f.ages, 'age', () => ageHit(f)), true)}
       ${row('Формат', chip(fmts, 'format', hitFormat), fmts.length)}
       ${row('Теги', tagChips(topics, 'topic', hitTags), true)}
      </span>
     </span>
     <span class="face back">
      <h3>${esc(f.name)}</h3>
      <p>${esc(f.short)}</p>
      <span class="open">${esc(T('card_open'))}</span>
     </span>
    </button>
   </div>`;
  }).join('') : `<div class="empty">${esc(Store.error ? 'Не удалось загрузить данные. Обновите страницу.' : (placeTags.length && tags.some(t => t.type === 'format' && t.value === 'Очно') ? `В регионе «${placeTags.map(t => t.label).join(', ')}» нет очных фондов с такими тегами. Уберите «очно» или замените на «онлайн».` : T('empty_text')))}</div>`;
}

/* ---------- выпадающие подсказки ---------- */
function showSug() {
  sgState = suggest(ta);
  sgActive = -1;
  if (!sgState || document.activeElement !== ta) { sug.hidden = true; ta.setAttribute('aria-expanded', 'false'); return; }
  sug.innerHTML = '<li class="sug-h" aria-hidden="true">' + esc(T('suggest_label')) + '</li>' +
    sgState.items.map((n, i) => `<li role="option" id="o${i}" data-i="${i}">
      <span>${esc(n.name)}</span>${n.name !== n.tag.label ? `<span class="al">→ ${esc(n.tag.label)}</span>` : ''}
      <span class="tb">${TYPE_NAME[n.tag.type]}</span></li>`).join('');
  sug.hidden = false;
  ta.setAttribute('aria-expanded', 'true');
}
function markActive() {
  sug.querySelectorAll('li[role=option]').forEach((li, i) => li.setAttribute('aria-selected', i === sgActive));
}
function accept(i) {
  if (!sgState || !sgState.items[i]) return;
  const caret = ta.selectionStart;
  const ins = sgState.items[i].name + ' ';
  ta.value = ta.value.slice(0, sgState.start) + ins + ta.value.slice(caret);
  const p = sgState.start + ins.length;
  ta.setSelectionRange(p, p);
  run(); showSug();
}
sug.addEventListener('mousedown', e => e.preventDefault());
sug.addEventListener('click', e => { const li = e.target.closest('li[data-i]'); if (li) accept(+li.dataset.i); });

ta.addEventListener('input', () => { run(); showSug(); });
ta.addEventListener('keyup', e => { if (['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(e.key)) { run(); showSug(); } });
ta.addEventListener('click', () => { run(); showSug(); });
ta.addEventListener('focus', () => { run(); showSug(); });
ta.addEventListener('blur', () => { run(); showSug(); });
ta.addEventListener('keydown', e => {
  const open = !sug.hidden && sgState;
  if (e.key === 'Enter') { e.preventDefault(); if (open && sgActive >= 0) accept(sgActive); return; }
  if (!open) return;
  const n = sgState.items.length;
  if (e.key === 'ArrowDown') { e.preventDefault(); sgActive = (sgActive + 1) % n; markActive(); }
  else if (e.key === 'ArrowUp') { e.preventDefault(); sgActive = (sgActive - 1 + n) % n; markActive(); }
  else if (e.key === 'Tab') { e.preventDefault(); accept(sgActive >= 0 ? sgActive : 0); }
  else if (e.key === 'Escape') { sug.hidden = true; }
});

note.addEventListener('click', e => {
  const b = e.target.closest('[data-ins]'); if (!b) return;
  const s = +b.dataset.s, en = +b.dataset.e;
  ta.value = ta.value.slice(0, s) + b.dataset.ins + ta.value.slice(en);
  run(); ta.focus();
});
$('#clear').onclick = () => { ta.value = ''; run(); showSug(); ta.focus(); };

/* частые теги: список задаёт админ в текстах интерфейса */
T('popular_tags').split(',').map(s => s.trim()).filter(Boolean).forEach(n => {
  const e = NAMES.find(x => x.nrm === norm(n));
  if (!e) return;
  const b = document.createElement('button');
  b.type = 'button'; b.className = 'chip'; b.textContent = n;
  b.onclick = () => { ta.value = (ta.value.trim() ? ta.value.trim() + ' ' : '') + n + ' '; run(); ta.focus(); ta.setSelectionRange(ta.value.length, ta.value.length); showSug(); };
  $('#sugg').append(b);
});

/* ---------- карточки ---------- */
const hover = matchMedia('(hover:hover)');
$('#grid').addEventListener('click', e => {
  const c = e.target.closest('.flip'); if (!c) return;
  if (!hover.matches && !c.classList.contains('on')) {
    document.querySelectorAll('.flip.on').forEach(x => x.classList.remove('on'));
    c.classList.add('on'); return;
  }
  location.href = 'fund.html?id=' + c.dataset.id + '&q=' + encodeURIComponent(ta.value);
});

/* пример при загрузке или запрос из адреса (возврат со страницы фонда) */
const qp = new URLSearchParams(location.search);
/* при обновлении страницы поиск сбрасывается. Запрос из адреса нужен только для возврата со страницы фонда */
const navType = (performance.getEntriesByType('navigation')[0] || {}).type;
if (navType === 'reload' && qp.has('q')) history.replaceState(null, '', location.pathname);
ta.value = navType === 'reload' ? '' : (qp.get('q') || '');
run();

/* иконки на главной */
$('#tiles').innerHTML = ['signpost', 'bulb', 'heart'].map(tile).join('');

}
Store.ready.then(startApp);
