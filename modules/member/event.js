const phaseTag = e => '<span class="tag">' + (e.phase === '詳細確定' ? '詳細確定' : '詳細未定 ・ 出欠受付中') + '</span>';
const access = e => /^https:\/\//.test(e.url) ? '<a target="_blank" rel="noopener noreferrer" href="' + esc(e.url) + '">アクセス ↗</a>' : '';
function info(e, flat) {
    return '<p class="muted">' + esc(e.teacher) + '　' + esc(e.group) + (e.perc === '無' ? ' ・打楽器なし' : '') + '</p>' + (e.limit ? '<small class="' + (e.limit < D.today ? 'warn' : '') + '">回答期限 ' + esc(e.limit) + '</small>' : '') + join(e.slots.map(([s, a, b]) => '<div>' + esc(a + ' – ' + b + '　' + work(s)) + '</div>')) + (e.detail ? (flat ? '<b>進行予定</b><pre>' + esc(e.detail) + '</pre>' : '<details><summary>進行予定</summary><pre>' + esc(e.detail) + '</pre></details>') : '')
}
function heading(e) {
    return phaseTag(e) + '<div class="row"><span class="date">' + day(e) + '</span><b>' + esc(e.title) + '</b></div><h2>' + esc(e.time || '時間未定') + '</h2><p>' + esc(e.place || '会場未定') + ' ' + access(e) + '</p>' + info(e, false)
}
