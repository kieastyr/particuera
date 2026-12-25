function choice(i, s, j, x) {
    const name = esc(work(s)), down = off(me, s);
    if (!down && !takes(me, s)) return '<p>' + name + ' ・ 乗り番未設定</p>';
    // 空の値は曲別指定なし。上で選んだ練習全体の回答をそのまま使う
    const values = down ? options(['降り番', '代奏'], x.c[s]) : '<option value="">練習全体と同じ（' + esc(label(x.s || '未回答')) + '）</option>' + options(['出席', '欠席', '未定'], x.c[s]);
    return '<label>' + name + '　<span class="nowrap">' + (down ? '本来は降り番' : esc(me.roles[j])) + '</span><select onchange="override(' + i + ',' + j + ',this.value)">' + values + '</select></label>'
}
function personal() {
    const list = D.events.filter(relevant), up = list.filter(e => e.d >= D.today), left = unanswered();
    return '<div class="row"><h2>今後の予定</h2><b id="count"></b></div><div class="bar"><div id="done"></div></div><div class="row"><label><input type="checkbox" ' + (only ? 'checked' : '') + ' onchange="only=this.checked;render()"> 未回答のみ</label><button onclick="bulk()">未回答を一括で出席</button></div>' +
        join(up.filter(e => !only || left.includes(e) || dirty.has(e.id)).map(card)) +
        '<button onclick="past=!past;render()">' + (past ? '閉じる' : '過去の予定を表示') + ' ・ ' + (list.length - up.length) + '件</button>' + (past ? join(list.filter(e => e.d < D.today).reverse().map(card)) : '')
}
function card(e) {
    const x = mine(e), i = D.events.indexOf(e);
    return '<article id="card' + i + '">' + heading(e) + '<div id="edit' + i + '">' + controls(i) + '</div></article>'
}
const outside = (e, t) => { const r = span_(e.time); return !!(r && t) && (t <= r[0] || t >= r[1]) };
// 到着・退出の入力欄。練習時間が決まっていれば、その間の 00・15・30・45 分から選ぶ（13:50 開始なら 14:00 から）。決まっていなければ自由に入れる
function clock(e, i, k, val) {
    const r = span_(e.time), on = ' oninput="edit(' + i + ').' + k + '=this.value"';
    if (!r) return '<input type="time" value="' + esc(val) + '"' + on + '>';
    const min = t => t.slice(0, 2) * 60 + +t.slice(3), list = [];
    for (let m = (Math.floor(min(r[0]) / 15) + 1) * 15; m < min(r[1]); m += 15) list.push(String(Math.floor(m / 60)).padStart(2, '0') + ':' + String(m % 60).padStart(2, '0'));
    // 以前の回答が選択肢にない場合（練習時間の変更など）も、黙って消さずに残して見せる
    if (val && !list.includes(val)) list.push(val), list.sort();
    return '<select' + on + '><option value="">時刻未定</option>' + join(list.map(t => '<option value="' + t + '"' + (t === val ? ' selected' : '') + '>' + t + (outside(e, t) ? '（練習時間外）' : '') + '</option>')) + '</select>'
}
function controls(i) {
    const e = D.events[i], x = mine(e);
    return '<div class="opts">' + join(states.map(s => '<button data-s="' + s + '" class="' + (x.s === s ? 'active' : '') + '" aria-pressed="' + (x.s === s) + '" onclick="change(' + i + ',this.dataset.s)">' + label(s) + '</button>')) + '</div>' +
        (allOff(me, e, x) ? '<p class="tag">全曲降り番 ・ 回答不要</p>' : !x.s ? '<small>未回答</small>' : '') + (x.late ? '<small class="warn"> 期限後変更</small>' : '') +
        '<div class="row">' + join(['到着', '退出'].map((l, j) => [j ? '早退' : '遅刻', '途中参加'].includes(x.s) ? '<label>' + l + '予定' + clock(e, i, j ? 'b' : 'a', j ? x.b : x.a) + '</label>' : '')) + '</div>' +
        (e.phase === '詳細確定' ? '<details open><summary>乗り番・曲別出欠</summary><small>代奏はその曲への参加を示します。全体の出欠も選んでください。</small>' +
            join(songs.map((s, j) => e.slots.some(r => r[0] === s) ? choice(i, s, j, x) : '')) + '</details>' : '<small>今は参加できる時間をお知らせください。</small>')
}
function edit(i) { const e = D.events[i]; if (!dirty.has(e.id)) dirty.set(e.id, JSON.parse(JSON.stringify(ans(me, e)))); status(); return dirty.get(e.id) }
function override(i, j, v) {
    const c = edit(i).c; if (!v || v === '降り番') delete c[songs[j]]; else c[songs[j]] = v;

    const e = D.events[i]; if (!edit(i).s && !Object.keys(edit(i).c).length && !ans(me, e).s) { dirty.delete(e.id) }
    $('edit' + i).innerHTML = controls(i); status()
}
function change(i, s) { const x = edit(i); x.s = s; if (!['遅刻', '途中参加'].includes(s)) x.a = ''; if (!['早退', '途中参加'].includes(s)) x.b = ''; $('edit' + i).innerHTML = controls(i); status() }
function bulk() { unanswered().forEach(e => edit(D.events.indexOf(e)).s = '出席'); render() }
