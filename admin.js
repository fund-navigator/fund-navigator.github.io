const $ = s => document.querySelector(s);
const esc = escHtml;
const root = $('#admin');
const FORMATS = ['Онлайн', 'Очно', 'Горячая линия', 'Выездная служба'];
const TYPE_LABEL = { topic: 'Темы', region: 'Регионы', country: 'Страны', age: 'Возраст', format: 'Форматы' };
const state = { funds: [], tags: [], texts: {}, tab: 'funds', cur: null, tagType: 'topic', tagQ: '', confirm: null };

function toast(m) { const t = $('#toast'); t.textContent = m; t.hidden = false; clearTimeout(toast.t); toast.t = setTimeout(() => t.hidden = true, 2600); }
const fail = e => { console.error(e); toast('Ошибка: ' + (e.message || e)); };
const setPath = (o, path, v) => { const k = path.split('.'); const last = k.pop(); k.forEach(x => { o = o[x]; }); o[last] = v; };
const lines = s => s.split('\n').map(x => x.trim()).filter(Boolean);
const blank = () => ({ name: '', cat: '', short: '', context: '', regions: [], ages: [], age: { min: 0, max: 120 }, formats: [], tags: [], except: [],
  dirs: [], _contacts: [], extra: [], scripts: [{ s: '', t: '' }], kw: [], published: false, sort: 0, kind: 'fund' });
const openFund = f => { const c = structuredClone(f); c._contacts = Object.entries(f.contacts || {}); return c; };

/* ---------- запуск и вход ---------- */
async function boot() {
  if (!Store.hasDb) {
    root.innerHTML = `<div class="adm-box"><h1 class="adm-h">Админка</h1><p>База ещё не подключена. Откройте <b>config.js</b> и впишите адрес и ключ проекта Supabase. Подробности в README.</p></div>`;
    return;
  }
  const s = await Store.session();
  if (!s) return renderLogin();
  if (!(await Store.isAdmin())) {
    root.innerHTML = `<div class="adm-box"><h1 class="adm-h">Нет доступа</h1><p>Почта ${esc(s.user.email)} не добавлена в список админов.</p><button class="btn" id="out">Выйти</button></div>`;
    $('#out').onclick = async () => { await Store.signOut(); boot(); };
    return;
  }
  await refresh();
  const id = +new URLSearchParams(location.search).get('fund');
  if (id) { const f = state.funds.find(x => x.id === id); if (f) state.cur = openFund(f); }
  render();
}
function renderLogin() {
  root.innerHTML = `<form class="adm-box" id="login"><h1 class="adm-h">Вход для админа</h1>
    <label class="fld"><span>Почта</span><input type="email" id="em" autocomplete="username" required></label>
    <label class="fld"><span>Пароль</span><input type="password" id="pw" autocomplete="current-password" required></label>
    <button class="btn solid" type="submit">Войти</button></form>`;
  $('#login').onsubmit = async e => {
    e.preventDefault();
    const { error } = await Store.signIn($('#em').value.trim(), $('#pw').value);
    if (error) return toast('Не удалось войти: ' + error.message);
    boot();
  };
}
async function refresh() {
  try { Object.assign(state, await Store.loadAdmin()); state.tags.forEach(t => { t._orig = t.label; }); } catch (e) { fail(e); }
}

/* ---------- каркас ---------- */
function render() {
  root.innerHTML = `
  <div class="top adm-top"><a class="brand" href="index.html">${esc(T('brand'))}</a><span class="top-m">Админка</span><button class="adm-out" id="out" type="button">Выйти</button></div>
  <nav class="adm-tabs">${[['funds', 'Фонды'], ['tags', 'Словарь тегов'], ['texts', 'Тексты интерфейса']].map(([k, l]) => `<button type="button" data-tab="${k}" aria-selected="${state.tab === k}">${l}</button>`).join('')}</nav>
  <div id="pane"></div>`;
  $('#out').onclick = async () => { await Store.signOut(); boot(); };
  document.querySelectorAll('[data-tab]').forEach(b => b.onclick = () => { state.tab = b.dataset.tab; state.confirm = null; render(); });
  ({ funds: renderFunds, tags: renderTags, texts: renderTexts })[state.tab]();
}

