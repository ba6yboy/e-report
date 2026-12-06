'use strict';
// Адмін-панель: вхід через Supabase Auth (email + пароль), редагування довідників,
// перегляд доповідей, зміна коду форми та ключа дашборда.
(function () {
  const cfg = window.APP_CONFIG || {};
  const sb = window.supabase.createClient(cfg.SUPABASE_URL, cfg.SUPABASE_ANON_KEY);

  const TABS = [
    { id: 'crews', title: 'Розрахунки', table: 'crews' },
    { id: 'units', title: 'Підрозділи', table: 'units', simple: true, placeholder: 'Напр. 138 ртбр (ПС)', hint: 'Підрозділ, якому належить розрахунок. Потрапляє в рядок «Підрозділ:».' },
    { id: 'cps', title: 'КП', table: 'command_posts', simple: true, placeholder: 'Напр. КУБИК', hint: 'Назва командного пункту без «ПУ-». У заголовку доповіді буде «Доповідь застосування ПУ-<назва>».' },
    { id: 'weapon', title: 'Зброя', table: 'list_items', list: 'weapon', simple: true, placeholder: 'Напр. із ВКК Browning M2 12.7', hint: 'Як писати у доповіді після «Зброя:».' },
    { id: 'ammo', title: 'Розхід', table: 'list_items', list: 'ammo', simple: true, placeholder: 'Напр. Набій 12,7х99 мм (Canik, Browning)', hint: 'Типи боєприпасів для блоку «Розхід». Калібр у назві (12,7х99) дашборд використовує для групування.' },
    { id: 'rank', title: 'Звання', table: 'list_items', list: 'rank', simple: true, placeholder: 'Напр. ст. солд.', hint: 'Звання для блоку «Особовий склад».' },
    { id: 'uav', title: 'Типи БПЛА', table: 'list_items', list: 'uav', simple: true, placeholder: 'Напр. Гербера 2', hint: 'Типи БПЛА в «Описі». «Гербера 2» і «Гербера» дашборд рахує як різні типи.' },
    { id: 'reports', title: 'Доповіді', table: 'reports' },
    { id: 'settings', title: 'Налаштування' },
  ];

  const ERR = (e) => {
    const m = (e && e.message) || String(e);
    if (/foreign key/i.test(m)) return 'Запис використовується (напр. у розрахунках). Вимкніть його замість видалення.';
    if (/duplicate key|unique/i.test(m)) return 'Такий запис уже є (для розрахунку: та сама назва в тому ж підрозділі й КП).';
    if (/Invalid login/i.test(m)) return 'Невірний email або пароль.';
    return m;
  };

  Vue.createApp({
    data() {
      return {
        TABS, tab: 'crews', session: null, isAdmin: false,
        email: '', password: '', busy: false, error: '',
        rows: [], units: [], cps: [], filter: '', draft: {}, secret: {}, status: {}, toast: null,
      };
    },
    computed: {
      current() { return TABS.find(t => t.id === this.tab) || {}; },
      filteredRows() {
        const f = this.filter.trim().toLowerCase();
        if (!f) return this.rows;
        const un = Object.fromEntries(this.units.map(u => [u.id, u.name])), cp = Object.fromEntries(this.cps.map(c => [c.id, c.name]));
        return this.rows.filter(r => [r.name, un[r.unit_id], cp[r.command_post_id]].some(x => String(x || '').toLowerCase().includes(f)));
      },
    },
    async mounted() {
      const { data } = await sb.auth.getSession();
      await this.setSession(data.session);
      sb.auth.onAuthStateChange((_e, s) => { if (!s) { this.session = null; this.isAdmin = false; } });
    },
    methods: {
      notify(text, kind = 'ok') { this.toast = { text, kind }; clearTimeout(this._t); this._t = setTimeout(() => (this.toast = null), 3500); },
      fmt(d) { return d ? new Date(d).toLocaleString('uk-UA', { dateStyle: 'short', timeStyle: 'short' }) : ''; },

      async setSession(s) {
        this.session = s;
        if (!s) return;
        const { data, error } = await sb.rpc('is_admin');
        this.isAdmin = !error && data === true;
        if (this.isAdmin) this.open(this.tab);
      },
      async signIn() {
        this.busy = true; this.error = '';
        const { data, error } = await sb.auth.signInWithPassword({ email: this.email.trim(), password: this.password });
        this.busy = false;
        if (error) { this.error = ERR(error); return; }
        this.password = '';
        await this.setSession(data.session);
      },
      async signOut() { await sb.auth.signOut(); this.session = null; this.isAdmin = false; },

      async open(id) {
        this.tab = id; this.draft = { unit_id: '', command_post_id: '' }; this.rows = [];
        const t = this.current;
        if (id === 'settings') return this.loadStatus();
        if (id === 'crews') {
          const [u, c] = await Promise.all([
            sb.from('units').select('id,name').order('sort').order('name'),
            sb.from('command_posts').select('id,name').order('sort').order('name'),
          ]);
          this.units = u.data || []; this.cps = c.data || [];
        }
        let q = sb.from(t.table).select('*');
        if (t.list) q = q.eq('list', t.list);
        q = id === 'reports' ? q.order('id', { ascending: false }).limit(200) : q.order('sort').order('id');
        const { data, error } = await q;
        if (error) return this.notify(ERR(error), 'err');
        if (this.tab === id) this.rows = data;
      },

      async save(r) {
        const t = this.current;
        const patch = { name: (r.name || '').trim(), sort: r.sort || 0, active: r.active };
        if (t.id === 'crews') Object.assign(patch, { unit_id: r.unit_id, command_post_id: r.command_post_id });
        if (!patch.name) return this.notify('Назва не може бути порожньою', 'err');
        const { error } = await sb.from(t.table).update(patch).eq('id', r.id);
        if (error) { this.notify(ERR(error), 'err'); this.open(t.id); } else this.notify('Збережено');
      },
      async add() {
        const t = this.current;
        const name = (this.draft.name || '').trim();
        if (!name) return this.notify('Вкажіть назву', 'err');
        const maxSort = this.rows.reduce((m, r) => Math.max(m, r.sort || 0), 0);
        const row = { name, sort: maxSort + 10 };
        if (t.list) row.list = t.list;
        if (t.id === 'crews') {
          if (!this.draft.unit_id || !this.draft.command_post_id) return this.notify('Оберіть підрозділ і КП', 'err');
          Object.assign(row, { unit_id: this.draft.unit_id, command_post_id: this.draft.command_post_id });
        }
        const { error } = await sb.from(t.table).insert(row);
        if (error) return this.notify(ERR(error), 'err');
        this.notify('Додано'); this.open(t.id);
      },
      async remove(r) {
        const t = this.current;
        if (!confirm(`Видалити «${r.name || '#' + r.id}»?`)) return;
        const { error } = await sb.from(t.table).delete().eq('id', r.id);
        if (error) return this.notify(ERR(error), 'err');
        this.rows = this.rows.filter(x => x.id !== r.id);
        this.notify('Видалено');
      },

      async loadStatus() {
        const { data } = await sb.rpc('admin_secrets_status');
        this.status = Object.fromEntries((data || []).map(s => [s.name, s.updated_at]));
      },
      randomKey() {
        const b = crypto.getRandomValues(new Uint8Array(24));
        return btoa(String.fromCharCode(...b)).replace(/[+/=]/g, '').slice(0, 32);
      },
      async setSecret(name) {
        const v = (this.secret[name] || '').trim();
        if (v.length < 6) return this.notify('Щонайменше 6 символів', 'err');
        const { error } = await sb.rpc('admin_set_secret', { p_name: name, p_value: v });
        if (error) return this.notify(ERR(error), 'err');
        this.secret[name] = ''; this.notify('Збережено'); this.loadStatus();
      },
    },
  }).mount('#app');
})();
