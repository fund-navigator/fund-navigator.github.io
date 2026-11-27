/* Выдвижная панель с кризисными телефонами. Список берётся из текстов интерфейса (ключ hotlines). */
Store.ready.then(() => {
  const esc = escHtml;
  const items = T('hotlines').split('\n').map(l => l.split('|').map(s => s.trim())).filter(p => p[1])
    .map(([cat, num, desc]) => ({ cat, num, desc: desc || '' }));
  if (!items.length) return;

  const tab = document.createElement('button');
  tab.type = 'button'; tab.className = 'hl-tab'; tab.setAttribute('aria-expanded', 'false'); tab.setAttribute('aria-controls', 'hl-panel');
  tab.innerHTML = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2z"/></svg><span>' + esc(T('hotline_btn')) + '</span>';

  const panel = document.createElement('aside');
  panel.id = 'hl-panel'; panel.className = 'hl-panel'; panel.hidden = true;
  panel.setAttribute('role', 'dialog'); panel.setAttribute('aria-label', T('hotline_title'));
  panel.innerHTML = `
    <div class="hl-head"><h2>${esc(T('hotline_title'))}</h2><button type="button" class="hl-x" aria-label="Закрыть">×</button></div>
    <p class="hl-note">${esc(T('hotline_note'))}</p>
    <button type="button" class="btn solid hl-all">Скопировать всё</button>
    <ul class="hl-list">${items.map((it, i) => `
      <li><div class="hl-cat">${esc(it.cat)}</div>
        <div class="hl-row"><span class="hl-num">${esc(it.num)}</span><button type="button" class="copy" data-i="${i}">Копировать</button></div>
        ${it.desc ? `<div class="hl-desc">${esc(it.desc)}</div>` : ''}</li>`).join('')}</ul>
    <div class="hl-toast" role="status" hidden></div>`;
  const veil = document.createElement('div'); veil.className = 'hl-veil'; veil.hidden = true;
  document.body.append(tab, veil, panel);

  const open = o => {
    panel.hidden = veil.hidden = !o;
    tab.setAttribute('aria-expanded', String(o));
    if (o) panel.querySelector('.hl-x').focus(); else tab.focus();
  };
  const say = m => { const t = panel.querySelector('.hl-toast'); t.textContent = m; t.hidden = false; clearTimeout(say.t); say.t = setTimeout(() => t.hidden = true, 1800); };
  const copy = async text => {
    try { await navigator.clipboard.writeText(text); say('Скопировано'); }
    catch {
      const ta = document.createElement('textarea'); ta.value = text; ta.style.position = 'fixed'; ta.style.opacity = '0';
      document.body.append(ta); ta.select();
      let ok = false; try { ok = document.execCommand('copy'); } catch { /* нет доступа */ }
      ta.remove(); say(ok ? 'Скопировано' : 'Не удалось скопировать. Выделите текст вручную.');
    }
  };
  tab.onclick = () => open(panel.hidden);
  veil.onclick = () => open(false);
  panel.querySelector('.hl-x').onclick = () => open(false);
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && !panel.hidden) open(false); });
  panel.addEventListener('click', e => {
    const b = e.target.closest('.copy');
    if (b) { const it = items[+b.dataset.i]; copy(it.num); }
    else if (e.target.closest('.hl-all')) copy(T('hotline_title') + '\n\n' + items.map(it => it.cat + ': ' + it.num + (it.desc ? ' — ' + it.desc : '')).join('\n'));
  });
});
