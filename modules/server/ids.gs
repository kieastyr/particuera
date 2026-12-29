// 練習タブのID（A列）を自動で入れる。出欠・時間割・カレンダーはこのIDで練習と結び付く
// 「E001」のような続き番号は、行を消した後に同じ番号を使い回し、前の練習の出欠が付くことがあるので、重ならない文字列にする
// first〜last: 調べる行（2行目から）。日付のある行だけに付ける。copied なら、ほかの行と同じIDの行（行のコピー）にも新しいIDを付ける
// 戻り値: IDを付けた行の数
function practiceIds_(sh, first, last, copied) {
    const rows = sh.getDataRange().getDisplayValues();
    if (rows[0]?.[0] !== 'ID' || rows[0][1] !== '日付') return 0;
    let n = 0;
    for (let i = Math.max(first, 2) - 1; i < Math.min(last, rows.length); i++) {
        const r = rows[i], own = r[0].trim();
        // コピー元は書き換えない。調べる行の中どうしで重なっていれば、上の行をコピー元とみなす
        const twin = c => copied && r[c] && rows.some((x, k) => x[c] === r[c] && (k < i || k >= last));
        if (!date_(r[1]) || own && !twin(0)) continue;
        // Notion ID が重なると取り込めなくなるので、コピーした行からは Notion との結び付きも外す
        if (twin(11)) { sh.getRange(i + 1, 12, 1, 2).setValues([['', '']]); r[11] = '' }
        r[0] = uuid_(); sh.getRange(i + 1, 1).setNumberFormat('@').setValue(r[0]); n++;
    }
    return n;
}
// 画面を開く前に、入力したときに付けられなかったID（スクリプトを入れる前の行など）を埋める。失敗しても画面は開く
function fillIds_() {
    try {
        const sh = book_().getSheetByName('練習');
        if (sh.getDataRange().getDisplayValues().some((r, i) => i && !r[0].trim() && date_(r[1]))) locked_(() => practiceIds_(sh, 2, sh.getLastRow(), false));
    } catch (e) { console.warn('練習のIDを付けられませんでした', e) }
}
// スプレッドシートを手で直すたびに動く（承認や設定は要らない）。名前は Apps Script の決まりなので、末尾に _ を付けられない
// 団員向けWebアプリから呼ばれても、渡せるのはただの値だけでシートに触れないので、何もしない
function onEdit(e) {
    const range = e?.range;
    if (typeof range?.getSheet !== 'function') return;
    const sh = range.getSheet(), first = range.getRow(), last = range.getLastRow();
    if (sh.getName() !== '練習' || last < 2) return;
    // A列だけを空にしたときは、すぐに別のIDを付けない（消し間違いを「元に戻す」で直せるように）
    if (range.getLastColumn() === 1 && !range.getDisplayValues().some(r => r[0])) return;
    // 取り込みや保存と重なったら任せる。付けられなかった分は、次に運営パネルを開いたときに埋まる
    const lock = LockService.getScriptLock();
    if (!lock.tryLock(5000)) return;
    try { practiceIds_(sh, first, last, true); SpreadsheetApp.flush() } finally { lock.releaseLock() }
}
