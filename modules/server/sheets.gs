function book_() {
    const id = prop_().getProperty('db');
    if (!id) throw Error('スプレッドシートの初期設定が済んでいません（スクリプト プロパティ db がありません）。PartiCuera メニューの「初期設定」を先に済ませてください。初期化済みのスプレッドシートで db を消した場合は、このスプレッドシートのIDを db に登録し直します');
    return SpreadsheetApp.openById(id);
}
const SLOTS_ = '時間割詳細';
// 使わなくなった列。残っていると後ろの列を1つずつ読み違えるので、読み書きする前に止める
const GONE_ = { 練習: [7, '打楽器'], パート: [2, '打楽器なしの練習で除外'] };
function fit_(name, rows) {
    const g = GONE_[name];
    if (g && String(rows[0]?.[g[0]] ?? '').trim() === g[1]) throw Error('練習タブのH列「打楽器」と、パートタブのC列「打楽器なしの練習で除外」は使わなくなりました。残っているほうを列ごと削除してから、開き直してください');
    return rows;
}
const rows_ = s => fit_(s, book_().getSheetByName(s).getDataRange().getDisplayValues()).slice(1).filter(r => r[0]);
const uuid_ = () => Utilities.getUuid();
const today_ = () => Utilities.formatDate(new Date(), 'Asia/Tokyo', 'yyyy-MM-dd');
const now_ = () => Utilities.formatDate(new Date(), 'Asia/Tokyo', 'yyyy-MM-dd HH:mm:ss');
function date_(s) { const m = s.match(/^(\d{4})[\/-](\d+)[\/-](\d+)/); return m ? m[1] + '-' + m[2].padStart(2, '0') + '-' + m[3].padStart(2, '0') : '' }
// 参加開始日・辞退日を比較できる形にそろえる（手入力の 2027/1/10 なども読む）。日付と読めない値はそのまま返す
const day_ = v => { const t = String(v || '').trim(); return date_(t) || t };
// 練習タブの行。日付と締切日は 2027/1/1 とも書けるので、ここで 2027-01-01 の形にそろえ、比較や並べ替えに使えるようにする
const events_ = () => rows_('練習').map(r => r.map((v, c) => c === 1 || c === 9 ? day_(v) : v));
// b: 書き込む管理表。初期化中は作成中の表を渡す（openById で開き直した表には、同じ実行中に作ったタブが見えないことがある）
// 戻り値: 書き込んだ最初の行番号（書き込まなければ 0）
function append_(s, a, b) {
    if (!a.length) return 0;
    const sh = (b || book_()).getSheetByName(s), n = sh.getLastRow();
    if (n + a.length > sh.getMaxRows()) sh.insertRowsAfter(sh.getMaxRows(), a.length);
    put_(sh, n + 1, a);
    return n + 1;
}
function put_(sh, row, a) { sh.getRange(row, 1, a.length, a[0].length).setNumberFormat('@').setValues(a.map(r => r.map(x => String(x ?? '').replace(/^=/, "'=")))) }
// 練習の段階。旧版の値（保留・募集・確定）も同じ意味として読む
const PHASES_ = ['開催未定', '詳細未定', '詳細確定', '中止'];
const OLD_PHASES_ = { 保留: '開催未定', 募集: '詳細未定', 確定: '詳細確定' };
const phase_ = v => { const t = String(v || '').trim(); return OLD_PHASES_[t] || t };
// エントリータブ（フォーム回答の受け付け）。H列は運営が選ぶ値（〜する）と自動で入る値を名前で分ける
const ENTRY_ = 'エントリー';
const ENTRY_STATE_ = { todo: '未確認', check: '要確認（重複の疑い）', yes: '登録する', no: '登録しない', done: '登録済（自動）' };
// 結果を画面の右下に出す。運営パネルから実行したときは、同じ文をパネルにも出す
let notice_ = '';
function notify_(msg, sec) { notice_ = msg; try { SpreadsheetApp.getActiveSpreadsheet()?.toast(msg, 'PartiCuera', sec) } catch (e) { } }
function locked_(f) { const l = LockService.getScriptLock(); l.waitLock(15000); try { return f() } finally { try { SpreadsheetApp.flush() } finally { l.releaseLock() } } }
