const SIDES = { '1st': ' 1st', '2nd': ' 2nd', 両方: '（曲により1st・2nd）', 代奏: '（代奏・1st/2nd未定）', 未設定: '（1st・2nd未設定）', '': '' };
// その練習（曲を選んだときはその曲）での区分。曲で入れ替わる人は「両方」にまとめ、二重に数えない
function side(m, e, s) {
    const list = s ? [s] : e.phase === '詳細確定' && played(e).length ? [...new Set(played(e).map(r => r[0]))] : songs, on = list.filter(t => takes(m, t));
    if (!on.length) return list.some(t => sub(m, e, t)) ? '代奏' : list.every(t => off(m, t)) ? '' : '未設定';
    const set = [...new Set(on.map(t => sideOf(role(m, t))))];
    return set.includes('1st') && set.includes('2nd') ? '両方' : set.includes('') ? '未設定' : set[0]
}
// 出欠をまとめる単位。ふだんはパート。1st・2nd を誰も入力していないパートは分けない
function desks(p, group, e, s) {
    if (!group.some(m => m.split) || !D.people.some(m => m.p === p && m.roles.some(sideOf))) return [[nameP(p), group]];
    return Object.keys(SIDES).map(k => [nameP(p) + SIDES[k], group.filter(m => side(m, e, s) === k)]).filter(([, g]) => g.length)
}
// 参加予定に数えるか。遅刻・早退も含める。曲を選んだときは、その曲の時間に少しでもいる人（代奏を含む）を数える
function joins(x, s, slots) { return (s && slots.length ? slots : [null]).some(r => ['出席', '代奏', '遅刻', '早退', '途中参加', '一部参加', '時刻未定'].includes(result(x, s, r))) }
// 表示する練習。選んでいた練習がセクションの対象外なら、その日以降で最も近い対象の練習に移る
function current(days) {
    const from = D.events.find(e => e.id === selected)?.d || D.today, e = days.find(e => e.id === selected) || days.find(e => e.d >= from) || days.at(-1);
    if (e && e.id !== selected) go(e.id);
    return e
}
function go(id) { selected = id; song = filter = '' }
function step(n) {
    const days = D.events.filter(e => calls(e, layer)), next = days[days.indexOf(current(days)) + n];
    if (!next) return;
    go(next.id); render(); return true
}
// 縦のスクロールと取り違えないよう、横に大きく動いたときだけ切り替える
let touch;
document.addEventListener('touchstart', e => { const t = e.touches[0]; touch = e.touches.length === 1 && e.target.closest('#pager') ? [t.clientX, t.clientY] : null }, { passive: true });
document.addEventListener('touchend', e => {
    if (!touch) return;
    const t = e.changedTouches[0], x = t.clientX - touch[0], y = t.clientY - touch[1]; touch = null;
    if (Math.abs(x) > 50 && Math.abs(x) > 2 * Math.abs(y)) step(x < 0 ? 1 : -1)
});
document.addEventListener('touchcancel', () => touch = null);
function overview() {
    const days = D.events.filter(e => calls(e, layer)), e = current(days);
    if (!e) return layers(false) + '<p>該当する練習はありません</p>';
    const at = days.indexOf(e);
    const all = D.people.filter(m => (!layer || m.section === layer) && eligible_(m, e, ans(m, e))), parts = [...new Set(all.map(m => m.p))].sort((a, b) => partOrder(a) - partOrder(b));
    const slots = e.slots.filter(r => r[0] === song);
    const inactive = all.filter(m => song ? off(m, song) && !sub(m, e, song) : allOff(m, e, ans(m, e)));
    const list = all.filter(m => song ? takes(m, song) || sub(m, e, song) : !inactive.includes(m)), stats = slot => {
        const a = list.map(m => result(ans(m, e), e.phase === '詳細未定' ? '' : song, slot));
        return '<div class="stats">' + join([...new Set(a)].sort((s, t) => order.indexOf(s) - order.indexOf(t)).map(s => chip(s, a.filter(t => s === t).length))) + '</div>'
    };
    const arrow = (id, n, name, d) => '<button id="' + id + '" aria-label="' + name + '"' + (days[at + n] ? '' : ' disabled') + ' onclick="step(' + n + ')&&$(this.id).focus()"><svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="' + d + '"/></svg></button>';
    return '<article id="pager">' + arrow('prev', -1, '前の練習', 'M15 5l-7 7 7 7') + '<div><small class="at">' + (at + 1) + ' / ' + days.length + '件</small>' + heading(e) + '</div>' + arrow('next', 1, '次の練習', 'M9 5l7 7-7 7') + '</article>' + layers(false) +
        '<label>曲目<select onchange="song=this.value;render()"><option value="">練習全体</option>' + join((e.phase === '詳細未定' ? songs : [...new Set(played(e).map(r => r[0]))]).map(s => '<option value="' + esc(s) + '" ' + (song === s ? 'selected' : '') + '>' + esc(work(s)) + '</option>')) + '</select></label>' +
        '<article><h2>対象 ' + list.length + '人</h2>' + (inactive.length ? '<details><summary>降り番 ' + inactive.length + '人（集計外）</summary>' + join(inactive.map(m => '<p>' + esc(nameP(m.p) + '　' + m.n) + '</p>')) + '</details>' : '') + stats(null) + (song ? '<small>乗り番未設定 ' + all.filter(m => !role(m, song) && !off(m, song)).length + '人を除外。曲別指定を優先。</small>' + join(slots.map(r => '<b style="display:block">' + esc(r[1]) + ' – ' + esc(r[2]) + '</b>' + stats(r))) : '') +
        '<select aria-label="絞り込み" onchange="filter=this.value;render()"><option value="">全員を表示</option>' + options(['未回答', '欠席', '期限後', '代奏', '代奏確認'], filter) + '</select></article>' +
        (!song && filter === '代奏確認' ? '<p>曲目を選ぶと、乗り番のある欠席・一部参加・時刻未定の人を抽出します。</p>' : '') +
        join(parts.flatMap(p => desks(p, list.filter(m => m.p === p), e, song)).map(([name, group]) => {
            const subs = song ? group.filter(m => sub(m, e, song)).length : 0, rows = group.map(m => {
                const x = ans(m, e), s = result(x, song, null), times = slots.map(r => result(x, song, r)), need = song && (times.length ? times : [s]).some(t => ['欠席', '一部参加', '時刻未定', '遅刻', '早退', '途中参加'].includes(t));
                if (filter && !(filter === '代奏' ? (song ? s === '代奏' : Object.values(x.c).includes('代奏')) : filter === '代奏確認' ? need : filter === '期限後' ? x.late : s === filter)) return '';
                return '<div class="person"><div class="row"><b>' + esc(m.n) + '</b>' + chip(s, (x.a || '') + (x.b ? ' → ' + x.b : '')) + '</div><small class="works">' + (song ? esc(sub(m, e, song) ? '代奏' : role(m, song)) : songs.map((t, j) => e.slots.some(r => r[0] === t) ? t + ' ' + course(m, e, t, x) : m.roles[j] ? t + ' ' + m.roles[j] : '').filter(Boolean).map(t => '<span>' + esc(t) + '</span>').join(' ／ ')) + '</small> ' + (x.late ? '<small class="warn">期限後</small>' : '') + join(times.map((t, j) => '<div>' + esc(slots[j][1]) + '　' + chip(t) + '</div>')) + '</div>'
            });
            return rows.some(Boolean) ? '<article><h2>' + esc(name) + '　<span class="nowrap">' + group.filter(m => joins(ans(m, e), song, slots)).length + ' / ' + group.length + '人 参加予定</span>' + (subs ? '<span class="nowrap">（うち代奏 ' + subs + '人）</span>' : '') + '</h2>' + join(rows) + '</article>' : ''
        }))
}
