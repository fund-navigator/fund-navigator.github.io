const $ = s => document.querySelector(s);
const esc = escHtml;
const linkify = s => esc(s).replace(/(https?:\/\/[^\s<]+)/g, '<a href="$1" target="_blank" rel="noopener">$1</a>');

function toast(m) { const t = $('#toast'); t.textContent = m; t.hidden = false; clearTimeout(toast.t); toast.t = setTimeout(() => t.hidden = true, 2000); }

Store.ready.then(async () => {
  applyTexts();
  const p = new URLSearchParams(location.search);
  const back = 'index.html' + (p.has('q') ? '?q=' + encodeURIComponent(p.get('q')) : '');
  const f = FUNDS.find(x => x.id === +p.get('id'));
  const app = $('#app');

  if (!f) {
    app.innerHTML = `<a class="back-link" href="${back}">${esc(T('back_link'))}</a><p>${Store.error ? 'Не удалось загрузить данные. Обновите страницу.' : 'Фонд не найден или скрыт.'}</p>`;
    return;
  }
  document.title = f.name + ' · ' + T('brand');
  const tags = a => a.map(x => `<span class="tag">${esc(x)}</span>`).join('');

  app.innerHTML = `
  <a class="back-link" href="${back}">${esc(T('back_link'))}</a>
  <header class="fh">
    <div class="tiles" aria-hidden="true">${tile(ICON_NAMES[(f.id - 1) % ICON_NAMES.length])}</div>
    <div class="cat">${esc(f.cat)}${f.kind === 'service' ? (T('service_badge') ? `<span class="badge">${esc(T('service_badge'))}</span>` : '') : (T('partner_badge') ? `<span class="badge partner">${esc(T('partner_badge'))}</span>` : '')}</div>
    <h1>${esc(f.name)}</h1>
    <p class="short">${esc(f.short)}</p>
    <div>${tags(f.regions.filter(r => r !== 'Вся Россия (онлайн)'))}${tags(f.ages)}${tags(f.formats)}</div>
    <div>${tags(f.tags)}</div>
    <div id="editlink"></div>
  </header>
  <div class="cols">
    <main>
      ${f.context ? `<section class="blocks-sec"><h2>${esc(T('sec_context'))}</h2><div class="block">${esc(f.context)}</div></section>` : ''}
      ${f.dirs.length ? `<section class="blocks-sec"><h2>${esc(T('sec_dirs'))}</h2>
        <ul class="dirs">${f.dirs.map(d => `<li><b>${esc(d[0])}</b><span>${esc(d[1])}</span></li>`).join('')}</ul>
      </section>` : ''}
      ${f.scripts.length ? `<section class="sec"><h2>${esc(T('sec_scripts'))}</h2>
        <div class="scripts">${f.scripts.map((s, i) => `<div class="script"><div class="sit"><span>${esc(s.s)}</span><button class="copy" data-i="${i}" type="button">${esc(T('copy_btn'))}</button></div><q>${linkify(s.t)}</q></div>`).join('')}</div>
      </section>` : ''}
      ${f.extra.length ? `<section class="sec"><h2>${esc(T('sec_extra'))}</h2>
        <ul class="extra">${f.extra.map(x => `<li>${linkify(x)}</li>`).join('')}</ul>
      </section>` : ''}
    </main>
    <aside class="aside"><h2>${esc(T('sec_contacts'))}</h2>
      ${T('links_warning').trim() ? `<p class="links-warn">${esc(T('links_warning'))}</p>` : ''}
      ${Object.entries(f.contacts).map(([k, v]) => `<div class="ct"><b>${esc(k)}</b><span>${linkify(v)}</span></div>`).join('')}
    </aside>
  </div>`;

  app.addEventListener('click', async e => {
    const b = e.target.closest('.copy'); if (!b) return;
    try { await navigator.clipboard.writeText(f.scripts[+b.dataset.i].t); toast('Текст скопирован'); }
    catch { toast('Не удалось скопировать. Выделите текст вручную.'); }
  });

  /* кнопка «Редактировать» только для вошедшего админа */
  if (Store.hasDb && await Store.session() && await Store.isAdmin()) {
    $('#editlink').innerHTML = `<a class="btn solid" href="admin.html?fund=${f.id}">Редактировать фонд</a>`;
  }
});
