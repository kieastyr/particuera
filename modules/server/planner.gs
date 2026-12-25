// 運営用サイドバー。管理表のメニューからのみ開け、団員向けWebアプリからは呼び出せない（関数名末尾 _）
// データは開いた時点の写しを埋め込み、google.script.run 用の公開関数は追加しない
function plannerData_() {
    // 集計に使う列だけを渡す（氏名・かな・メモは含めない）
    const parts = parts_(), people = rows_('団員').map(([id, n, k, p, a, b, c, start, end]) => withPart_(parts, { id, p, roles: roles_([a, b, c]), start: day_(start), end: day_(end) }));
    const events = rows_('練習').map(([id, d, title, time, place, teacher, group, perc, detail, url, limit, phase]) => ({ id, d, title, time, group, perc, phase: phase_(phase) })).filter(e => e.phase === '詳細未定').sort((a, b) => a.d.localeCompare(b.d));
    return { today: today_(), people, events, answers: latest_((m, e) => events.some(t => t.id === e)), songs: songs_, composers: composers_, label: prop_().getProperty('TITLE') || '' };
}
function planner_() {
    const data = JSON.stringify(plannerData_()).replace(/</g, '\\u003c');
    SpreadsheetApp.getUi().showSidebar(HtmlService.createHtmlOutputFromFile('Admin').append('<script>boot(' + data + ')</script>').setTitle('曲順検討'));
}