/* ---------- фонды ---------- */
function renderFunds() {
  $('#pane').innerHTML = `<div class="adm-cols">
    <aside class="adm-list"><button class="btn solid" id="newfund" type="button">+ Добавить фонд</button>
      <ul>${state.funds.map(f => `<li><button type="button" class="${state.cur && state.cur.id === f.id ? 'on' : ''}" data-open="${f.id}">${esc(f.name)}${f.published ? '' : ' <em>скрыт</em>'}</button></li>`).join('')}</ul></aside>
    <section id="editor"></section></div>`;
  $('#newfund').onclick = () => { state.cur = blank(); state.confirm = null; renderFunds(); };
  document.querySelectorAll('[data-open]').forEach(b => b.onclick = () => { state.cur = openFund(state.funds.find(f => f.id === +b.dataset.open)); state.confirm = null; renderFunds(); });
  renderEditor();
}
const field = (label, inner, hint) => `<label class="fld"><span>${label}</span>${inner}${hint ? `<small>${hint}</small>` : ''}</label>`;
const inp = (p, v, extra = '') => `<input type="text" data-p="${p}" value="${esc(v)}" ${extra}>`;
const area = (p, v, rows = 3) => `<textarea rows="${rows}" data-p="${p}">${esc(v)}</textarea>`;
const linesArea = (k, arr, rows = 3) => `<textarea rows="${rows}" data-lines="${k}">${esc(arr.join('\n'))}</textarea>`;

