// 出欠の判定。サーバーと2つの画面のどれにも同じものを組み込む
// Code.gs では公開関数にならないよう、名前の末尾に _ を付ける
// 練習タブG列（対象）を、セクション名の一覧に分ける
const targets_ = group => String(group || '').split(/[,、，\n]/).map(x => x.trim()).filter(Boolean);
// 対象にセクションが入っているか。名前が一部だけ同じ別のセクションと混ざらないよう、全体が同じときだけ当てはまる
// 「弦」とだけ書けば、ヴァイオリンと中低弦の両方も指す
function called_(group, section) {
    return !!section && targets_(group).some(x => x === section || x === '弦' && ['ヴァイオリン', '中低弦'].includes(section));
}
// 練習の対象か。セクションはパートタブで決まる
function eligible_(m, e, x) {
    return called_(e.group, m.section) && x?.s !== '打楽器無し' && (!m.start || m.start <= e.d) && (!m.end || m.end > e.d);
}
// i 番目の曲が降り番か。ほかの曲に乗り番があって、その曲が空の人も降り番とみなす
function off_(m, i) { return m.roles[i] === '降り番' || (!m.roles[i] && m.roles.some(Boolean)) }
// 練習タブの「時間」から開始・終了を読む（例 13:00-17:00）。読み取れない書き方（「昼」・空欄など）は null
function span_(time) {
    const t = String(time || '').match(/(\d{1,2}):(\d\d)\s*[-~〜～–]\s*(\d{1,2}):(\d\d)/), r = t && [t[1].padStart(2, '0') + ':' + t[2], t[3].padStart(2, '0') + ':' + t[4]];
    return r && r.every(x => /^([01]\d|2[0-3]):[0-5]\d$/.test(x)) && r[0] < r[1] ? r : null;
}
// 時間割の入力の確認。誤りの説明を返し、なければ空文字。rows: [[内容, 開始, 終了]]、time: 練習の「時間」
// 曲名と一致しない行（休憩など）は、練習時間の外でも、ほかの行と重なっていてもよい
function slotCheck_(rows, songs, time) {
    const range = span_(time), on = [];
    for (const [i, [n, a, b]] of rows.entries()) {
        const at = (i + 1) + '行目';
        if (!n.trim()) return at + 'の内容を入力してください';
        if (![a, b].every(t => /^([01]\d|2[0-3]):[0-5]\d$/.test(t)) || a >= b) return at + '（' + n + '）の時刻を確認してください。終了は開始より後にします';
        if (!songs.includes(n)) continue;
        if (range && (a < range[0] || b > range[1])) return at + '（' + n + '）が練習時間（' + range.join('〜') + '）の外に出ています';
        const hit = on.find(x => a < x[2] && x[1] < b);
        if (hit) return at + '（' + n + '）の時間が、「' + hit[0] + '」（' + hit[1] + '〜' + hit[2] + '）と重なっています';
        on.push([n, a, b]);
    }
    return '';
}
// テーマカラー: [設定画面での名前, 塗りの色, 濃い色]。画面の色は shared/theme.css で決め、ここの色は移転の案内ページだけで使う
const THEMES_ = { red: ['赤', '#BC241D', '#8f1b15'], orange: ['橙', '#a64800', '#7f3500'], green: ['緑', '#307b00', '#225d00'], teal: ['青緑', '#007778', '#005a5a'], blue: ['青', '#0065c6', '#004c98'], purple: ['紫', '#863eb9', '#652e8c'], pink: ['桃', '#b3236d', '#881a52'], rainbow: ['虹', '#4b63ab', '#384b82'] };
const themeKey_ = t => Object.keys(THEMES_).includes(t) ? t : 'red';
