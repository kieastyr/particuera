// 任意。運営アカウントの共有Googleカレンダーへ練習予定を書き出す（外部データの更新）
// 各予定に練習IDのタグを付けて照合し、変わった予定だけを更新する。タグのない予定には触れない
const CAL_TAG_ = 'particuera', CAL_HASH_ = 'particuera-hash';
function calendarItems_() {
    const slots = rows_(SLOTS_), work = s => { const c = composers_[songs_.indexOf(s)]; return c ? c + '：' + s : s }, skipped = [];
    const items = rows_('練習').filter(r => ['詳細未定', '詳細確定'].includes(phase_(r[11]))).map(([id, d, title, time, place, teacher, group, perc, detail, url, limit, raw]) => {
        const phase = phase_(raw);
        if (!/^\d{4}-\d{2}-\d{2}$/.test(d)) { skipped.push(id); return null }
        const t = time.match(/(\d{1,2}):(\d\d)\s*[-~〜～–]\s*(\d{1,2}):(\d\d)/), at = (h, m) => new Date(d + 'T' + h.padStart(2, '0') + ':' + m + ':00+09:00');
        const start = t && at(t[1], t[2]), end = t && at(t[3], t[4]), timed = !!t && !isNaN(start) && !isNaN(end) && start < end;
        const lines = [phase === '詳細確定' ? '詳細確定' : '詳細未定・出欠受付中'];
        if (time) lines.push('時間 ' + time);
        if (teacher) lines.push('指導 ' + teacher);
        if (group) lines.push('対象 ' + group + (perc === '無' ? '（打楽器なし）' : ''));
        if (limit) lines.push('回答期限 ' + limit);
        if (/^https:\/\//.test(url)) lines.push('アクセス ' + url);
        // 時間割と進行予定はアプリと同じく確定後だけ載せる
        if (phase === '詳細確定') { const own = slots.filter(r => r[0] === id); if (own.length) lines.push('', ...own.map(([, s, a, b]) => a + '–' + b + '　' + work(s))); if (detail) lines.push('', detail) }
        lines.push('', 'PartiCuera から自動で反映しています。このカレンダーで直接編集しても、次に上書きしたときに PartiCuera の内容に戻ります。');
        return { id, title: title + (phase === '詳細未定' ? '（詳細未定）' : ''), d, timed, start: timed ? start : null, end: timed ? end : null, location: place, description: lines.join('\n') };
    }).filter(Boolean);
    return { items, skipped };
}
function calendarHash_(x) { return Utilities.base64EncodeWebSafe(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, JSON.stringify(x), Utilities.Charset.UTF_8)) }
// 終日予定の日付。スクリプトのタイムゾーンが日本時間でなくても日付がずれにくいよう正午を使う
const calendarDay_ = d => new Date(d + 'T12:00:00+09:00');
// 練習予定用のカレンダーを新しく作り、IDを登録する。公開範囲は CalendarApp では変えられないので、運営がカレンダーの設定で決める
function calendarNew_() {
    locked_(() => {
        const get = k => (prop_().getProperty(k) || '').trim();
        if (get('CALENDAR_ID')) throw Error('カレンダーは登録済みです（スクリプト プロパティ CALENDAR_ID）。新しく作る必要はありません');
        if (get('CALENDAR_LINK')) throw Error('CALENDAR_LINK が登録されています。同じカレンダーのIDを CALENDAR_ID に登録してください。新しいカレンダーを作るときは、先に CALENDAR_LINK を消します');
        const name = (get('TITLE') || 'PartiCuera') + ' 練習予定', cal = CalendarApp.createCalendar(name, { timeZone: 'Asia/Tokyo' });
        prop_().setProperties({ CALENDAR_ID: cal.getId() }, false);
        keepSettings_(book_());
        refreshMenu_();
        notify_('Google カレンダー「' + name + '」を作りました。まだ非公開です', 10);
    });
}
// 共有リンクの cid は、カレンダーIDを base64 にして末尾の = を除いたもの
const calendarCid_ = id => Utilities.base64EncodeWebSafe(id).replace(/=+$/, '');
// 公開範囲を決めた後に、団員画面へ「カレンダーに追加」を出す
function calendarShow_() {
    locked_(() => {
        const id = (prop_().getProperty('CALENDAR_ID') || '').trim();
        if (!id) throw Error('先に CALENDAR_ID を登録してください');
        prop_().setProperties({ CALENDAR_LINK: 'https://calendar.google.com/calendar/u/0?cid=' + calendarCid_(id) }, false);
        keepSettings_(book_());
        notify_('団員画面の練習予定に「カレンダーに追加」を出しました', 10);
    });
}
function calendarSync_() {
    return locked_(() => {
        const id = (prop_().getProperty('CALENDAR_ID') || '').trim();
        if (!/^[\w.+-]+@[\w.-]+$/.test(id)) throw Error('CALENDAR_ID にカレンダーIDを設定してください（カレンダーの設定 →「カレンダーの統合」）');
        const cal = CalendarApp.getCalendarById(id);
        if (!cal) throw Error('カレンダーが見つかりません。CALENDAR_ID と、このアカウントの編集権限を確認してください');
        const { items, skipped } = calendarItems_(), want = new Map(items.map(x => [x.id, x])), seen = new Set(), n = { add: 0, update: 0, remove: 0, keep: 0 };
        const opts = x => ({ location: x.location, description: x.description });
        for (const ev of cal.getEvents(new Date('2000-01-01T00:00:00Z'), new Date('2100-01-01T00:00:00Z'))) {
            const key = ev.getTag(CAL_TAG_);
            if (!key) continue;
            // 日付形式の誤りで読めなかった練習は、既存の予定をそのまま残す
            if (skipped.includes(key) && !seen.has(key)) { seen.add(key); n.keep++; continue }
            const x = want.get(key);
            // 対象外（開催未定・中止・削除済み）、重複、終日と時刻指定の切替は作り直す
            if (!x || seen.has(key) || ev.isAllDayEvent() === x.timed) { ev.deleteEvent(); n.remove++; Utilities.sleep(100); continue }
            seen.add(key);
            const h = calendarHash_(x);
            if (ev.getTag(CAL_HASH_) === h) { n.keep++; continue }
            ev.setTitle(x.title); ev.setLocation(x.location); ev.setDescription(x.description);
            if (x.timed) ev.setTime(x.start, x.end); else ev.setAllDayDate(calendarDay_(x.d));
            ev.setTag(CAL_HASH_, h); n.update++; Utilities.sleep(100);
        }
        for (const x of items) {
            if (seen.has(x.id)) continue;
            const ev = x.timed ? cal.createEvent(x.title, x.start, x.end, opts(x)) : cal.createAllDayEvent(x.title, calendarDay_(x.d), opts(x));
            ev.setTag(CAL_TAG_, x.id); ev.setTag(CAL_HASH_, calendarHash_(x)); n.add++; Utilities.sleep(100);
        }
        const msg = 'カレンダーに上書きしました: 追加 ' + n.add + '、更新 ' + n.update + '、削除 ' + n.remove + '、変更なし ' + n.keep + (skipped.length ? '。日付形式の誤りで ' + skipped.length + ' 件を飛ばしました（練習ID ' + skipped.join(', ') + '）' : '');
        notify_(msg, 10)
        return { ...n, skipped };
    })
}