function tagCheckHtml() {
  const known = new Set(state.tags.filter(t => t.type === 'topic').map(t => t.label));
  const bad = state.cur.tags.filter(t => !known.has(t));
  return state.cur.tags.map(t => `<span class="tag${known.has(t) ? '' : ' bad'}">${esc(t)}</span>`).join('') +
    (bad.length ? `<div class="adm-warn">Этих тегов нет в словаре: ${bad.map(esc).join(', ')}. Фонд по ним не найдётся. Добавьте их во вкладке «Словарь тегов» или исправьте.</div>` : '');
}
function renderEditor() {
  const el = $('#editor'); const f = state.cur;
  if (!f) { el.innerHTML = '<p class="adm-empty">Выберите фонд слева или добавьте новый.</p>'; return; }
  const topics = state.tags.filter(t => t.type === 'topic');
  el.innerHTML = `
  <div class="ed-head"><h2>${f.id ? esc(f.name) : 'Новый фонд'}</h2>
    <label class="chk"><input type="checkbox" data-bool="published" ${f.published ? 'checked' : ''}> Показывать на сайте</label></div>
  ${field('Название', inp('name', f.name))}
  ${field('Тип записи', `<select data-p="kind"><option value="fund" ${f.kind !== 'service' ? 'selected' : ''}>Фонд-партнёр (есть соглашение)</option><option value="service" ${f.kind === 'service' ? 'selected' : ''}>Служба из общего списка</option></select>`, 'Службы помечаются на карточке. Порядок в списке задаётся числом внизу формы')}
  ${field('Тема карточки', inp('cat', f.cat), 'Короткая подпись над названием')}
  ${field('Короткое описание', area('short', f.short, 3), 'Показывается на обороте карточки в выдаче')}
  ${field('Контекст работы', area('context', f.context, 5), 'С чем работает фонд, кому помогает, ограничения')}
  <div class="ed-grid">
    ${field('Регионы', linesArea('regions', f.regions, 3), 'По одному в строке. «Вся Россия (онлайн)» — работает по всей стране')}
    ${field('Кроме регионов', linesArea('except', f.except, 3), 'Если охват «вся Россия», но не везде. По одному в строке')}
  </div>
  <div class="ed-grid">
    ${field('Возраст: подпись', linesArea('ages', f.ages, 2), 'Как показать на карточке, например «12–23 года»')}
    <div class="ed-nums">${field('Возраст от', `<input type="number" min="0" max="120" data-num="age.min" value="${f.age.min}">`)}${field('до', `<input type="number" min="0" max="120" data-num="age.max" value="${f.age.max}">`)}</div>
  </div>
  <fieldset class="fld"><span>Формат помощи</span><div class="chk-row">${FORMATS.map(x => `<label class="chk"><input type="checkbox" data-fmt="${x}" ${f.formats.includes(x) ? 'checked' : ''}> ${x}</label>`).join('')}</div></fieldset>
  ${field('Теги', linesArea('tags', f.tags, 5), 'По одному в строке, названия из словаря тегов')}
  <div class="ed-tagadd"><select id="tagpick"><option value="">Добавить тег из словаря…</option>${topics.map(t => `<option>${esc(t.label)}</option>`).join('')}</select></div>
  <div id="tagcheck" class="tagcheck">${tagCheckHtml()}</div>
  ${field('Слова для поиска по тексту', linesArea('kw', f.kw, 3), 'Необязательно. По одному в строке')}

  <h3 class="ed-sub">Направления работы</h3>
  ${f.dirs.map((d, i) => `<div class="row2"><div>${inp(`dirs.${i}.0`, d[0], 'placeholder="Название"')}${area(`dirs.${i}.1`, d[1], 2)}</div><button class="copy" data-act="del-dir" data-i="${i}" type="button">Удалить</button></div>`).join('')}
  <button class="btn" data-act="add-dir" type="button">+ Направление</button>

  <h3 class="ed-sub">Ответы консультанта</h3>
  ${f.scripts.map((s, i) => `<div class="row2"><div>${inp(`scripts.${i}.s`, s.s, 'placeholder="Ситуация"')}${area(`scripts.${i}.t`, s.t, 5)}</div><button class="copy" data-act="del-script" data-i="${i}" type="button">Удалить</button></div>`).join('')}
  <button class="btn" data-act="add-script" type="button">+ Шаблон ответа</button>

  <h3 class="ed-sub">Дополнительно</h3>
  ${field('Пункты', linesArea('extra', f.extra, 4), 'По одному в строке')}

  <h3 class="ed-sub">Контакты</h3>
  ${f._contacts.map((c, i) => `<div class="row2"><div class="two">${inp(`_contacts.${i}.0`, c[0], 'placeholder="Подпись"')}${inp(`_contacts.${i}.1`, c[1], 'placeholder="Значение, ссылка"')}</div><button class="copy" data-act="del-contact" data-i="${i}" type="button">Удалить</button></div>`).join('')}
  <button class="btn" data-act="add-contact" type="button">+ Контакт</button>

  ${field('Порядок в списке', `<input type="number" data-num="sort" value="${f.sort}">`, 'Чем меньше число, тем раньше')}
  <div class="actions sticky">
    <button class="btn solid" data-act="save" type="button">Сохранить</button>
    ${f.id ? `<a class="btn" href="fund.html?id=${f.id}" target="_blank" rel="noopener">Открыть на сайте</a>` : ''}
    ${f.id ? (state.confirm === 'fund' ? `<button class="btn danger" data-act="delete" type="button">Точно удалить?</button>` : `<button class="btn" data-act="ask-delete" type="button">Удалить фонд</button>`) : ''}
  </div>`;
}

