// 出欠の判定。サーバーと2つの画面のどれにも同じものを組み込む
// Code.gs では公開関数にならないよう、名前の末尾に _ を付ける
// 練習の対象か。セクションはパートタブで決まり、練習タブG列ではヴァイオリン・中低弦を「弦」と書く
function eligible_(m, e, x) {
    const g = ['ヴァイオリン', '中低弦'].includes(m.section) ? '弦' : m.section;
    return !!g && e.group.includes(g) && !(m.percOff && e.perc === '無') && x?.s !== '打楽器無し' && (!m.start || m.start <= e.d) && (!m.end || m.end > e.d);
}
// i 番目の曲が降り番か。ほかの曲に乗り番があって、その曲が空の人も降り番とみなす
function off_(m, i) { return m.roles[i] === '降り番' || (!m.roles[i] && m.roles.some(Boolean)) }
// 練習タブの「時間」から開始・終了を読む（例 13:00-17:00）。読み取れない書き方（「昼」・空欄など）は null
function span_(time) {
    const t = String(time || '').match(/(\d{1,2}):(\d\d)\s*[-~〜～–]\s*(\d{1,2}):(\d\d)/), r = t && [t[1].padStart(2, '0') + ':' + t[2], t[3].padStart(2, '0') + ':' + t[4]];
    return r && r.every(x => /^([01]\d|2[0-3]):[0-5]\d$/.test(x)) && r[0] < r[1] ? r : null;
}
