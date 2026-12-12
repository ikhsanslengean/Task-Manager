/** Pembungkus tipis Telegram Bot API. */

function tg_(method, payload) {
  var url = 'https://api.telegram.org/bot' + prop_('BOT_TOKEN', true) + '/' + method;
  var res = UrlFetchApp.fetch(url, {
    method: 'post',
    contentType: 'application/json',
    payload: JSON.stringify(payload || {}),
    muteHttpExceptions: true,
  });
  var out = JSON.parse(res.getContentText() || '{}');
  if (!out.ok) {
    // "message is not modified" bukan error sungguhan
    if (String(out.description || '').indexOf('not modified') >= 0) return out;
    Logger.log('Telegram ' + method + ' gagal: ' + res.getContentText());
    diag_('tg', method + ' gagal: ' + (out.description || res.getResponseCode()));
    // Kalau format HTML ditolak, kirim ulang sebagai teks polos supaya pesan tetap sampai.
    if (payload && payload.parse_mode && /parse|entit|tag/i.test(String(out.description || ''))) {
      var plain = {};
      Object.keys(payload).forEach(function (k) {
        if (k !== 'parse_mode') plain[k] = payload[k];
      });
      plain.text = String(payload.text || '').replace(/<[^>]+>/g, '').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');
      return tg_(method, plain);
    }
  }
  return out;
}

/** Tampilkan "mengetik..." di Telegram (hilang sendiri setelah ±5 detik atau saat balasan terkirim). */
function typing_(chatId) {
  try {
    tg_('sendChatAction', { chat_id: chatId || prop_('CHAT_ID', true), action: 'typing' });
  } catch (e) {}
}

function sendMessage_(text, keyboard, chatId) {
  var payload = {
    chat_id: chatId || prop_('CHAT_ID', true),
    text: text,
    parse_mode: 'HTML',
    disable_web_page_preview: true,
  };
  if (keyboard) payload.reply_markup = { inline_keyboard: keyboard };
  return tg_('sendMessage', payload);
}

function editMessage_(chatId, messageId, text, keyboard) {
  var payload = {
    chat_id: chatId,
    message_id: messageId,
    text: text,
    parse_mode: 'HTML',
    disable_web_page_preview: true,
  };
  payload.reply_markup = { inline_keyboard: keyboard || [] };
  return tg_('editMessageText', payload);
}

function answerCallback_(callbackId, text) {
  return tg_('answerCallbackQuery', { callback_query_id: callbackId, text: text || '' });
}

function btn_(text, data) {
  // callback_data maksimal 64 byte
  return { text: text, callback_data: String(data).slice(0, 64) };
}

/** Kirim teks panjang dipecah per 3800 karakter. */
function sendLong_(text, keyboard) {
  var chunks = [];
  var lines = text.split('\n');
  var cur = '';
  lines.forEach(function (l) {
    if ((cur + '\n' + l).length > 3800) {
      chunks.push(cur);
      cur = l;
    } else {
      cur = cur ? cur + '\n' + l : l;
    }
  });
  if (cur) chunks.push(cur);
  chunks.forEach(function (c, i) {
    sendMessage_(c, i === chunks.length - 1 ? keyboard : null);
  });
}
