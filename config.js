// Налаштування підключення до Supabase.
// Візьміть значення в Supabase → Project Settings → API (або Data API):
//   SUPABASE_URL      — Project URL, напр. https://abcdefgh.supabase.co
//   SUPABASE_ANON_KEY — publishable key (sb_publishable_...) або anon public key (eyJ...).
// Цей ключ публічний, його можна викладати на GitHub Pages: без коду доступу чи входу адміна
// він не дає доступу до жодних даних (див. supabase/schema.sql).
// Власний сервер: коли на ньому ввімкнено публічну адресу форми (FORM_DOMAIN), заповніть API_URL
// (лише https і лише публічна адреса: телефони розрахунків без VPN приватну 10.x.x.x не бачать).
// Щойно API_URL заповнено, рядки SUPABASE_* не використовуються.
window.APP_CONFIG = {
  API_URL: '',            // напр. 'https://203.0.113.10'
  SUPABASE_URL: 'https://eqwoclvvxuvdvqjfmkfa.supabase.co',
  SUPABASE_ANON_KEY: 'sb_publishable_FGxyBao4xmKIeO1pPuf36w_126ujDkL',
  REGION: 'Сумська',
  // Номер WhatsApp для повідомлень про помилки (показується у попередженні вгорі форми).
  // Впишіть у міжнародному форматі, напр. '+380 67 123 45 67'.
  WHATSAPP_PHONE: '+38 (068) 341-41-94',
};
