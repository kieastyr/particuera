// かなの並べ替え用の鍵。カタカナとひらがな、空白の有無は区別しない。清音・濁音・小書きは同じ文字として並べ、同順なら元の文字で決める
const kana_ = s => String(s || '').normalize('NFKC').replace(/\s/g, '').replace(/[ァ-ヶ]/g, c => String.fromCharCode(c.charCodeAt(0) - 0x60));
const kanaKey_ = s => kana_(s).normalize('NFD').replace(/[\u3099\u309aー]/g, '').replace(/[ぁぃぅぇぉっゃゅょゎ]/g, c => String.fromCharCode(c.charCodeAt(0) + 1));
// 同じパートの2人の並び。かなが空の人は最後
function byKana_(a, b) {
    const x = [kana_(a[2]) ? 0 : 1, kanaKey_(a[2]), kana_(a[2])], y = [kana_(b[2]) ? 0 : 1, kanaKey_(b[2]), kana_(b[2])];
    const i = x.findIndex((v, j) => v !== y[j]);
    return i < 0 ? 0 : x[i] < y[i] ? -1 : 1;
}
// 団員タブJ列の「順序強制」。数字の人を小さい順にパートの先頭へ並べ、空欄の人はその後ろにかな順で並べる。数字でない値は空欄と同じに扱う
const ORDER_ = '順序強制', ORDER_COL_ = 10;
const order_ = v => { const t = String(v ?? '').normalize('NFKC').trim(); return /^-?\d+(\.\d+)?$/.test(t) ? Number(t) : null };
// 数字だけを受け付ける。列が文字列の書式なので、数値の入力規則ではなく文字の形で確かめる
function orderRule_(sh) {
    sh.getRange(2, ORDER_COL_, sh.getMaxRows() - 1, 1).setDataValidation(SpreadsheetApp.newDataValidation().requireFormulaSatisfied('=REGEXMATCH(TO_TEXT($J2),"^-?[0-9０-９]+([.．][0-9０-９]+)?$")').setAllowInvalid(false)
        .setHelpText('任意。数字を入れた人は「エントリーを団員に反映」で、パートの先頭に小さい順で並ぶ。空欄の人は、その後ろにかな順で並ぶ').build());
}
// 旧版の「予備1」「パトリ」列を「順序強制」列に切り替える。パトリの ○ は 1 にする（同じ数字はかな順なので、並びは変わらない）
// 「予備1」に何か入力されているか、見出しが違えば、変えずに false を返す
function upgradeOrder_(sh) {
    const [head, ...rows] = sh.getDataRange().getDisplayValues(), now = String(head[ORDER_COL_ - 1] || '').trim(), cell = r => String(r[ORDER_COL_ - 1] || '').trim();
    if (now === ORDER_) return true;
    if (now !== 'パトリ' && (now !== '予備1' || rows.some(cell))) return false;
    // 前の一覧にない値は書き込めないので、先に入力規則を新しくする
    orderRule_(sh);
    rows.forEach((r, i) => { if (cell(r) === '○') sh.getRange(i + 2, ORDER_COL_).setNumberFormat('@').setValue('1') });
    sh.getRange(1, ORDER_COL_).setValue(ORDER_);
    return true;
}
const ORDER_NG_ = '団員タブJ列に入力があるか、見出しが違うため、順序強制は使えません。J列を空にして見出しを「予備1」にし、もう一度実行してください';
// 団員タブに交互の背景色を付ける。セルの色ではなくシートの機能を使うので、並べ替えても縞が崩れない
// 既に付いていれば（運営が色を変えたものも）触らない。見た目だけなので、付けられなくても処理は止めない
function stripe_(sh) {
    try {
        if (sh.getBandings().length) return;
        sh.getRange(2, 1, sh.getMaxRows() - 1, 11).applyRowBanding(SpreadsheetApp.BandingTheme.LIGHT_GREY, false, false).setFirstRowColor('#ffffff').setSecondRowColor('#f8eeec');
    } catch (e) { console.warn('交互の背景色を付けられませんでした: ' + e.message) }
}
// 団員タブ全体を、パートタブの順、順序強制の数字の順、かな順に並べ替える。パートが不明の行、IDのない行の順で最後に置く
// 書式やメモも行と一緒に動くように、右端に順位の列を一時的に足してシートの並べ替えを使う。戻り値: 並びが変わったか
function sortMembers_(parts, ordered) {
    const sh = book_().getSheetByName('団員'), rows = sh.getDataRange().getDisplayValues().slice(1);
    const list = rows.map((r, i) => {
        const part = parts.indexOf(partOf_(parts, r[3])), n = ordered ? order_(r[ORDER_COL_ - 1]) : null;
        return { r, i, at: [r[0] ? 0 : 1, part < 0 ? parts.length : part, n === null ? 1 : 0, n ?? 0] };
    }).sort((a, b) => a.at[0] - b.at[0] || (a.at[0] ? 0 : a.at[1] - b.at[1] || a.at[2] - b.at[2] || a.at[3] - b.at[3] || byKana_(a.r, b.r)) || a.i - b.i);
    if (list.every((x, i) => x.i === i)) return false;
    const rank = []; list.forEach((x, i) => rank[x.i] = [String(i).padStart(6, '0')]);
    const col = sh.getMaxColumns() + 1;
    sh.insertColumnAfter(col - 1);
    try {
        sh.getRange(2, col, rank.length, 1).setNumberFormat('@').setValues(rank);
        sh.getRange(2, 1, rank.length, col).sort([{ column: col, ascending: true }]);
    } finally { sh.deleteColumn(col) }
    return true;
}
// 名簿に載っている団員（退団・休団の日を過ぎた人を除く）
const present_ = () => rows_('団員').filter(r => !day_(r[8]) || day_(r[8]) > today_());