document.addEventListener('input', e => {
  const el = e.target; if (!state.cur || !el.closest('#editor')) return;
  if (el.dataset.p) setPath(state.cur, el.dataset.p, el.value);
  else if (el.dataset.lines) { state.cur[el.dataset.lines] = lines(el.value); if (el.dataset.lines === 'tags') $('#tagcheck').innerHTML = tagCheckHtml(); }
  else if (el.dataset.num) setPath(state.cur, el.dataset.num, el.value === '' ? 0 : +el.value);
});
document.addEventListener('change', e => {
  const el = e.target; if (!state.cur || !el.closest('#editor')) return;
  if (el.dataset.bool) state.cur[el.dataset.bool] = el.checked;
  else if (el.dataset.fmt) {
    const s = new Set(state.cur.formats); el.checked ? s.add(el.dataset.fmt) : s.delete(el.dataset.fmt);
    state.cur.formats = FORMATS.filter(x => s.has(x));
  } else if (el.id === 'tagpick' && el.value) {
    if (!state.cur.tags.includes(el.value)) state.cur.tags.push(el.value);
    renderEditor();
  }
});
document.addEventListener('click', async e => {
  const b = e.target.closest('[data-act]'); if (!b || !state.cur || !b.closest('#editor')) return;
  const f = state.cur, i = +b.dataset.i;
  switch (b.dataset.act) {
    case 'add-dir': f.dirs.push(['', '']); break;
    case 'del-dir': f.dirs.splice(i, 1); break;
    case 'add-script': f.scripts.push({ s: '', t: '' }); break;
    case 'del-script': f.scripts.splice(i, 1); break;
    case 'add-contact': f._contacts.push(['', '']); break;
    case 'del-contact': f._contacts.splice(i, 1); break;
    case 'ask-delete': state.confirm = 'fund'; break;
    case 'delete':
      try { await Store.deleteFund(f.id); state.cur = null; state.confirm = null; await refresh(); toast('Фонд удалён'); renderFunds(); } catch (err) { fail(err); }
      return;
    case 'save': return saveFund();
  }
  renderEditor();
});
async function saveFund() {
  const c = state.cur;
  if (!c.name.trim()) return toast('Укажите название фонда');
  const out = { ...c, contacts: Object.fromEntries(c._contacts.filter(x => x[0].trim()).map(x => [x[0].trim(), x[1]])),
    dirs: c.dirs.filter(d => d[0].trim()), scripts: c.scripts.filter(s => s.s.trim() || s.t.trim()) };
  delete out._contacts;
  if (out.age.min > out.age.max) return toast('Возраст «от» больше, чем «до»');
  try {
    const saved = await Store.saveFund(out);
    await refresh();
    state.cur = openFund(state.funds.find(f => f.id === saved.id) || saved);
    toast('Сохранено');
    renderFunds();
  } catch (e) { fail(e); }
}

