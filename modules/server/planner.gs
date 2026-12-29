// 運営用サイドバー。管理表のメニューからのみ開け、団員向けWebアプリからは呼び出せない（関数名末尾 _）
// データは開いた時点の写しを埋め込む。時間割の保存は、鍵を確かめる admin から saveSlots_ を呼ぶ
function plannerData_() {
    // 集計に使う列だけを渡す（氏名・かな・メモは含めない）
    const parts = parts_(), people = rows_('団員').map(([id, n, k, p, a, b, c, start, end]) => withPart_(parts, { id, p, roles: roles_([a, b, c]), start: day_(start), end: day_(end) }));
    const slots = rows_(SLOTS_), events = rows_('練習').map(([id, d, title, time, place, teacher, group, detail, url, limit, phase]) => ({ id, d, title, time, group, phase: phase_(phase), slots: slots.filter(r => r[0] === id).map(r => r.slice(1, 4)) })).filter(e => e.phase === '詳細未定').sort((a, b) => a.d.localeCompare(b.d));
    return { today: today_(), people, sections: sections_(parts, people), events, answers: latest_((m, e) => events.some(t => t.id === e)), songs: songs_, composers: composers_, label: prop_().getProperty('TITLE') || '' };
}
function planner_() {
    fillIds_();
    sidebar_(plannerData_(), '曲順検討');
}
