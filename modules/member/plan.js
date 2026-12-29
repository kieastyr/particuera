function layers(plan) {
    return '<div class="layers">' + join(['', ...D.sections].map(g => '<button class="' + ((plan ? planLayer : layer) === g ? 'active' : '') + '" onclick="' + (plan ? 'planLayer' : 'layer') + '=this.dataset.g;render()" data-g="' + esc(g) + '">' + esc(g || '全体') + '</button>')) + '</div>'
}
function calGuide(b) { const n = $('calnote'); n.hidden = !n.hidden; b.setAttribute('aria-expanded', String(!n.hidden)) }
// 連絡にそのまま貼れる、練習1件分の文章。例: 1/17(日) 合奏 C　13:00〜17:00
function planText(e) {
    const range = span_(e.time);
    return [day(e).replace(/(^|\/)0/g, '$1') + ' ' + e.title + '　' + (range ? range.join('〜') : e.time || '時間未定'), e.place || '会場未定', /^https:\/\//.test(e.url) ? e.url : '', ...e.slots.map(([s, a, b]) => slotTime_(a, b, '〜') + ' ' + s)].filter(Boolean).join('\n')
}
// Apps Script の画面は枠の中で動き、navigator.clipboard が使えないことがあるので、選択してコピーする方法を先に試す
// どちらもできなければ、文章を選んだ状態で見せて、手でコピーしてもらう
async function copyPlan(b) {
    const text = planText(D.events.find(e => e.id === b.dataset.id)), note = b.parentNode.nextElementSibling, box = note.lastElementChild;
    box.value = text; box.rows = text.split('\n').length + 1; note.hidden = false; box.focus({ preventScroll: true }); box.setSelectionRange(0, text.length);
    let ok = false;
    try { ok = document.execCommand('copy') } catch (e) { }
    if (!ok) try { await window.navigator.clipboard.writeText(text); ok = true } catch (e) { }
    if (!ok) return;
    note.hidden = true; b.focus({ preventScroll: true }); b.textContent = 'コピーしました';
    setTimeout(() => b.textContent = COPY, 2000)
}
const COPY = '予定をコピー';
function calendar() {
    const a = D.events.filter(e => calls(e, planLayer));
    // 1件1行の一覧。詳細は各行を開いたときだけ表示する
    const row = e => '<details class="plan"><summary><span class="row"><span><span class="date">' + day(e) + '</span><b>' + esc(e.title) + '</b></span>' + phaseTag(e) + '</span><span class="row"><span class="muted">' + esc(e.time || '時間未定') + '　' + esc(e.place || '会場未定') + '</span>' + myChip(e) + '</span></summary><div>' + (access(e) ? '<p>' + access(e) + '</p>' : '') + info(e, true) + '<div class="acts"><button onclick="openAll(this.dataset.id)" data-id="' + esc(e.id) + '">この練習の出欠を見る</button><button aria-live="polite" onclick="copyPlan(this)" data-id="' + esc(e.id) + '">' + COPY + '</button></div><div class="copybox" hidden><small>コピーできませんでした。下の文章を選んでコピーしてください。</small><textarea aria-label="コピーする文章" readonly></textarea></div></div></details>';
    const cards = list => { let m = ''; return join(list.map(e => { const h = e.d.slice(0, 7) !== m ? '<h3 class="month">' + (m = e.d.slice(0, 7)).replace('-', '年').replace(/年0?/, '年') + '月</h3>' : ''; return h + row(e) })) || '<p>該当する練習はありません</p>' };
    // 見出しの右に置く小さなボタン。アイコンは画面内に描く（外部画像・Googleのロゴは使わない）
    const icon = '<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4M12 13v5M9.5 15.5h5"/></svg>';
    // Google カレンダーの登録はパソコンのブラウザでしかできない（Google の制限）。スマホではリンクを開かず、登録のしかたを案内する
    const phone = /Android|iPhone|iPad|iPod/.test(window.navigator?.userAgent || '');
    const guide = D.calendar && phone ? '<div id="calnote" class="calnote" role="status" hidden><b>パソコンで登録してください</b><p>Google の制限で、スマホからはカレンダーを登録できません。パソコンでこの出欠表を開き、同じ「カレンダーに追加」を押してください。</p><p>スマホと同じ Google アカウントで一度登録すれば、スマホの Google カレンダーにも表示され、変更も自動で反映されます。</p></div>' : '';
    const cal = guide ? '<button class="cal" aria-controls="calnote" aria-expanded="false" onclick="calGuide(this)">' + icon + '<span>カレンダーに追加</span></button>' : D.calendar ? '<a class="cal" target="_blank" rel="noopener noreferrer" href="' + esc(D.calendar) + '" title="Googleカレンダーに追加（全セクションの練習が入り、変更も自動で反映されます）">' + icon + '<span>カレンダーに追加</span></a>' : trial ? '<button class="cal" disabled title="体験版では無効">' + icon + '<span>カレンダーに追加</span></button>' : '';
    return '<div class="planhead"><h2>練習予定</h2>' + cal + '</div>' + guide + layers(true) + cards(a.filter(e => e.d >= D.today)) + '<details><summary>過去の練習</summary>' + cards(a.filter(e => e.d < D.today).reverse()) + '</details>'
}
