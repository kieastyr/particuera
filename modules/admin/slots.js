// ---- 時間割の入力（曲順検討の下の欄）。P.edit に練習ごとの入力を持ち、保存するまで管理表には書かない ----
let P = { edit: {}, ask: false, sure: false, wrong: '' };
const saved = e => e.slots.map(([n, a, b]) => [n, a.padStart(5, '0'), b.padStart(5, '0')]), rowsOf = e => P.edit[e.id] || saved(e);
const changed = e => JSON.stringify(rowsOf(e)) !== JSON.stringify(saved(e)), here = () => D.events.find(t => t.id === selected);
const clockAt = n => String(Math.floor(n / 60)).padStart(2, '0') + ':' + String(n % 60).padStart(2, '0'), minutes = t => t.slice(0, 2) * 60 + +t.slice(3);
function editRows() { const e = here(); P.ask = P.sure = false; P.wrong = ''; return P.edit[e.id] ||= saved(e) }
// 1行の説明。曲なら、乗り番のある人のうち最初から最後までいられる人数を出す（上のセクションの選択によらず全員）
function slotNote(e, [n, a, b]) {
    if (!D.songs.includes(n)) return '出欠には数えません' + (a && a === b ? '。団員には「' + esc(a + ' ' + n) + '」と出ます' : '');
    if (!a || !b || a >= b) return '時刻を入れると参加できる人数が出ます';
    const list = D.people.filter(m => eligible_(m, e, ans(m, e)) && takes(m, n)), range = span_(e.time);
    return '参加 <b>' + list.filter(m => result(ans(m, e), '', ['', a, b]) === '出席').length + ' / ' + list.length + ' 人</b>' + (range && (a < range[0] || b > range[1]) ? '　<span class="error">練習時間外です</span>' : '')
}
// 入力中の欄が閉じないよう、説明と保存ボタンだけを書き換える
function putSlot(i, k, v) { const r = editRows(); r[i][k] = v; $('slot' + i).innerHTML = slotNote(here(), r[i]); $('draft').disabled = !changed(here()) }
// 時刻は数字でも入れられる（1330・930・13:30・13）。端末の設定によらず24時間表記にする。読めなければ空文字
function readTime(v) {
    const t = v.normalize('NFKC').replace(/\s/g, '').match(/^(\d{1,2})(?::?(\d\d))?$/), s = t ? t[1].padStart(2, '0') + ':' + (t[2] || '00') : '';
    return /^([01]\d|2[0-3]):[0-5]\d$/.test(s) ? s : '';
}
// 打っている途中は4桁か「:」付きでそろったときだけ反映し、欄を離れたら表記をそろえる
function typeTime(i, k, el, done) {
    const v = readTime(el.value);
    if (!done && !(v && /^\d{4}$|[:：]/.test(el.value.normalize('NFKC').trim()))) return;
    putSlot(i, k, v); if (!done) return;
    if (v) el.value = v; else if (el.value.trim()) $('slot' + i).innerHTML = '<span class="error">時刻は 1330 か 13:30 のように入れてください</span>'
}
// 5分単位で動かす。13:02 のような半端な時刻は、まず近い5分にそろえる。空欄なら終了は開始から、開始は練習の始まりから
function stepTime(i, k, d) {
    const r = rowsOf(here())[i], from = r[k] || k === 2 && r[1] || (span_(here().time) || ['13:00'])[0], n = minutes(from) / 5;
    const v = clockAt(Math.max(0, Math.min(1435, (d > 0 ? Math.floor(n) + 1 : Math.ceil(n) - 1) * 5)));
    putSlot(i, k, v); $('time' + i + '-' + k).value = v
}
function keyTime(ev, i, k) { const d = { ArrowUp: 1, ArrowDown: -1 }[ev.key]; if (!d) return; ev.preventDefault(); typeTime(i, k, ev.target, true); stepTime(i, k, d) }
function timeBox(i, k, v) {
    const name = ['開始', '終了'][k - 1], at = i + ',' + k, step = (d, mark, say) => '<button aria-label="' + (i + 1) + '行目の' + name + 'を5分' + say + '" onclick="stepTime(' + at + ',' + d + ')">' + mark + '</button>';
    return '<div class="time"><span>' + name + '</span><div>' + step(-1, '−', '早く') + '<input type="text" inputmode="numeric" maxlength="5" autocomplete="off" placeholder="1330" aria-label="' + (i + 1) + '行目の' + name + '時刻" id="time' + i + '-' + k + '" value="' + esc(v) + '" onfocus="this.select()" oninput="typeTime(' + at + ',this,false)" onchange="typeTime(' + at + ',this,true)" onkeydown="keyTime(event,' + at + ')">' + step(1, '＋', '遅く') + '</div></div>'
}
function pickSlot(i, v) { const r = editRows(); r[i][0] = v === '' ? '' : D.songs[+v]; render() }
// 前の行の終わりから始める。曲はまだ入れていないものを先に選ぶ
function addSlot(free) {
    const r = editRows(), range = span_(here().time), a = r.at(-1)?.[2] || range?.[0] || '', len = free ? 15 : 60;
    const end = a && Math.min(minutes(a) + len, !free && range && a < range[1] ? minutes(range[1]) : 1439);
    r.push([free ? '休憩' : D.songs.find(s => !r.some(x => x[0] === s)) || D.songs[0], a, a && clockAt(end)]); render()
}
function dropSlot(i) { editRows().splice(i, 1); render() }
// 1つ上の行と入れ替える。それぞれの長さと、間の空き時間は保つ
function raiseSlot(i) {
    const r = editRows(), x = r[i - 1], y = r[i];
    if ([x, y].every(t => t[1] && t[2] && t[1] <= t[2]) && x[2] <= y[1]) {
        const start = minutes(x[1]), gap = minutes(y[1]) - minutes(x[2]), ly = minutes(y[2]) - minutes(y[1]), lx = minutes(x[2]) - minutes(x[1]);
        y[1] = clockAt(start); y[2] = clockAt(start + ly); x[1] = clockAt(start + ly + gap); x[2] = clockAt(start + ly + gap + lx)
    }
    r[i - 1] = y; r[i] = x; render()
}
function saveSlots(final) {
    const e = here(), rows = rowsOf(e), wrong = slotCheck_(rows, D.songs, e.time) || (final && !rows.length ? '時間割が空です。1行以上入れてから確定してください' : '');
    notes = []; error = ''; P.wrong = wrong;
    if (wrong || final && !P.ask) { P.ask = !wrong; return render() }
    P.ask = false;
    call('saveSlots', { id: e.id, was: e.slots, rows, final }, final ? '確定しています…' : '下書きを保存しています…', r => {
        const edit = { ...P.edit }; delete edit[e.id];
        boot({ ...r.state, token: D.token, demo: D.demo, panel: D.panel }); P.edit = edit; notes = r.notes;
        if (D.events.some(t => t.id === e.id)) selected = e.id;
        window.scrollTo?.(0, 0)
    })
}
function timetable(e) {
    const rows = rowsOf(e);
    return '<h2>時間割を決める</h2><small>曲のほか、「休憩」「資料読み合わせ」なども入れられます。曲以外の行は団員に見せるだけで、出欠には数えません。開場のように時刻だけを見せたい行は、開始と終了を同じにします。保存すると開始の早い順に並びます。</small>' +
        join(rows.map((r, i) => { const j = D.songs.indexOf(r[0]); return '<div class="box slot"><label>' + (i + 1) + '行目<select onchange="pickSlot(' + i + ',this.value)">' + options([...D.songs.map((s, k) => [k, work(s)]), ['', '自由記入']], j < 0 ? '' : j) + '</select></label>' +
            (j < 0 ? '<input type="text" maxlength="40" autocomplete="off" aria-label="' + (i + 1) + '行目の内容" value="' + esc(r[0]) + '" oninput="putSlot(' + i + ',0,this.value)">' : '') +
            '<div class="cells">' + timeBox(i, 1, r[1]) + timeBox(i, 2, r[2]) + '</div>' +
            '<div class="end"><div id="slot' + i + '">' + slotNote(e, r) + '</div><div class="tools">' + (i ? button('↑ 上へ', 'raiseSlot(' + i + ')') : '') + button('削除', 'dropSlot(' + i + ')') + '</div></div></div>' })) +
        '<div class="tools">' + button('＋ 曲', 'addSlot(false)') + button('＋ 休憩など', 'addSlot(true)') + '</div>' +
        (P.wrong ? '<p class="error" role="alert">' + esc(P.wrong) + '</p>' : '') +
        (P.ask ? '<div class="note"><b>' + esc(day(e) + ' ' + e.title) + ' を確定しますか？</b><p>段階を「詳細確定」に変えます。団員の画面に時間割が出て、曲ごとの出欠を答えられるようになります。この後の変更は、時間割詳細タブで行います。</p><div class="tools">' + button('確定する', 'saveSlots(true)', true) + button('やめる', 'P.ask=false;render()') + '</div></div>'
            : '<div class="box menu"><button id="draft" onclick="saveSlots(false)"' + (changed(e) ? '' : ' disabled') + '>下書きを保存</button><small>時間割詳細タブに書きます。団員にはまだ見えません。</small>' + act('確定して団員に見せる', 'saveSlots(true)', '時間割詳細タブに書き、段階を「詳細確定」に変えます。押すと確認が出ます。', true) + '</div>')
}
