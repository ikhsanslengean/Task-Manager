/**
 * Perantara webhook Telegram -> Apps Script.
 *
 * Apps Script selalu menjawab dengan redirect 302. Telegram menganggap itu gagal,
 * lalu mengirim ulang pesan yang sama dan pesan baru ikut tertahan.
 * Worker ini langsung menjawab 200 ke Telegram, lalu meneruskan isi pesan ke Apps Script
 * di latar belakang (ctx.waitUntil).
 *
 * Worker tidak menyimpan rahasia apa pun: query ?secret=... dari Telegram diteruskan apa adanya,
 * dan Apps Script yang memeriksanya.
 */
export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    if (request.method !== 'POST' || !url.searchParams.get('secret')) {
      return new Response('ok', { status: 200 });
    }
    const body = await request.text();
    const target = env.GAS_URL + url.search;
    ctx.waitUntil(
      fetch(target, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body,
        redirect: 'manual', // doPost sudah jalan sebelum redirect, hasilnya tidak perlu diambil
      }).catch((e) => console.log('Gagal meneruskan ke Apps Script: ' + e))
    );
    return new Response('ok', { status: 200 });
  },
};
