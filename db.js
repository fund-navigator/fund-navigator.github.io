/* Слой данных. Если в config.js указан Supabase, данные берутся из базы. Иначе показываются демо-данные из data.js. */
let FUNDS = [], TAG_DEFS = [], TEXTS = { ...DEFAULT_TEXTS };
const CFG = window.APP_CONFIG || {};
const viaProxy = CFG.SUPABASE_PROXY && /^https?:$/.test(location.protocol) && !['localhost', '127.0.0.1'].includes(location.hostname);
const DB_URL = viaProxy ? location.origin + CFG.SUPABASE_PROXY : CFG.SUPABASE_URL;
const mkClient = url => (url && CFG.SUPABASE_ANON_KEY && window.supabase) ? window.supabase.createClient(url, CFG.SUPABASE_ANON_KEY) : null;
let sb = mkClient(DB_URL);

const escHtml = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const T = k => TEXTS[k] ?? DEFAULT_TEXTS[k] ?? '';
/* **выделение** -> маркер, перенос строки -> <br> */
const fmt = s => escHtml(s).replace(/\*\*(.+?)\*\*/g, '<mark>$1</mark>').replace(/\n/g, '<br>');

const fundFromRow = r => ({
  id: r.id, name: r.name, cat: r.cat || '', short: r.short || '', context: r.context || '',
  regions: r.regions || [], ages: r.ages || [], age: { min: r.age_min ?? 0, max: r.age_max ?? 120 },
  formats: r.formats || [], tags: r.tags || [], except: r.except_regions || [],
  dirs: r.dirs || [], contacts: Object.fromEntries(r.contacts || []), extra: r.extra || [],
  scripts: r.scripts || [], kw: r.kw || [], published: r.published !== false, sort: r.sort || 0, kind: r.kind || 'fund'
});
const fundToRow = f => ({
  ...(f.id ? { id: f.id } : {}),
  name: f.name, cat: f.cat, short: f.short, context: f.context,
  regions: f.regions, ages: f.ages, age_min: f.age.min, age_max: f.age.max,
  formats: f.formats, tags: f.tags, except_regions: f.except || [],
  dirs: f.dirs, contacts: Object.entries(f.contacts || {}), extra: f.extra, scripts: f.scripts,
  kw: f.kw || [], published: f.published !== false, sort: f.sort || 0, kind: f.kind || 'fund'
});
const tagFromRow = r => {
  const t = { id: r.id, type: r.type, label: r.label, aliases: r.aliases || [] };
  if (r.type === 'age') { t.min = r.vmin; t.max = r.vmax; }
  else if (r.type !== 'topic') t.value = r.value || r.label;
  return t;
};
const tagToRow = (t, i) => ({
  ...(t.id ? { id: t.id } : {}),
  type: t.type, label: t.label, aliases: t.aliases || [],
  value: t.type === 'topic' || t.type === 'age' ? null : (t.value || t.label),
  vmin: t.type === 'age' ? t.min : null, vmax: t.type === 'age' ? t.max : null, sort: t.sort ?? i
});

const Store = {
  get sb() { return sb; }, hasDb: !!sb, error: null,

  async load() {
    if (!sb) {
      FUNDS = SEED_FUNDS.map(f => ({ ...f, published: true }));
      TAG_DEFS = SEED_TAGS;
      return;
    }
    for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const [f, t, x] = await Promise.all([
        sb.from('funds').select('*').eq('published', true).order('sort').order('id'),
        sb.from('tags').select('*').order('sort').order('id'),
        sb.from('site_texts').select('*')
      ]);
      const err = f.error || t.error || x.error;
      if (err) throw err;
      FUNDS = f.data.map(fundFromRow);
      TAG_DEFS = t.data.map(tagFromRow);
      x.data.forEach(r => { TEXTS[r.key] = r.value; });
      Store.error = null;
      return;
    } catch (e) {
      console.error('Не удалось загрузить данные', e);
      Store.error = e;
      /* прокси не ответил: пробуем прямой адрес базы */
      if (viaProxy && attempt === 0 && CFG.SUPABASE_URL) { sb = mkClient(CFG.SUPABASE_URL); continue; }
      return;
    }
    }
  },

  /* ---- админка ---- */
  async session() { if (!sb) return null; const { data } = await sb.auth.getSession(); return data.session; },
  async isAdmin() { if (!sb) return false; const { data, error } = await sb.rpc('is_admin'); return !error && data === true; },
  signIn: (email, password) => sb.auth.signInWithPassword({ email, password }),
  signOut: () => sb.auth.signOut(),

  async loadAdmin() {
    const [f, t, x] = await Promise.all([
      sb.from('funds').select('*').order('sort').order('id'),
      sb.from('tags').select('*').order('sort').order('id'),
      sb.from('site_texts').select('*')
    ]);
    const err = f.error || t.error || x.error;
    if (err) throw err;
    const texts = { ...DEFAULT_TEXTS };
    x.data.forEach(r => { texts[r.key] = r.value; });
    return { funds: f.data.map(fundFromRow), tags: t.data.map(tagFromRow), texts };
  },
  async saveFund(f) {
    const { data, error } = await sb.from('funds').upsert(fundToRow(f)).select().single();
    if (error) throw error;
    return fundFromRow(data);
  },
  async deleteFund(id) { const { error } = await sb.from('funds').delete().eq('id', id); if (error) throw error; },
  async saveTag(t, i) {
    const { data, error } = await sb.from('tags').upsert(tagToRow(t, i), { onConflict: 'id' }).select().single();
    if (error) throw error;
    return tagFromRow(data);
  },
  async deleteTag(id) { const { error } = await sb.from('tags').delete().eq('id', id); if (error) throw error; },
  async saveTexts(obj) {
    const rows = Object.entries(obj).map(([key, value]) => ({ key, value }));
    const { error } = await sb.from('site_texts').upsert(rows);
    if (error) throw error;
  }
};
Store.ready = Store.load();

/* применяет тексты интерфейса к элементам с data-t / data-t-ph */
function applyTexts(root = document) {
  root.querySelectorAll('[data-t]').forEach(el => { el.innerHTML = fmt(T(el.dataset.t)); });
  root.querySelectorAll('[data-t-ph]').forEach(el => { el.setAttribute('placeholder', T(el.dataset.tPh)); });
}
