// 手で入力した行のID（A列）を自動で入れる。練習は日付、エントリーは氏名を入れた行に付ける
// 練習のIDは出欠・時間割・カレンダーとの結び付きに、エントリーのIDは件数・重複の確認・引き継ぎで行を読むのに使う
// 「E001」のような続き番号は、行を消した後に同じ番号を使い回し、前の練習の出欠が付くことがあるので、重ならない文字列にする
// head: 見出しの確認、ready: IDを付けてよい行か、link: ほかの行と重なってはいけない、もう1つの結び付きの列（0から）
// copy: 行をコピーしたときに直す列 [列（1から）, 値の一覧]
const NUMBERED_ = {
    // Notion ID が重なると取り込めなくなるので、Notion との結び付きを外す
    練習: { head: ['ID', '日付'], ready: r => date_(r[1].trim()), link: 11, copy: [[12, ['', '']]] },
    // コピーした行は、まだ登録していない新しい人として扱う。元行・候補ID・団員ID・回答日時は写さない
    [ENTRY_]: { head: ['エントリーID', '元行'], ready: r => r[2].trim(), link: 8, copy: [[2, ['']], [7, ['', ENTRY_STATE_.todo, '', '']]] }
};
// first〜last: 調べる行（2行目から）。copied なら、ほかの行と同じIDの行（行のコピー）にも新しいIDを付ける
// 戻り値: IDを付けた行の数
function number_(name, sh, first, last, copied) {
    const { head, ready, link, copy } = NUMBERED_[name], rows = sh.getDataRange().getDisplayValues();
    if (head.some((h, c) => rows[0]?.[c] !== h)) return 0;
    let n = 0;
    for (let i = Math.max(first, 2) - 1; i < Math.min(last, rows.length); i++) {
        const r = rows[i], own = r[0].trim();
        // コピー元は書き換えない。調べる行の中どうしで重なっていれば、上の行をコピー元とみなす
        const twin = c => copied && r[c] && rows.some((x, k) => x[c] === r[c] && (k < i || k >= last));
        if (!ready(r) || own && !twin(0)) continue;
        const put = (c, v) => { sh.getRange(i + 1, c, 1, v.length).setNumberFormat('@').setValues([v]); v.forEach((x, k) => r[c - 1 + k] = x) };
        if (twin(link)) copy.forEach(([c, v]) => put(c, v));
        if (name === ENTRY_ && !r[7].trim()) put(8, [ENTRY_STATE_.todo]);
        put(1, [uuid_()]); n++;
    }
    return n;
}
// 入力したときに付けられなかったID（スクリプトを入れる前の行など）を、画面を開く前や反映の前に埋める。失敗しても先へ進む
function fillIds_() {
    for (const name of Object.keys(NUMBERED_)) try {
        const sh = book_().getSheetByName(name);
        if (sh.getDataRange().getDisplayValues().some((r, i) => i && !r[0].trim() && NUMBERED_[name].ready(r))) locked_(() => number_(name, sh, 2, sh.getLastRow(), false));
    } catch (e) { console.warn(name + 'タブのIDを付けられませんでした', e) }
}
// スプレッドシートを手で直すたびに動く（承認や設定は要らない）。名前は Apps Script の決まりなので、末尾に _ を付けられない
// 団員向けWebアプリから呼ばれても、渡せるのはただの値だけでシートに触れないので、何もしない
function onEdit(e) {
    const range = e?.range;
    if (typeof range?.getSheet !== 'function') return;
    const sh = range.getSheet(), first = range.getRow(), last = range.getLastRow();
    if (!Object.keys(NUMBERED_).includes(sh.getName()) || last < 2) return;
    // A列だけを空にしたときは、すぐに別のIDを付けない（消し間違いを「元に戻す」で直せるように）
    if (range.getLastColumn() === 1 && !range.getDisplayValues().some(r => r[0])) return;
    // 取り込みや保存と重なったら任せる。付けられなかった分は、次に運営パネルを開いたときに埋まる
    const lock = LockService.getScriptLock();
    if (!lock.tryLock(5000)) return;
    try { number_(sh.getName(), sh, first, last, true); SpreadsheetApp.flush() } finally { lock.releaseLock() }
}
