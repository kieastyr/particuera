function relevant(e) { return eligible_(me, e, ans(me, e)) }
const unanswered = () => D.events.filter(e => e.d >= D.today && relevant(e) && !allOff(me, e, mine(e)) && !mine(e).s);
// 練習予定の行に出す自分の回答。対象外の練習には出さない
function myChip(e) {
    if (!relevant(e)) return '';
    const x = mine(e); return chip(allOff(me, e, x) ? '降り番' : x.s || '未回答', dirty.has(e.id) ? '（未保存）' : '')
}
function off(m, s) { return off_(m, songs.indexOf(s)) }
// 曲の枠だけ。「休憩」などの自由記入は時間割に見せるだけで、出欠では数えない
const played = e => e.slots.filter(r => songs.includes(r[0]));
function sub(m, e, s) { return e.phase === '詳細確定' && off(m, s) && ans(m, e).c[s] === '代奏' }
function allOff(m, e, x) { return e.phase === '詳細確定' && played(e).length && played(e).every(([s]) => off(m, s) && x.c[s] !== '代奏') }
function course(m, e, s, x) {
    if (off(m, s)) return x.c[s] === '代奏' ? '代奏' : '降り番';
    return takes(m, s) ? result(x, s, null) : '未設定'
}
