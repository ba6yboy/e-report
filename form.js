'use strict';
// Форма доповіді «Застосування». Списки беруться з бази (функція form_lists),
// готова доповідь надсилається функцією submit_report на КП розрахунку, де її погоджують (v2).

const RESULTS = ['не застосовувалась', 'не знищено', 'УРАЖЕНО/ПОШКОДЖЕНО', 'ЗНИЩЕНО', 'вибух'];

// Назва КП без префікса: "ПУ КУБИК" / "КП-Кубик" -> "КУБИК"
function cpName(cp) {
  return String(cp || '').replace(/^\s*(ПУ|КП)(?=[\s\-–.]|$)[\s\-–.]*/i, '').trim().toUpperCase();
}

function formatDate(iso) {
  const m = String(iso || '').match(/^(\d{4})-(\d{2})-(\d{2})$/);
  return m ? `${m[3]}.${m[2]}.${m[1]}` : '';
}

// Текст доповіді. Формат той самий, що в rew_1, з такими змінами:
// заголовок з КП, "Розрахунок:" замість "Позивний:", область фіксована, витрата з "од." (ЗКР і НБЖ — лише число).
function buildReportText(f, crew, region) {
  const notDetected = f.result === 'не застосовувалась' && f.detectionMode === 'акустично/візуально не виявлено';
  let angle = f.angle, distance = f.distance, height = f.height, krok = f.krok;
  if (!notDetected) {
    angle = angle || '0'; distance = distance || '0'; height = height || '0'; krok = krok || '0';
  }
  if (f.result === 'вибух' && f.explosionPlace === 'на землі') height = '0';
  const tn = f.targetNumber && !/^0+$/.test(f.targetNumber) ? f.targetNumber : 'б/н';
  const weapons = (f.weapons || []).filter(Boolean).join(', ');
  const tgt = () => {
    let s = '';
    if (f.targetCount) s += ` ${f.targetCount}`;
    if (f.targetClass) s += ` ${f.targetClass}`;
    if ((f.targetClass === 'БПЛА' || f.targetClass === 'КР') && f.type) s += ` ${f.type}`;
    return s;
  };

  const lines = [];
  lines.push(`Доповідь застосування ПУ-${crew ? cpName(crew.cp) : ''}`);
  lines.push(`Дата: ${formatDate(f.date)}`);
  lines.push(`Час: ${f.time || ''}`);
  lines.push(`№ цілі: ${tn}`);
  lines.push(`Результат: ${f.result || ''}`);
  lines.push(`Н.П.: ${(f.np || '').trim()}`);
  lines.push(`Обл.: ${region}`);
  lines.push(`Підрозділ: ${crew ? crew.unit : ''}`);
  lines.push(`Розрахунок: ${crew ? crew.name : ''}`);
  lines.push(`Зброя: ${weapons}`);
  if (!notDetected) lines.push(`Висота: ${height}`);

  let opis;
  if (f.result === 'вибух') {
    const word = Number(f.explosionCount) > 1 ? 'вибухи' : 'вибух';
    opis = `А-${angle}, Д-${distance} ${word} ${f.explosionCount || ''} ${f.explosionPlace || ''} ${(f.explosionStatus || '').trim()}`;
  } else if (f.result === 'не застосовувалась') {
    if (notDetected) opis = f.detectionMode;
    else {
      opis = `А-${angle}, Д-${distance}, К-${krok}`;
      if (f.detectionMode) opis += `, ${f.detectionMode}`;
      opis += tgt();
    }
  } else {
    opis = `А-${angle}, Д-${distance}, К-${krok}`;
    if (f.result === 'не знищено') opis += ', обстріляно';
    else if (f.result === 'УРАЖЕНО/ПОШКОДЖЕНО') opis += ', УРАЖЕНО/ПОШКОДЖЕНО';
    else if (f.result === 'ЗНИЩЕНО') opis += ', ЗНИЩЕНО';
    opis += tgt();
  }
  const personnel = (f.personnel || []).filter(p => p.rank && p.pib && p.pib.trim()).map(p => `${p.rank} ${p.pib.trim()}`).join(', ');
  if (personnel) opis += `, ${personnel}`;
  lines.push(`Опис: ${opis.replace(/\s+/g, ' ').replace(/ ,/g, ',').trim()}`);

  const comment = (f.comment || '').trim().replace(/\s*\n\s*/g, ' ');
  lines.push(`Коментар: ${comment || '-'}`);

  if (f.result !== 'не застосовувалась' && f.result !== 'вибух') {
    const grouped = {};
    for (const r of f.rozxid || []) {
      const q = parseInt(r.quantity, 10);
      if (!r.type || isNaN(q) || q <= 0) continue;
      grouped[r.type] = (grouped[r.type] || 0) + q;
    }
    for (const [t, q] of Object.entries(grouped)) lines.push(/ЗКР|НБЖ|НДЖ/i.test(t) ? `${t} - ${q}` : `${t} - ${q} од.`);
  }
  return lines.join('\n');
}

