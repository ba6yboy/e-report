// Налаштування підключення до Supabase.
// Візьміть значення в Supabase → Project Settings → API (або Data API):
//   SUPABASE_URL      — Project URL, напр. https://abcdefgh.supabase.co
//   SUPABASE_ANON_KEY — publishable key (sb_publishable_...) або anon public key (eyJ...).
// Цей ключ публічний, його можна викладати на GitHub Pages: без коду доступу чи входу адміна
// він не дає доступу до жодних даних (див. supabase/schema.sql).
// Доповіді йдуть у цю хмарну базу, сервер сайту забирає їх звідти кожні 10 с.
// Списки форми і код доступу сервер передає сюди сам (ведуться на сайті в «Керування»).
window.APP_CONFIG = {
  SUPABASE_URL: 'https://eqwoclvvxuvdvqjfmkfa.supabase.co',
  SUPABASE_ANON_KEY: 'sb_publishable_FGxyBao4xmKIeO1pPuf36w_126ujDkL',
  REGION: 'Сумська',
  // Номер WhatsApp для повідомлень про помилки (показується у попередженні вгорі форми).
  // Впишіть у міжнародному форматі, напр. '+380 67 123 45 67'.
  WHATSAPP_PHONE: '+38 (068) 341-41-94',
};
