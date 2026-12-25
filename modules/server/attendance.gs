function check_(pass) {
    const expected = prop_().getProperty('GROUP_PASSWORD');
    if (!expected || typeof pass !== 'string' || pass !== expected) throw Error('共通パスワードを確認してください');
    if (moved_()) throw Error('この出欠表は移転のため、今は使えません。ページを開き直すと案内が表示されます');
}
function roster(pass) {
    check_(pass);
    const parts = parts_();
    return rows_('団員').filter(r => !day_(r[8]) || day_(r[8]) > today_()).map(([id, n, k, p]) => ({ id, n, p, section: partOf_(parts, p)?.section || '' }));
}
function doGet() { const to = moved_(); return (to ? movedPage_(to) : HtmlService.createHtmlOutputFromFile('Index')).setTitle('PartiCuera｜練習出欠').addMetaTag('viewport', 'width=device-width, initial-scale=1').setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL) }
function state_(key) {
    check_(key?.pass);
    const today = today_(), parts = parts_(), people = rows_('団員').map(([id, n, k, p, a, b, c, start, end]) => withPart_(parts, { id, n, p, roles: roles_([a, b, c]), start: day_(start), end: day_(end) }));
    const me = people.filter(m => m.id === key.id && (!m.end || m.end > today));
    if (me.length !== 1) throw Error('氏名を選択し直してください');
    const my = me[0].id;
    const lost = people.find(m => (!m.end || m.end > today) && !m.section);
    if (lost) throw Error('団員タブのパート「' + lost.p + '」（団員ID ' + lost.id + '）がパートタブにありません。パートタブに追加するか、団員のパートを直してください');
    const slots = rows_('曲枠');
    const badSong = slots.find(([id, s]) => !songs_.includes(s));
    if (badSong) throw Error('曲枠の曲名「' + badSong[1] + '」（練習ID ' + badSong[0] + '）が設定と一致しません。曲名は ' + songs_.map(s => '「' + s + '」').join('') + ' のいずれかと完全に同じにしてください（スクリプト プロパティ SONG_1〜3）');
    const badTime = slots.find(([id, s, a, b]) => ![a, b].every(t => /^([01]\d|2[0-3]):[0-5]\d$/.test(t)) || a >= b);
    if (badTime) throw Error('曲枠の時刻（練習ID ' + badTime[0] + '、' + badTime[1] + '、' + badTime[2] + '〜' + badTime[3] + '）を確認してください。HH:mm 形式で、開始は終了より前にします');
    const events = rows_('練習').map(([id, d, title, time, place, teacher, group, perc, detail, url, limit, raw]) => ({ phase: phase_(raw), id, d, title, time, place, teacher, group, perc, detail: phase_(raw) === "詳細確定" ? detail : "", url, limit, slots: phase_(raw) === "詳細確定" ? slots.filter(r => r[0] === id).map(r => r.slice(1)) : [] })).filter(e => ['詳細未定', '詳細確定'].includes(e.phase)).sort((a, b) => a.d.localeCompare(b.d));
    // 表示する練習と名簿にいる団員の回答だけを、最新の行から作る。曲別JSONは詳細確定の練習で、許される回答だけを残す
    const byM = new Map(people.map(m => [m.id, m])), byE = new Map(events.map(e => [e.id, e]));
    const answers = latest_((mid, eid) => byM.has(mid) && byE.has(eid), ([mid, eid, s, a, b, n, c, ts, v, late]) => {
        const m = byM.get(mid), e = byE.get(eid), x = { s, a, b, n: '', c: e.phase === '詳細確定' ? JSON.parse(c) : {}, v, late };
        for (const t of Object.keys(x.c)) { const i = songs_.indexOf(t); if (i < 0 || !allowed_(m, e, i, x.c[t])) delete x.c[t] }
        return x;
    });
    // 団員が共有カレンダーを追加するためのリンク。Googleカレンダーの共有リンク以外は渡さない
    const link = (prop_().getProperty('CALENDAR_LINK') || '').trim(), calendar = /^https:\/\/calendar\.google\.com\/[^\s"'<>]*$/.test(link) ? link : '';
    return { today, my, people, parts: parts.map(p => p.name), events, answers, songs: songs_, composers: composers_, calendar, label: prop_().getProperty('TITLE') || '練習出欠' };
}
function loadData(key) { return state_(key) }
function allowed_(m, e, i, v) {
    if (e.phase !== '詳細確定' || !e.slots.some(t => t[0] === songs_[i])) return false;
    return off_(m, i) ? v === '代奏' : !!m.roles[i] && ['出席', '欠席', '未定'].includes(v)
}
// 団員×練習ごとの最新の回答。履歴は下の行ほど新しいので、下から読み、一度見た組み合わせより上の行は飛ばす
// keep(m, e): 残す組み合わせか。read(row): 残す行の読み方（最新の行だけで呼ぶ）
function latest_(keep = () => true, read = ([m, e, s, a, b]) => ({ s, a, b })) {
    const rows = rows_('履歴'), out = {};
    for (let i = rows.length - 1; i >= 0; i--) {
        const r = rows[i], k = r[0] + '/' + r[1];
        if (k in out || !keep(r[0], r[1])) continue;
        out[k] = read(r);
    }
    return out;
}
function saveData(key, batch) {
    return locked_(() => {
        const D = state_(key), m = D.people.find(p => p.id === D.my), seen = new Set();
        if (!Array.isArray(batch) || !batch.length || batch.length > D.events.length) throw Error('件数エラー');
        const out = batch.map(({ id, s, a, b, n, c, v, revision }) => {
            const e = D.events.find(x => x.id === id), old = D.answers[m.id + '/' + id];
            if (!e || revision !== JSON.stringify([e.d, e.time, e.phase, e.slots, m.roles]) || seen.has(id) || !eligible_(m, e, old) || (old?.v || '') !== v) throw Error('更新が競合したか、対象外です。再読み込みしてください');
            seen.add(id);
            if (!['出席', '欠席', '早退', '遅刻', '未定', '途中参加'].includes(s) || typeof n !== 'string' || n.length > 200) throw Error('出欠・メモを確認');
            const valid = t => typeof t === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(t);
            if (!['遅刻', '途中参加'].includes(s)) a = '';
            if (!['早退', '途中参加'].includes(s)) b = '';
            if (a && !valid(a) || b && !valid(b) || a && b && a >= b) throw Error('時刻を確認');
            const range = span_(e.time);
            if (range && [a, b].some(t => t && (t <= range[0] || t >= range[1]))) throw Error('到着・退出時刻は練習時間（' + range.join('〜') + '）の中から選んでください');
            const clean = {};
            for (const song of Object.keys(c)) {
                const i = songs_.indexOf(song);
                if (i < 0 || !allowed_(m, e, i, c[song])) throw Error('乗り番または曲枠を確認し、再読み込みしてください');
                clean[song] = c[song];
            }
            return [m.id, id, s, a, b, "", JSON.stringify(clean), new Date().toISOString(), uuid_(), e.limit && D.today > e.limit ? '期限後' : ''];
        });
        append_('履歴', out); SpreadsheetApp.flush();
        // ロック中なので他の保存は割り込まない。履歴を読み直さず、書いた行で手元の結果を更新する
        for (const [mid, eid, s, a, b, n, c, ts, v, late] of out) D.answers[mid + '/' + eid] = { s, a, b, n: '', c: JSON.parse(c), v, late };
        return D;
    })
}