if (typeof module !== 'undefined') module.exports = { buildReportText, cpName, RESULTS };

// ===================== Інтерфейс (лише в браузері) =====================
if (typeof window !== 'undefined' && window.Vue) (function () {
  const cfg = window.APP_CONFIG || {};
  // API бази: за замовчуванням той самий сервер, з якого відкрито форму (/rest/v1).
  // Старі налаштування (SUPABASE_URL / SUPABASE_ANON_KEY) теж підтримуються, щоб форму можна було оновити заздалегідь.
  const apiUrl = cfg.API_URL || cfg.SUPABASE_URL || (location.protocol.startsWith('http') ? location.origin : '');
  const apiKey = cfg.API_URL ? 'form' : (cfg.SUPABASE_ANON_KEY || 'form');
  const configMissing = !apiUrl || /YOUR-/.test(apiUrl + apiKey);
  const sb = configMissing ? null : window.supabase.createClient(apiUrl, apiKey, { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false } });
  // Окремі ключі для v2: доповіді з черги v1 (інша база, інші id розрахунків) не потраплять у v2.
  const LS = { code: 'rf2_code', lists: 'rf2_lists', form: 'rf2_form', outbox: 'rf2_outbox' };
  const load = (k, d) => { try { const v = JSON.parse(localStorage.getItem(k)); return v == null ? d : v; } catch { return d; } };
  const store = (k, v) => localStorage.setItem(k, JSON.stringify(v));

  const pad = n => String(n).padStart(2, '0');
  const today = () => { const d = new Date(); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };
  const uuid = () => (crypto.randomUUID ? crypto.randomUUID()
    : 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, c => { const r = crypto.getRandomValues(new Uint8Array(1))[0] % 16; return (c === 'x' ? r : (r & 3) | 8).toString(16); }));

  const emptyForm = (keep = {}) => ({
    crewId: keep.crewId || '', np: keep.np || '', date: today(), time: '',
    weapons: keep.weapons && keep.weapons.length ? [...keep.weapons] : [''],
    targetNumber: '', height: '', result: '',
    angle: '', distance: '', krok: '',
    targetCount: '', targetClass: '', type: '', detectionMode: '',
    rozxid: [{ type: '', quantity: '' }],
    personnel: keep.personnel && keep.personnel.length ? keep.personnel.map(p => ({ ...p })) : [{ rank: '', pib: '' }],
    explosionCount: '', explosionPlace: '', explosionStatus: '',
    comment: '',
  });

  // Помилки, через які повторювати надсилання немає сенсу (невірний код, вимкнений розрахунок тощо).
  const isFatal = (err) => err && (err.code === '28000' || err.code === 'P0001' || /Невірний|Розрахунок|Некоректний/.test(err.message || ''));

  Vue.createApp({
    data() {
      return {
        RESULTS, configMissing, region: cfg.REGION || 'Сумська',
        code: load(LS.code, ''), codeInput: '', loginError: '', loading: false,
        lists: null, listsFromCache: false,
        f: Object.assign(emptyForm(), load(LS.form, {})),
        outbox: load(LS.outbox, []),
        sending: false, showErr: false, toast: null, crewQuery: '',
      };
    },
    computed: {
      crew() { return this.lists && this.lists.crews.find(c => c.id === this.f.crewId) || null; },
      // Розрахунки згруповані за КП. Якщо в одному КП дві однакові назви, у підписі додається підрозділ.
      crewFiltered() {
        const all = (this.lists && this.lists.crews) || [];
        const norm = v => String(v || '').toLowerCase().replace(/["«»'’]/g, '').replace(/\s+/g, ' ').trim();
        const words = norm(this.crewQuery).split(' ').filter(Boolean);
        if (!words.length) return all;
        // Кожне слово запиту має бути початком якогось слова в назві, в/ч чи КП
        // ("3" знайде «Дуплет 3», але не «А3066»; "3066" знайде в/ч А3066).
        return all.filter(c => {
          const tokens = norm(`${c.name} ${c.unit} ${c.cp}`).split(/[\s\-–/.,()]+/).filter(Boolean);
          const unitNum = String(c.unit || '').replace(/^\D+/, '');
          return words.every(w => tokens.some(t => t.startsWith(w)) || (w.length >= 3 && unitNum.startsWith(w)));
        });
      },
      crewMatches() { return this.crewFiltered.length; },
      crewGroups() {
        const groups = new Map();
        const shown = new Set(this.crewFiltered.map(c => c.id));
        if (this.f.crewId) shown.add(this.f.crewId); // обраний розрахунок не зникає зі списку
        for (const c of ((this.lists && this.lists.crews) || []).filter(c => shown.has(c.id))) {
          const k = cpName(c.cp);
          if (!groups.has(k)) groups.set(k, []);
          groups.get(k).push(c);
        }
        return [...groups.entries()].sort((a, b) => a[0].localeCompare(b[0], 'uk')).map(([cp, crews]) => {
          const n = {}; crews.forEach(c => { n[c.name] = (n[c.name] || 0) + 1; });
          return { cp, crews: crews.map(c => ({ id: c.id, label: n[c.name] > 1 ? `${c.name} · ${c.unit}` : c.name })) };
        });
      },
      // Розхід, який підставляється за обраною зброєю (прив'язка зброя → розхід задається в адмін-панелі).
      // Один пункт → рядок з цим набоєм/снарядом; кілька (напр. ПЗРК) → рядок з вибором лише з них.
      weaponAmmo() { return (this.lists && this.lists.weaponAmmo) || {}; },
      autoRozxid() {
        const out = [], seen = new Set();
        for (const w of new Set(this.f.weapons.filter(Boolean))) {
          const m = (this.weaponAmmo[w] || []).filter(a => this.lists.ammo.includes(a));
          if (!m.length) continue;
          const row = m.length === 1 ? { key: 'a:' + m[0], type: m[0], weapon: '' } : { key: 'w:' + w, type: '', weapon: w };
          if (!seen.has(row.key)) { seen.add(row.key); out.push(row); }
        }
        return out;
      },
      autoRozxidKey() { return this.autoRozxid.map(r => r.key).join('\n'); },
      cpLabel() { return this.crew ? `ПУ-${cpName(this.crew.cp)}` : ''; },
      notDetected() { return this.f.result === 'не застосовувалась' && this.f.detectionMode === 'акустично/візуально не виявлено'; },
      showHeight() { return !this.notDetected && this.f.result !== 'вибух'; },
      showRozxid() { return this.f.result && this.f.result !== 'не застосовувалась' && this.f.result !== 'вибух'; },
      reportText() { return buildReportText(this.f, this.crew, this.region); },
      errors() {
        const e = [], f = this.f;
        if (!f.crewId || !this.crew) e.push('Оберіть розрахунок');
        if (!f.np.trim()) e.push('Вкажіть населений пункт');
        if (!f.date) e.push('Вкажіть дату');
        if (!f.time) e.push('Вкажіть час');
        if (!f.result) e.push('Оберіть результат');
        if (f.result && f.result !== 'не застосовувалась' && !f.weapons.some(Boolean)) e.push('Оберіть зброю');
        if (f.date && f.date > today()) e.push('Дата в майбутньому');
        if (this.showRozxid && f.rozxid.some(r => !r.type && parseInt(r.quantity, 10) > 0)) e.push('Оберіть тип розходу');
        return e;
      },
    },
    watch: {
      f: { deep: true, handler(v) { store(LS.form, v); } },
      outbox: { deep: true, handler(v) { store(LS.outbox, v); } },
      'f.result'(v) { if (v === 'вибух') { this.f.height = ''; this.f.krok = ''; } },
      autoRozxidKey() { this.syncRozxid(); },
      'f.targetClass'(v, old) { if (v !== old) this.f.type = ''; },
      // Якщо пошук лишив один розрахунок, обираємо його одразу.
      crewFiltered(list) { if (this.crewQuery.trim() && list.length === 1) this.f.crewId = list[0].id; },
    },
    async mounted() {
      this.syncRozxid();
      if (this.code) await this.login(this.code, true);
      this.flushOutbox();
      window.addEventListener('online', () => { this.refreshLists(); this.flushOutbox(); });
      setInterval(() => this.flushOutbox(), 60000);
    },
    methods: {
      upper(v) { return v.toUpperCase().replace(/[^А-ЯІЇЄҐA-Z0-9 '’()\-.]/g, ''); },
      digits(v, n) { return String(v).replace(/\D/g, '').slice(0, n); },
      deg(v) { const d = String(v).replace(/\D/g, '').slice(0, 3); return d && +d > 360 ? '360' : d; },
      setNow() { const d = new Date(); this.f.time = `${pad(d.getHours())}:${pad(d.getMinutes())}`; if (!this.f.date) this.f.date = today(); },
      // Пункти розходу для рядка: для рядка зброї з кількома варіантами лише вони, інакше весь список.
      rozxidOptions(r) {
        const m = r.weapon && this.weaponAmmo[r.weapon];
        return m && m.length ? m : this.lists.ammo;
      },
      // Додає рядки розходу для обраної зброї і прибирає порожні рядки зброї, яку зняли.
      // Рядки, де вже вписано кількість, не чіпаємо.
      syncRozxid() {
        const want = this.autoRozxid, keys = new Set(want.map(w => w.key));
        const filled = r => String(r.quantity || '').trim() !== '';
        const rows = [];
        for (const r of this.f.rozxid) {
          if (!r.auto || keys.has(r.auto)) rows.push(r);
          else if (filled(r)) rows.push({ type: r.type, quantity: r.quantity }); // зброю зняли, але кількість є: лишаємо як звичайний рядок
        }
        for (const w of want) {
          if (rows.some(r => r.auto === w.key || (w.type && r.type === w.type))) continue;
          const row = { type: w.type, quantity: '', auto: w.key, weapon: w.weapon };
          const free = rows.findIndex(r => !r.auto && !r.type && !filled(r));
          if (free >= 0) rows.splice(free, 1, row); else rows.push(row);
        }
        if (!rows.length) rows.push({ type: '', quantity: '' });
        const same = rows.length === this.f.rozxid.length && rows.every((r, i) => r === this.f.rozxid[i]);
        if (!same) this.f.rozxid = rows;
      },
      notify(text, kind = 'ok', ms = 3500) { this.toast = { text, kind }; clearTimeout(this._t); this._t = setTimeout(() => (this.toast = null), ms); },

      async login(code, silent) {
        if (!sb) { this.loginError = 'Сайт не налаштований (config.js).'; return; }
        this.loading = true; this.loginError = '';
        const { data, error } = await sb.rpc('form_lists', { p_code: code });
        this.loading = false;
        if (!error) {
          this.code = code; store(LS.code, code);
          this.lists = data; this.listsFromCache = false; store(LS.lists, data);
          if (this.f.crewId && !data.crews.some(c => c.id === this.f.crewId)) this.f.crewId = '';
          return;
        }
        if (error.code === '28000') {
          this.loginError = 'Невірний код доступу';
          this.code = ''; localStorage.removeItem(LS.code); this.lists = null;
        } else {
          const cached = load(LS.lists, null);
          if (silent && cached) { this.lists = cached; this.listsFromCache = true; }
          else this.loginError = 'Немає зв’язку з сервером: ' + (error.message || error);
        }
      },
      refreshLists() { if (this.code) this.login(this.code, true); },
      logout() { this.code = ''; this.lists = null; localStorage.removeItem(LS.code); localStorage.removeItem(LS.lists); },

      async send() {
        this.showErr = true;
        if (this.errors.length) { this.notify('Заповніть обов’язкові поля', 'err'); return; }
        const item = { client_id: uuid(), crew_id: this.f.crewId, text: this.reportText, payload: { ...JSON.parse(JSON.stringify(this.f)), region: this.region }, ts: Date.now() };
        this.outbox.push(item);
        const keep = { crewId: this.f.crewId, np: this.f.np, weapons: this.f.weapons.filter(Boolean), personnel: this.f.personnel };
        this.f = emptyForm(keep);
        this.syncRozxid();
        this.showErr = false;
        const ok = await this.flushOutbox(true);
        if (ok) this.notify('Доповідь надіслано на КП для погодження ✓');
        else this.notify('Немає зв’язку. Доповідь збережено, буде надіслана автоматично.', 'err', 6000);
      },

      // Надсилає черговані доповіді. Повертає true, якщо черга порожня.
      async flushOutbox(force) {
        if (!sb || !this.code || this._flushing) return !this.outbox.length;
        this._flushing = true; this.sending = true;
        try {
          for (const item of [...this.outbox]) {
            if (item.error && !force) continue;
            const { error } = await sb.rpc('submit_report', { p_code: this.code, p_client_id: item.client_id, p_crew_id: item.crew_id, p_text: item.text, p_payload: item.payload });
            if (!error) { this.outbox = this.outbox.filter(x => x.client_id !== item.client_id); continue; }
            if (isFatal(error)) { const o = this.outbox.find(x => x.client_id === item.client_id); if (o) o.error = error.message; continue; }
            break; // мережа недоступна — спробуємо пізніше
          }
        } finally { this._flushing = false; this.sending = false; }
        return !this.outbox.length;
      },

      async copy() {
        try { await navigator.clipboard.writeText(this.reportText); this.notify('Скопійовано'); }
        catch { this.notify('Не вдалося скопіювати', 'err'); }
      },
      clearForm(ask) {
        if (ask && !confirm('Очистити форму? Розрахунок і особовий склад залишаться.')) return;
        this.f = emptyForm({ crewId: this.f.crewId, personnel: this.f.personnel });
        this.syncRozxid();
        this.showErr = false;
      },
    },
  }).mount('#app');
})();
