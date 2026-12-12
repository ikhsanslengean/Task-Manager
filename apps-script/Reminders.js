/**
 * Reminder terjadwal. Pasang trigger dengan setupTriggers() sekali saja.
 *   07.30     morningBriefing   overdue, due hari ini, High aktif
 *   tiap jam  hourlyCheck       due besok dan yang baru overdue (07–21)
 *   10.00     waitingFollowup   follow-up item Waiting (hari kerja)
 *   16.30     eveningRecap      yang selesai hari ini dan yang belum
 * State reminder disimpan di sheet _Meta, bukan di sheet Work/Personal.
 * Trigger harian Apps Script berjalan dalam rentang ±15 menit dari jam yang diminta.
 */

function isSnoozed_(t) {
  return !!t.snooze_until && new Date(t.snooze_until).getTime() > Date.now();
}

function remindable_(t) {
  return isActive_(t) && !isSnoozed_(t);
}

function reminderActions_(t) {
  return [btn_('✅ Selesai', 't:done:' + t.id), btn_('😴 Snooze', 't:snz:' + t.id), btn_('📅 Due', 't:dl:' + t.id)];
}

function numberedKeyboard_(list) {
  return list.slice(0, 8).map(function (t, i) {
    return [btn_('✅ ' + (i + 1) + '. ' + t.title.slice(0, 40), 't:done:' + t.id)];
  });
}

function morningBriefing() {
  safeRun_('morningBriefing', function () {
    var today = todayStr_();
    var active = readAllTasks_().filter(remindable_);
    var overdue = active.filter(function (t) {
      return t.due && t.due < today;
    });
    var dueToday = active.filter(function (t) {
      return t.due === today;
    });
    var high = active.filter(function (t) {
      return t.priority === 'High' && !(t.due && t.due <= today);
    });
    var waiting = active.filter(function (t) {
      return t.status === 'Waiting';
    });

    var lines = ['☀️ <b>Briefing pagi</b> · ' + fmtDate_(today), ''];
    if (!overdue.length && !dueToday.length && !high.length) lines.push('Tidak ada yang mendesak hari ini 🎉', '');
    var numbered = [];
    function section(label, list) {
      if (!list.length) return;
      lines.push(label + ' (' + list.length + ')');
      list.sort(sortByUrgency_).forEach(function (t) {
        numbered.push(t);
        lines.push(numbered.length + '. ' + taskLine_(t, false));
      });
      lines.push('');
    }
    section('⚠️ <b>Overdue</b>', overdue);
    section('📌 <b>Due hari ini</b>', dueToday);
    section('🔴 <b>High aktif</b>', high);
    lines.push('Aktif: ' + active.length + ' · menunggu pihak lain: ' + waiting.length);
    sendLong_(lines.join('\n'), numberedKeyboard_(numbered));
  });
}

function hourlyCheck() {
  safeRun_('hourlyCheck', function () {
    var hour = Number(Utilities.formatDate(new Date(), TZ, 'H'));
    if (hour < WORK_HOURS.start || hour > WORK_HOURS.end) return;
    var today = todayStr_();
    var tomorrow = addDaysStr_(today, 1);

    readAllTasks_()
      .filter(remindable_)
      .forEach(function (t) {
        if (!t.due) return;
        var reminded = dayOf_(t.last_reminded);
        var header = null;
        if (t.due === tomorrow && reminded !== today) header = '⏰ <b>Due besok</b>';
        else if (t.due < today && t.due >= addDaysStr_(today, -2) && reminded < t.due) {
          // Baru overdue (≤2 hari). Overdue lama cukup di briefing pagi supaya tidak spam.
          header = '⚠️ <b>Lewat due date</b>';
        } else if (t.due === today && hour >= 13 && reminded !== today) header = '📌 <b>Due hari ini</b>';
        if (!header) return;
        sendMessage_(header + '\n' + taskLine_(t, true), [reminderActions_(t)]);
        touchTask_(t.id, { last_reminded: nowIso_() });
      });
  });
}

function waitingFollowup() {
  safeRun_('waitingFollowup', function () {
    var today = todayStr_();
    var dow = parseDate_(today).getDay();
    if (dow === 0 || dow === 6) return;

    var items = readAllTasks_().filter(function (t) {
      return t.status === 'Waiting' && remindable_(t) && dayOf_(t.last_followup) < today;
    });
    if (!items.length) return;
    items.sort(function (a, b) {
      return a.pic.localeCompare(b.pic) || sortByUrgency_(a, b);
    });
    sendMessage_('🔁 <b>Follow-up item Waiting</b> (' + items.length + ')');
    items.slice(0, 15).forEach(function (t) {
      var age = t.updated_at ? Math.round((Date.now() - new Date(t.updated_at).getTime()) / 86400000) : 0;
      var last = t.last_followup ? 'follow-up terakhir ' + fmtDate_(dayOf_(t.last_followup)) : 'belum pernah di-follow-up';
      sendMessage_(
        '⏳ <b>' + escHtml_(t.pic || '(tanpa PIC)') + '</b>\n' + taskLine_(t, false) + '\n<i>' + last + ' · ' + age + ' hari sejak update</i>',
        [[btn_('🔁 Sudah follow-up', 't:fu:' + t.id), btn_('✅ Selesai', 't:done:' + t.id)]]
      );
    });
  });
}

function eveningRecap() {
  safeRun_('eveningRecap', function () {
    var today = todayStr_();
    var all = readAllTasks_();
    var doneToday = all.filter(function (t) {
      return t.status === 'Done' && dayOf_(t.done_at) === today;
    });
    var open = all.filter(function (t) {
      return isActive_(t) && t.due && t.due <= today;
    });
    var tomorrow = all.filter(function (t) {
      return isActive_(t) && t.due === addDaysStr_(today, 1);
    });

    var lines = ['🌇 <b>Rekap sore</b> · ' + fmtDate_(today), '', '✅ <b>Selesai hari ini</b> (' + doneToday.length + ')'];
    doneToday.forEach(function (t) {
      lines.push('• <s>' + escHtml_(t.title) + '</s>');
    });
    if (!doneToday.length) lines.push('• belum ada');
    lines.push('');
    if (open.length) {
      lines.push('⏳ <b>Belum selesai (due ≤ hari ini)</b> (' + open.length + ')');
      open.sort(sortByUrgency_).forEach(function (t, i) {
        lines.push(i + 1 + '. ' + taskLine_(t, false));
      });
      lines.push('');
    }
    if (tomorrow.length) {
      lines.push('📅 <b>Due besok</b> (' + tomorrow.length + ')');
      tomorrow.sort(sortByUrgency_).forEach(function (t) {
        lines.push('• ' + taskLine_(t, false));
      });
    }
    sendLong_(lines.join('\n'), numberedKeyboard_(open));
  });
}

function safeRun_(name, fn) {
  try {
    fn();
  } catch (err) {
    reportError_(name, err);
  }
}
