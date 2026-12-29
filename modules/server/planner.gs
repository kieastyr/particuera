// 運営用サイドバー。管理表のメニューからのみ開け、団員向けWebアプリからは呼び出せない（関数名末尾 _）
// データは開いた時点の写しを埋め込む。時間割の保存は、鍵を確かめる admin から saveSlots_ を呼ぶ
// 詳細確定の練習で、曲に使う時間を曲と練習形態ごとに足す。過去の練習も入れ、曲以外の行と読めない時刻は数えない
// 戻り値: { events: 曲の入った練習の数, rows: [[曲名, 練習形態（なければ空）, 分]] }
function songTime_(list, slots) {
    const forms = new Map(list.filter(r => phase_(r[10]) === '詳細確定').map(r => [r[0], String(r[5]).trim()])), sum = new Map(), used = new Set();
    for (const [id, s, a, b] of slots) {
        if (!forms.has(id) || !songs_.includes(s) || ![a, b].every(t => /^([01]?\d|2[0-3]):[0-5]\d$/.test(t))) continue;
        const [from, to] = [a, b].map(t => { const [h, m] = t.split(':'); return h * 60 + +m }), key = JSON.stringify([s, forms.get(id)]);
        if (from < to) { sum.set(key, (sum.get(key) || 0) + to - from); used.add(id) }
    }
    return { events: used.size, rows: [...sum].map(([k, n]) => [...JSON.parse(k), n]) };
}
function plannerData_() {
    // 集計に使う列だけを渡す（氏名・かな・メモは含めない）
    const parts = parts_(), people = rows_('団員').map(([id, n, k, p, a, b, c, start, end]) => withPart_(parts, { id, p, roles: roles_([a, b, c]), start: day_(start), end: day_(end) }));
    const slots = rows_(SLOTS_), list = events_(), events = list.map(([id, d, title, time, place, teacher, group, detail, url, limit, phase]) => ({ id, d, title, time, group, phase: phase_(phase), slots: slots.filter(r => r[0] === id).map(r => r.slice(1, 4)) })).filter(e => e.phase === '詳細未定').sort((a, b) => a.d.localeCompare(b.d));
    return { today: today_(), people, sections: sections_(parts, people), events, answers: latest_((m, e) => events.some(t => t.id === e)), time: songTime_(list, slots), songs: songs_, composers: composers_, label: prop_().getProperty('TITLE') || '' };
}
function planner_() {
    fillIds_();
    sidebar_(plannerData_(), '曲順検討');
}