/* ---------- словарь тегов ---------- */
function renderTags() {
  const q = state.tagQ.toLowerCase();
  const rows = state.tags.map((t, i) => ({ t, i })).filter(({ t }) => t.type === state.tagType && (!q || (t.label + ' ' + t.aliases.join(' ')).toLowerCase().includes(q)));
  $('#pane').innerHTML = `
  <div class="adm-bar">
    <div class="adm-seg">${Object.entries(TYPE_LABEL).map(([k, l]) => `<button type="button" data-ttype="${k}" aria-selected="${state.tagType === k}">${l}</button>`).join('')}</div>
    <input type="search" id="tagq" placeholder="Найти тег" value="${esc(state.tagQ)}">
    <button class="btn solid" id="addtag" type="button">+ Добавить тег</button>
  </div>
  <p class="adm-note">Тег — это слово, которое консультант пишет в строке поиска. Синонимы тоже распознаются как этот тег. ${state.tagType === 'region' || state.tagType === 'country' ? 'У региона «значение» — как он записан в карточках фондов.' : ''}</p>
  <div class="adm-table">${rows.map(({ t, i }) => tagRow(t, i)).join('') || '<p class="adm-empty">Ничего не найдено.</p>'}</div>`;
  document.querySelectorAll('[data-ttype]').forEach(b => b.onclick = () => { state.tagType = b.dataset.ttype; renderTags(); });
  $('#tagq').oninput = e => { state.tagQ = e.target.value; const pos = e.target.selectionStart; renderTags(); const n = $('#tagq'); n.focus(); n.setSelectionRange(pos, pos); };
  $('#addtag').onclick = () => { state.tags.push({ type: state.tagType, label: '', aliases: [], value: '', min: 0, max: 120 }); state.tagQ = ''; renderTags(); const r = document.querySelectorAll('.tagrow input[data-tf="label"]'); r[r.length - 1]?.focus(); };
}
function tagRow(t, i) {
  const age = t.type === 'age', val = t.type === 'region' || t.type === 'format' || t.type === 'country';
  return `<div class="tagrow" data-ti="${i}">
    <input data-tf="label" value="${esc(t.label)}" placeholder="Название">
    <input data-tf="aliases" value="${esc(t.aliases.join(', '))}" placeholder="Синонимы через запятую">
    ${val ? `<input data-tf="value" value="${esc(t.value || '')}" placeholder="Значение в карточках">` : ''}
    ${age ? `<input data-tf="min" type="number" value="${t.min ?? 0}" title="от"><input data-tf="max" type="number" value="${t.max ?? 120}" title="до">` : ''}
    <button class="btn solid sm" data-tact="save" type="button">Сохранить</button>
    ${t.id ? (state.confirm === 'tag' + i ? `<button class="btn danger sm" data-tact="delete" type="button">Точно?</button>` : `<button class="btn sm" data-tact="ask" type="button">Удалить</button>`) : `<button class="btn sm" data-tact="drop" type="button">Убрать</button>`}
  </div>`;
}
document.addEventListener('input', e => {
  const row = e.target.closest('.tagrow'); if (!row || !e.target.dataset.tf) return;
  const t = state.tags[+row.dataset.ti], k = e.target.dataset.tf, v = e.target.value;
  if (k === 'aliases') t.aliases = v.split(',').map(x => x.trim()).filter(Boolean);
  else if (k === 'min' || k === 'max') t[k] = +v;
  else t[k] = v;
});
document.addEventListener('click', async e => {
  const b = e.target.closest('[data-tact]'); if (!b) return;
  const i = +b.closest('.tagrow').dataset.ti, t = state.tags[i];
  try {
    if (b.dataset.tact === 'ask') { state.confirm = 'tag' + i; return renderTags(); }
    if (b.dataset.tact === 'drop') { state.tags.splice(i, 1); return renderTags(); }
    if (b.dataset.tact === 'save') {
      if (!t.label.trim()) return toast('Укажите название тега');
      const old = t._orig;
      const saved = await Store.saveTag({ ...t, label: t.label.trim() }, i);
      saved._orig = saved.label;
      if (t.type === 'topic' && old && old !== saved.label) await cascade(old, saved.label);
      state.tags[i] = saved; toast('Тег сохранён'); return renderTags();
    }
    if (b.dataset.tact === 'delete') {
      await Store.deleteTag(t.id);
      const n = t.type === 'topic' ? await cascade(t.label, null) : 0;
      state.tags.splice(i, 1); state.confirm = null;
      toast(n ? `Тег удалён, убран из ${n} фонд.` : 'Тег удалён'); return renderTags();
    }
  } catch (err) { fail(err); }
});
/* переименование или удаление темы обновляет теги в фондах */
async function cascade(from, to) {
  let n = 0;
  for (const f of state.funds.filter(x => x.tags.includes(from))) {
    f.tags = to ? f.tags.map(x => x === from ? to : x) : f.tags.filter(x => x !== from);
    await Store.saveFund(f); n++;
  }
  return n;
}

/* ---------- тексты интерфейса ---------- */
function renderTexts() {
  $('#pane').innerHTML = `<p class="adm-note">Эти тексты показываются на сайте. Пустое поле скрывает надпись.</p>
  <div class="adm-texts">${TEXT_LABELS.map(([k, l, h]) => `<label class="fld"><span>${esc(l)}</span><textarea rows="${k === 'hotlines' ? 10 : (state.texts[k] || '').length > 80 ? 3 : 2}" data-tk="${k}">${esc(state.texts[k] ?? '')}</textarea><small>${esc(h)}</small></label>`).join('')}</div>
  <div class="actions"><button class="btn solid" id="savetexts" type="button">Сохранить тексты</button><button class="btn" id="resettexts" type="button">Вернуть стандартные</button></div>`;
  $('#savetexts').onclick = async () => { try { await Store.saveTexts(state.texts); toast('Тексты сохранены'); } catch (e) { fail(e); } };
  $('#resettexts').onclick = () => { state.texts = { ...DEFAULT_TEXTS }; renderTexts(); toast('Подставлены стандартные тексты. Нажмите «Сохранить тексты»'); };
}
document.addEventListener('input', e => { if (e.target.dataset.tk) state.texts[e.target.dataset.tk] = e.target.value; });

boot();
