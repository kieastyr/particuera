function layers(plan) {
    return '<div class="layers">' + join(['', ...groups].map(g => '<button class="' + ((plan ? planLayer : layer) === g ? 'active' : '') + '" onclick="' + (plan ? 'planLayer' : 'layer') + '=this.dataset.g;render()" data-g="' + g + '">' + (g || '全体') + '</button>')) + '</div>'
}
function calendar() {
    const a = D.events.filter(e => calls(e, planLayer));
    // 1件1行の一覧。詳細は各行を開いたときだけ表示する
    const row = e => '<details class="plan"><summary><span class="row"><span><span class="date">' + day(e) + '</span><b>' + esc(e.title) + '</b></span>' + phaseTag(e) + '</span><span class="row"><span class="muted">' + esc(e.time || '時間未定') + '　' + esc(e.place || '会場未定') + '</span>' + myChip(e) + '</span></summary><div>' + (access(e) ? '<p>' + access(e) + '</p>' : '') + info(e, true) + '<p><button class="wide" onclick="openAll(this.dataset.id)" data-id="' + esc(e.id) + '">この練習の出欠を見る</button></p></div></details>';
    const cards = list => { let m = ''; return join(list.map(e => { const h = e.d.slice(0, 7) !== m ? '<h3 class="month">' + (m = e.d.slice(0, 7)).replace('-', '年').replace(/年0?/, '年') + '月</h3>' : ''; return h + row(e) })) || '<p>該当する練習はありません</p>' };
    // 見出しの右に置く小さなボタン。アイコンは画面内に描く（外部画像・Googleのロゴは使わない）
    const icon = '<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4M12 13v5M9.5 15.5h5"/></svg>';
    const cal = D.calendar ? '<a class="cal" target="_blank" rel="noopener noreferrer" href="' + esc(D.calendar) + '" title="Googleカレンダーに追加（全セクションの練習が入り、変更も自動で反映されます）">' + icon + '<span>カレンダーに追加</span></a>' : trial ? '<button class="cal" disabled title="体験版では無効">' + icon + '<span>カレンダーに追加</span></button>' : '';
    return '<div class="planhead"><h2>練習予定</h2>' + cal + '</div>' + layers(true) + cards(a.filter(e => e.d >= D.today)) + '<details><summary>過去の練習</summary>' + cards(a.filter(e => e.d < D.today).reverse()) + '</details>'
}
