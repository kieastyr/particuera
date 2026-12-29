// PartiCuera  Copyright 2026 Kai Kudo
// SPDX-License-Identifier: Apache-2.0
// 新しい非公開スプレッドシートにバインドして使用
// modules/ から組み立てたファイル。直すときは modules/ を編集し、node scripts/build.cjs を実行する

// ==== server/config.gs ====
// アプリの版。番号は modules/VERSION で決める。Admin.html の版と違えば、運営パネルで差し替え漏れを知らせる
const VERSION_ = '0.7.1';
function sheetId_(k, raw = prop_().getProperty(k)) {
    raw = (raw || '').trim();
    if (!raw) return '';
    const m = raw.match(/^(?:https:\/\/docs\.google\.com\/spreadsheets\/(?:u\/\d+\/)?d\/)?([a-zA-Z0-9_-]{15,})(?:[/?#].*)?$/);
    if (!m) throw Error(k + ' にスプレッドシートのURLまたはIDを指定してください');
    return m[1];
}
// フォームの列の既定値。画面で列を選ぶと（FORM_NAME・FORM_PART があると）、スクリプト プロパティの値を使う
const CFG = { tab: 'フォームの回答 1', name: '氏名（漢字）', kana: '氏名（ふりがな）', part: '希望パート', stamp: 'タイムスタンプ', action: '', wish: '' };
const prop_ = () => PropertiesService.getScriptProperties();
const FORM_KEYS_ = { tab: 'FORM_TAB', name: 'FORM_NAME', part: 'FORM_PART', kana: 'FORM_KANA', wish: 'FORM_WISH' };
function formCfg_() {
    const own = Object.fromEntries(Object.entries(FORM_KEYS_).map(([k, p]) => [k, prop_().getProperty(p) || '']));
    return own.name || own.part ? { ...CFG, ...own } : { ...CFG };
}
const formHead_ = sheet => { const n = sheet.getLastColumn(); return n ? sheet.getRange(1, 1, 1, n).getDisplayValues()[0].map(x => x.trim()) : [] };
const formTab_ = (file, tab) => tab ? file.getSheetByName(tab) : file.getSheets()[0];
// 曲は1〜3曲。名前のある SONG_n だけを使い、3つとも空なら既定の3曲にする。j は団員タブの曲の列（E〜G）の位置で、使わない曲の列は読まない
const slots_ = (() => {
    const all = ['序曲', '組曲', '交響曲'].map((name, j) => ({ j, name: prop_().getProperty('SONG_' + (j + 1)) || '', preset: name })), used = all.filter(x => x.name.trim());
    return used.length ? used : all.map(x => ({ j: x.j, name: x.preset }));
})();
const songs_ = slots_.map(x => x.name);
// 作曲者は表示専用。曲名を照合キーとする履歴・時間割・団員列には影響しない
// 画面のテーマカラー。未設定や知らない値は赤
const theme_ = () => themeKey_(prop_().getProperty('THEME'));
const composers_ = slots_.map(x => String(prop_().getProperty('COMPOSER_' + (x.j + 1)) || '').trim().slice(0, 60));
// 団員タブの E〜G の3列から、使う曲の列だけを songs_ と同じ順で取り出す
const roles_ = cols => slots_.map(x => cols[x.j]);
// E〜G の3列ぶんの曲名。使わない曲は空文字
const columns_ = () => [0, 1, 2].map(j => slots_.find(x => x.j === j)?.name || '');

// ==== shared/rules.js ====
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
// 時間割の1行の時刻。開始と終了が同じなら「13:00」とだけ書く。dash: 間に入れる記号
const slotTime_ = (a, b, dash) => a === b ? a : a + dash + b;
// 時間割の入力の確認。誤りの説明を返し、なければ空文字。rows: [[内容, 開始, 終了]]、time: 練習の「時間」
// 曲名と一致しない行（休憩など）は、練習時間の外でも、ほかの行と重なっていてもよく、開場のように開始と終了が同じでもよい
function slotCheck_(rows, songs, time) {
    const range = span_(time), on = [];
    for (const [i, [n, a, b]] of rows.entries()) {
        const at = (i + 1) + '行目';
        if (!n.trim()) return at + 'の内容を入力してください';
        if (![a, b].every(t => /^([01]\d|2[0-3]):[0-5]\d$/.test(t)) || a > b || a === b && songs.includes(n)) return at + '（' + n + '）の時刻を確認してください。終了は開始より後にします' + (songs.includes(n) ? '' : '（同じ時刻でも構いません）');
        if (!songs.includes(n)) continue;
        if (range && (a < range[0] || b > range[1])) return at + '（' + n + '）が練習時間（' + range.join('〜') + '）の外に出ています';
        const hit = on.find(x => a < x[2] && x[1] < b);
        if (hit) return at + '（' + n + '）の時間が、「' + hit[0] + '」（' + hit[1] + '〜' + hit[2] + '）と重なっています';
        on.push([n, a, b]);
    }
    return '';
}
// 曲名は、団員タブの見出し・時間割・出欠の記録を結び付ける名前なので、重ならないようにする
// 同じ曲名があるときだけ「交響曲第5番（チャイコフスキー）」のように作曲者を添える。戻り値: { keys, wrong: 誤りの説明 }
function songKeys_(songs, composers) {
    const names = songs.map(s => s.trim()), by = composers.map(c => c.trim()), twin = names.find((s, i) => s && names.indexOf(s) !== i);
    const keys = names.map((s, i) => s && names.filter(x => x === s).length > 1 && by[i] ? s + '（' + by[i] + '）' : s), used = keys.filter(Boolean);
    return { keys, wrong: twin && names.some((s, i) => s === twin && !by[i]) || new Set(used).size !== used.length ? '曲名「' + (twin || used.find((s, i) => used.indexOf(s) !== i)) + '」が重なっています。それぞれに違う作曲者を入れるか、別の名前にしてください' : '' };
}
// 作曲者を添えた曲名から、添える前の曲名に戻す
function songBase_(s, composer) { const tail = '（' + composer + '）'; return composer && s.length > tail.length && s.endsWith(tail) ? s.slice(0, -tail.length) : s }
// 画面に出す「作曲者：曲名」。曲名に添えた作曲者は二重に出さない
function work_(s, composer) { return composer ? composer + '：' + songBase_(s, composer) : s }
// 作曲者を添えて区別している曲か
function twinSong_(s, songs) { const base = x => x.replace(/（[^（]*）$/, ''); return base(s) !== s && songs.some(x => x !== s && base(x) !== x && base(x) === base(s)) }
// テーマカラー: [設定画面での名前, 塗りの色, 濃い色]。画面の色は shared/theme.css で決め、ここの色は移転の案内ページだけで使う
const THEMES_ = { red: ['赤', '#BC241D', '#8f1b15'], orange: ['橙', '#a64800', '#7f3500'], green: ['緑', '#307b00', '#225d00'], teal: ['青緑', '#007778', '#005a5a'], blue: ['青', '#0065c6', '#004c98'], purple: ['紫', '#863eb9', '#652e8c'], pink: ['桃', '#b3236d', '#881a52'], mono: ['モノクロ', '#3d3d3d', '#222222'] };
const themeKey_ = t => Object.keys(THEMES_).includes(t) ? t : 'red';

// ==== server/sheets.gs ====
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

// ==== server/ids.gs ====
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

// ==== server/parts.gs ====
// パートマスタ。初期化時の値で、運営がパートタブで名前・並び・セクションを変えられる
// 列: パート名、セクション、乗り番の入力
// セクションは団体ごとに自由に決める。画面の選択肢と練習の対象は、ここに書いた名前と並び順で作る
// 乗り番の入力方式（パートタブC列）。1st・2nd のパートは、曲ごとの乗り番で出欠の表示を分ける。空欄ならセクションから決める
// STYLES_ は [プルダウンの候補, 処理での呼び名]。候補名を変える前の値（呼び名と同じ）も読む
const STYLE_HEAD_ = '乗り番の入力', STYLES_ = [['管打（自由入力）', '自由入力'], ['Vn（1st or 2nd）', '1st・2nd'], ['中低弦（○）', '○']];
const styleOf_ = (style, section) => STYLES_.find(x => x.includes(String(style || '').trim()))?.[1] || (section === 'ヴァイオリン' ? '1st・2nd' : section === '中低弦' ? '○' : '自由入力');
const styleLabel_ = (style, section) => STYLES_.find(x => x[1] === styleOf_(style, section))[0];
const PART_DEFAULTS_ = [['フルート', '木管', '管打（自由入力）'], ['オーボエ', '木管', '管打（自由入力）'], ['クラリネット', '木管', '管打（自由入力）'], ['ファゴット', '木管', '管打（自由入力）'], ['ホルン', '金管', '管打（自由入力）'], ['トランペット', '金管', '管打（自由入力）'], ['トロンボーン', '金管', '管打（自由入力）'], ['チューバ', '金管', '管打（自由入力）'], ['打楽器', '打楽器', '管打（自由入力）'], ['鍵盤', '打楽器', '管打（自由入力）'], ['ヴァイオリン', 'ヴァイオリン', 'Vn（1st or 2nd）'], ['ヴィオラ', '中低弦', '中低弦（○）'], ['チェロ', '中低弦', '中低弦（○）'], ['コントラバス', '中低弦', '中低弦（○）']];
// パート名の照合用。全角半角・空白・大文字小文字と、先頭の番号（「1. 」「01_」など）を無視する
// 番号の後に記号か空白があるときだけ番号とみなす（「1st Violin」の 1 は残す）
const partKey_ = s => String(s || '').normalize('NFKC').replace(/^\s*\d+\s*(?:[._。、:)\-]\s*|\s+)/, '').replace(/\s/g, '').toLowerCase();
const partRows_ = rows => rows.map(([name, section, style]) => ({ name: String(name).trim(), section: String(section).trim(), style: styleOf_(style, String(section).trim()) }));
function parts_() {
    const sh = book_().getSheetByName('パート');
    if (!sh) throw Error('パートタブがありません。このスプレッドシートは旧版で作られています。新しいスプレッドシートで初期化し直してください');
    const list = partRows_(fit_('パート', sh.getDataRange().getDisplayValues()).slice(1).filter(r => String(r[0]).trim()));
    if (!list.length) throw Error('パートタブにパートを入力してください');
    const bad = list.find(p => targets_(p.section)[0] !== p.section);
    if (bad) throw Error('パートタブ「' + bad.name + '」のセクションを' + (bad.section ? '確認してください。「,」「、」と改行は、対象の区切りに使うので入れられません' : '入力してください'));
    const keys = list.map(p => partKey_(p.name)), dup = keys.findIndex((k, i) => keys.indexOf(k) !== i);
    if (dup >= 0) throw Error('パートタブに同じパートが2つあります（「' + list[keys.indexOf(keys[dup])].name + '」と「' + list[dup].name + '」）。番号や空白の違いは同じパートとみなします');
    return list;
}
// 重複のないセクション名（パートタブの順）。people を渡せば、その中にいるセクションだけにする
const sections_ = (list, people) => [...new Set(list.map(p => p.section))].filter(s => !people || people.some(m => m.section === s));
const partOf_ = (list, s) => list.find(p => partKey_(p.name) === partKey_(s));
// 団員に所属セクションと、1st・2nd で分けるか（split）を付ける（判定はすべてパートタブによる）
function withPart_(list, m) { const p = partOf_(list, m.p); return { ...m, section: p?.section || '', split: p?.style === '1st・2nd' } }

// ==== server/members.gs ====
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

// ==== server/upgrade.gs ====
// 差し替えたコードに合わせて、見出し・プルダウン・以前の版の値を直す。変えるものがなければ何もしないので、何度実行してもよい
function upgrade_() {
    locked_(() => {
        const b = book_(), members = b.getSheetByName('団員'), events = b.getSheetByName('練習'), done = [];
        if (!members || !events) throw Error('団員タブか練習タブがありません。タブの名前を元に戻してください');
        for (const n of Object.keys(GONE_)) fit_(n, b.getSheetByName(n)?.getDataRange().getDisplayValues() || []);
        const before = members.getRange(1, ORDER_COL_, 1, 1).getDisplayValues()[0][0].trim(), ok = upgradeOrder_(members);
        if (ok && before !== ORDER_) done.push('団員タブの「' + ORDER_ + '」列');
        if (upgradeSections_(b.getSheetByName('パート'))) done.push('パートタブの「セクション」列（自由に入力できます）');
        if (upgradeParts_()) done.push('パートタブの「' + STYLE_HEAD_ + '」列');
        if (upgradePhases_(events)) done.push('練習タブの「段階」列');
        stripe_(members);
        keepSettings_(b);
        notify_((done.length ? '新しい版に合わせました: ' + done.join('、') : ok ? 'タブは最新の状態です' : '') + (ok ? '' : (done.length ? '。' : '') + ORDER_NG_), 10);
    });
}

// 旧版のパートタブに「乗り番の入力」列を足し、セクションに応じた値を入れる。候補名を変える前の値は今の候補名に直す
// C列を別の用途に使っていれば触らない（値はセクションから決まる）
function upgradeParts_() {
    const sh = book_().getSheetByName('パート'), rows = fit_('パート', sh?.getDataRange().getDisplayValues() || []), now = rows.map(r => String(r[2] || '').trim());
    if (!rows.length) return false;
    const list = sh.getRange(2, 3).getDataValidation()?.getCriteriaValues()?.[0], names = STYLES_.map(x => x[0]).join();
    const empty = now.every(x => !x), old = now[0] === STYLE_HEAD_ && (now.slice(1).some(x => STYLES_.some(y => y[1] === x)) || !!list && Array.from(list).join() !== names);
    if (!empty && !old) return false;
    if (sh.getMaxColumns() < 3) sh.insertColumnAfter(2);
    // 一覧にない値は書き込めないので、先にプルダウンを新しくする
    dropdown_(sh, DROPDOWNS_.find(x => x[0] === 'パート' && x[1] === 3));
    rows.forEach((r, i) => {
        if (i && (empty ? String(r[0]).trim() : STYLES_.some(y => y[1] === now[i]))) sh.getRange(i + 1, 3).setNumberFormat('@').setValue(styleLabel_(now[i], String(r[1]).trim()));
    });
    sh.getRange(1, 3).setValue(STYLE_HEAD_).setBackground('#BC241D').setFontColor('white');
    return true;
}
// 以前の版でセクションに付けたプルダウンを外す
function upgradeSections_(sh) {
    if (!sh?.getRange(2, 2).getDataValidation()) return false;
    sh.getRange(2, 2, sh.getMaxRows() - 1, 1).clearDataValidations();
    return true;
}
// 旧版のプルダウン（保留・募集・確定）が付いた練習タブを、新しい段階の一覧に切り替える
// 一覧外の値は書き込めないため、段階を書き込む前に呼ぶ。先に入力規則を替えてから、旧い値を新しい値に書き換える
function upgradePhases_(sh) {
    const list = sh.getRange(2, 11).getDataValidation()?.getCriteriaValues()?.[0];
    if (!list || Array.from(list).join() === PHASES_.join()) return false;
    const [, , , help] = DROPDOWNS_[0];
    sh.getRange(2, 11, sh.getMaxRows() - 1, 1).setDataValidation(SpreadsheetApp.newDataValidation().requireValueInList(PHASES_, true).setAllowInvalid(false).setHelpText(help).build());
    const n = sh.getLastRow();
    if (n > 1) {
        const cells = sh.getRange(2, 11, n - 1, 1), old = cells.getDisplayValues();
        if (old.some(([v]) => phase_(v) !== v)) cells.setValues(old.map(([v]) => [phase_(v)]));
    }
    return true;
}

// ==== server/menu.gs ====
// メニューは入口だけを出す。初期化が済むまでは「初期設定」、済んだ後は「運営パネル」と、練習のたびに使う「曲順検討」
// ほかの操作は、件数や説明を見てから押せるように運営パネルにまとめる
function onOpen() {
    const menu = SpreadsheetApp.getUi().createMenu('PartiCuera');
    // 設定を読めないときは、入口をなくさないよう、すべて出す
    let ready = true, known = false;
    try { ready = !!prop_().getProperty('db'); known = true } catch (e) { }
    if (!ready || !known) menu.addItem('初期設定', 'settings_');
    if (ready) menu.addItem('運営パネル', 'panel_').addItem('曲順検討', 'planner_');
    menu.addToUi();
}
// 初期化の後に、再読み込みを待たずにメニューを作り直す。できなくても、次に開いたときに変わる
function refreshMenu_() { try { onOpen() } catch (e) { console.warn('メニューを作り直せませんでした', e) } }

// ==== server/panel.gs ====
// 初期設定と設定変更のサイドバー（Admin.html の mode: setup）
// google.script.run から呼ぶ関数は末尾 _ を付けられず、団員向けWebアプリからも呼べてしまう。そこで入口を admin だけにし、
// 管理表のメニューから開いたときに発行した鍵（6時間有効）がない呼び出しは、何もせずに断る
const ADMIN_KEY_ = 'admin/';
const ADMIN_ACTIONS_ = { columns: d => formColumns_(d), notionColumns: d => notionColumns_(d), source: d => sourceInfo_(d), save: d => saveSettings_(d), initialize: d => initialize_(d),
    panel: () => { fillIds_(); return { state: panelState_(), notes: [] } }, settings: () => ({ state: { ...settingsState_(), mode: 'setup' }, notes: [] }), planner: () => { fillIds_(); return { state: plannerData_(), notes: [] } },
    roles: () => ({ state: rolesState_(), notes: [] }), saveRoles: d => { const n = saveRoles_(d); return { state: rolesState_(), notes: [n + ' 人の乗り番を保存しました'] } },
    saveSlots: d => { const n = saveSlots_(d); return { state: plannerData_(), notes: [n] } },
    sync: () => operate_(() => notify_('フォームの新しい回答を ' + sync_() + ' 件、エントリーに追加しました', 10)), approve: () => operate_(() => { fillIds_(); if (approve_().canceled) notice_ = 'キャンセルしました。何も反映していません' }),
    notion: () => operate_(syncNotion_), calendar: () => operate_(() => { fillIds_(); calendarSync_() }), calendarNew: () => operate_(calendarNew_), calendarShow: () => operate_(calendarShow_), autoOn: () => operate_(formTrigger_), autoOff: () => operate_(formTriggerOff_),
    upgrade: () => operate_(upgrade_), move: d => operate_(() => move_(d))
};
function adminToken_() { const t = uuid_() + uuid_(); CacheService.getScriptCache().put(ADMIN_KEY_ + t, '1', 21600); return t }
function admin(token, action, data) {
    if (typeof token !== 'string' || !/^[\w-]{20,100}$/.test(token) || CacheService.getScriptCache().get(ADMIN_KEY_ + token) !== '1') throw Error('画面を開いてから時間がたったため、操作できません。スプレッドシートの「PartiCuera」メニューから開き直してください');
    if (typeof action !== 'string' || !Object.prototype.hasOwnProperty.call(ADMIN_ACTIONS_, action)) throw Error('操作を確認してください');
    return ADMIN_ACTIONS_[action](data);
}
function sidebar_(state, title) {
    const data = JSON.stringify({ ...state, theme: theme_(), token: adminToken_() }).replace(/</g, '\\u003c');
    SpreadsheetApp.getUi().showSidebar(HtmlService.createHtmlOutputFromFile('Admin').append('<script>boot(' + data + ')</script>').setTitle(title));
}
function settings_() { sidebar_({ ...settingsState_(), mode: 'setup' }, 'PartiCuera の設定') }
// 運営パネル。メニューの操作をボタンで行い、曲順検討・乗り番の入力・設定も同じサイドバーで開く
function panel_() {
    // スクリプト プロパティを直接変えた場合にも追いつくように、開くたびに控えを確かめる。控えの失敗では止めない
    try { locked_(() => keepSettings_(book_())) } catch (e) { console.warn('設定の控えを更新できませんでした', e) }
    fillIds_();
    sidebar_(panelState_(), 'PartiCuera 運営パネル');
}
function operate_(f) { notice_ = ''; f(); return { state: panelState_(), notes: notice_ ? [notice_] : [] } }
// これからの公開中の練習のうち、対象が空か、パートタブにないセクション名が入っているもの。そのままだと回答できない人が出る
function strayTargets_() {
    let known; try { known = ['弦', ...sections_(parts_())] } catch (e) { return [] }
    return events_().filter(r => ['詳細未定', '詳細確定'].includes(phase_(r[10])) && date_(r[1]) >= today_()).map(r => ({ title: r[2] || r[1], empty: !targets_(r[6]).length, names: targets_(r[6]).filter(x => !known.includes(x)) })).filter(x => x.empty || x.names.length);
}
function panelState_() {
    const get = k => (prop_().getProperty(k) || '').trim(), count = v => entries.filter(r => String(r[7]).trim() === v).length;
    const entries = rows_(ENTRY_), members = present_();
    return {
        mode: 'panel', label: get('TITLE'), members: members.length, unset: members.filter(r => !roles_(r.slice(4, 7)).some(v => String(v).trim())).length,
        entries: { todo: count(ENTRY_STATE_.todo), check: count(ENTRY_STATE_.check), yes: count(ENTRY_STATE_.yes) },
        stray: strayTargets_(), fresh: rows_('練習').filter(r => r[12] === '新規・対象確認' && phase_(r[10]) === '開催未定').length, form: !!get('FORM_SHEET'), auto: formTriggers_().length > 0, notion: get('NOTION_ENABLED') === 'YES', calendar: !!get('CALENDAR_ID'), calendarLink: !!get('CALENDAR_LINK'),
        calendarSettings: get('CALENDAR_ID') && 'https://calendar.google.com/calendar/r/settings/calendar/' + calendarCid_(get('CALENDAR_ID')),
        version: VERSION_, moved: moved_()
    };
}

// ==== server/roles.gs ====
// 乗り番の入力。値はパートタブの入力方式に合わせて確かめる
function rolesState_() {
    locked_(upgradeParts_);
    const parts = parts_(), wishes = new Map(rows_(ENTRY_).filter(r => r[8] && r[10]).map(r => [r[8], r[10]]));
    const people = present_().map(r => ({ id: r[0], n: r[1], p: partOf_(parts, r[3])?.name || r[3], roles: roles_(r.slice(4, 7)), wish: wishes.get(r[0]) || '' }));
    return { mode: 'roles', songs: songs_, parts: parts.map(p => ({ name: p.name, style: p.style })), people };
}
// 降り番の書き方をそろえる
const offWord_ = v => /^(?:降番|降り|おり番|おりばん|休み|[×✕✖xX])$/.test(v) ? '降り番' : v;
// d.changes: [{ id, was: 画面を開いたときの乗り番, roles: 新しい乗り番 }]（曲の順）。全員分を確かめ、誤りや食い違いがあれば何も書かない
function saveRoles_(d) {
    return locked_(() => {
        const list = d?.changes, parts = parts_(), sh = book_().getSheetByName('団員'), rows = sh.getDataRange().getDisplayValues(), seen = new Set();
        if (!Array.isArray(list) || !list.length || list.length > rows.length) throw Error('変更を確認してください');
        const out = list.map(x => {
            const i = rows.findIndex((r, k) => k && r[0] && r[0] === x?.id), row = rows[i], ok = a => Array.isArray(a) && a.length === songs_.length && a.every(v => typeof v === 'string');
            if (i < 1 || seen.has(x.id)) throw Error('団員が見つかりません。画面を開き直してください。何も保存していません');
            seen.add(x.id);
            if (!ok(x.was) || !ok(x.roles)) throw Error('変更を確認してください');
            const now = roles_(row.slice(4, 7)), style = partOf_(parts, row[3])?.style || '自由入力', allow = style === '1st・2nd' ? ['', '1st', '2nd', '降り番'] : style === '○' ? ['', '○', '降り番'] : null;
            if (now.join('\n') !== x.was.join('\n')) throw Error(row[1] + ' さんの乗り番が、画面を開いた後に変わっています。画面を開き直してください。何も保存していません');
            const cells = row.slice(4, 7);
            x.roles.forEach((v, j) => {
                if (v === now[j]) return;
                const t = offWord_(v.normalize('NFKC').trim() === '' ? '' : v.trim());
                if (allow ? !allow.includes(t) : t.length > 20 || /[\u0000-\u001f\u007f]/.test(t)) throw Error(row[1] + ' さんの「' + songs_[j] + '」の乗り番を確認してください' + (allow ? '（' + allow.filter(Boolean).join('・') + '）' : '（20文字以内）') + '。何も保存していません');
                cells[slots_[j].j] = t;
            });
            return { row: i + 1, cells };
        });
        for (const x of out) sh.getRange(x.row, 5, 1, 3).setNumberFormat('@').setValues([x.cells.map(v => v.replace(/^=/, "'="))]);
        SpreadsheetApp.flush();
        return out.length;
    });
}

// ==== server/planner.gs ====
// 運営用サイドバー。管理表のメニューからのみ開け、団員向けWebアプリからは呼び出せない（関数名末尾 _）
// データは開いた時点の写しを埋め込む。時間割の保存は、鍵を確かめる admin から saveSlots_ を呼ぶ
// 詳細確定の練習で、曲に使う時間を曲と練習形態ごとに足す。過去の練習も入れ、曲以外の行と読めない時刻は数えない
// 戻り値: { events: 曲の入った練習の数, rows: [[曲名, 練習形態（なければ空）, 分]] }
function songTime_(list, slots) {
    const forms = new Map(list.filter(r => phase_(r[10]) === '詳細確定').map(r => [r[0], String(r[5]).trim()])), sum = new Map(), used = new Set();
    for (const [id, s, a, b] of slots) {
        if (!forms.has(id) || !songs_.includes(s) || ![a, b].every(t => /^([01]?\d|2[0-3]):[0-5]\d$/.test(t))) continue;
        const [from, to] = [a, b].map(t => { const [h, m] = t.split(':'); return h * 60 + +m }), key = JSON.stringify([s, forms.get(id)]);
        if (from < to) { sum.set(key, (sum.get(key) || 0) + to - from); used.add(id) }
    }
    return { events: used.size, rows: [...sum].map(([k, n]) => [...JSON.parse(k), n]) };
}
function plannerData_() {
    // 集計に使う列だけを渡す（氏名・かな・メモは含めない）
    const parts = parts_(), people = rows_('団員').map(([id, n, k, p, a, b, c, start, end]) => withPart_(parts, { id, p, roles: roles_([a, b, c]), start: day_(start), end: day_(end) }));
    const slots = rows_(SLOTS_), list = events_(), events = list.map(([id, d, title, time, place, teacher, group, detail, url, limit, phase]) => ({ id, d, title, time, group, phase: phase_(phase), slots: slots.filter(r => r[0] === id).map(r => r.slice(1, 4)) })).filter(e => e.phase === '詳細未定').sort((a, b) => a.d.localeCompare(b.d));
    return { today: today_(), people, sections: sections_(parts, people), events, answers: latest_((m, e) => events.some(t => t.id === e)), time: songTime_(list, slots), songs: songs_, composers: composers_, label: prop_().getProperty('TITLE') || '' };
}
function planner_() {
    fillIds_();
    sidebar_(plannerData_(), '曲順検討');
}

// ==== server/slots.gs ====
// 曲順検討で決めた時間割を時間割詳細タブに書く。final なら段階も「詳細確定」にする
// d: { id: 練習ID, was: 画面を開いたときの時間割, rows: 新しい時間割 [[内容, 開始, 終了]], final }
// 全部を確かめてから書く。曲名と一致しない行は自由記入で、団員には見せるが出欠の計算では数えない
function saveSlots_(d) {
    return locked_(() => {
        const text = a => Array.isArray(a) && a.length <= 40 && a.every(r => Array.isArray(r) && r.length === 3 && r.every(v => typeof v === 'string'));
        if (!text(d?.rows) || !text(d.was) || typeof d.final !== 'boolean') throw Error('時間割を確認してください（40行まで）');
        const none = '。何も保存していません', events = book_().getSheetByName('練習'), list = fit_('練習', events.getDataRange().getDisplayValues()), at = list.findIndex((r, i) => i && r[0] && r[0] === d.id);
        if (at < 1 || phase_(list[at][10]) !== '詳細未定') throw Error('この練習は「詳細未定」ではなくなっています。画面を開き直してください' + none);
        const sh = book_().getSheetByName(SLOTS_), own = sh.getDataRange().getDisplayValues().flatMap((r, i) => i && r[0] === d.id ? [{ row: i + 1, v: r.slice(1, 4) }] : []);
        if (JSON.stringify(own.map(x => x.v)) !== JSON.stringify(d.was)) throw Error('画面を開いた後に、時間割詳細タブのこの練習の行が変わっています。画面を開き直してください' + none);
        // 全角・空白だけが違う曲名は、設定した曲名にそろえる
        const rows = d.rows.map(([n, a, b]) => { const t = n.trim(); return [songs_.find(s => s === n) || songs_.find(s => norm_(s) === norm_(t)) || t, a, b] });
        const long = rows.find(([n]) => !songs_.includes(n) && (n.length > 40 || /[\u0000-\u001f\u007f]/.test(n)));
        const wrong = long ? '自由記入は40文字以内にしてください' : slotCheck_(rows, songs_, list[at][3]) || (d.final && !rows.length ? '時間割が空です。1行以上入れてから確定してください' : '');
        if (wrong) throw Error(wrong + none);
        const out = rows.sort((x, y) => x[1].localeCompare(y[1])).map(r => [d.id, ...r]);
        // 今ある行を上から使い、足りない分は末尾に足す。余った行は最後に、下から消す
        own.slice(0, out.length).forEach((x, i) => put_(sh, x.row, [out[i]]));
        append_(SLOTS_, out.slice(own.length));
        own.slice(out.length).reverse().forEach(x => sh.deleteRow(x.row));
        // 段階は最後に変える。途中で止まっても、書きかけの時間割は団員に見えない
        if (d.final) { upgradePhases_(events); events.getRange(at + 1, 11).setValue('詳細確定') }
        SpreadsheetApp.flush();
        if (!d.final) return '下書きを保存しました。団員にはまだ見えません';
        return '「' + list[at][2] + '」を詳細確定にしました。団員の画面に時間割が出ます' + ((prop_().getProperty('CALENDAR_ID') || '').trim() ? '。Google カレンダーには、「Google カレンダーに上書きする」を実行すると反映されます' : '');
    });
}

// ==== server/settings.gs ====
// 画面に渡す今の設定。共通パスワードは値を渡さず、設定済みかどうかだけを渡す
function settingsState_() {
    const get = k => prop_().getProperty(k) || '', db = SpreadsheetApp.getActiveSpreadsheet(), ready = get('db') === db.getId();
    let block = '';
    if (!ready) try { blank_(db, '', '') } catch (e) { block = e.message }
    // 初期化後は実際に使っている曲名（未登録なら既定の3曲）を見せる。初期化前は、同じ曲名に添えた作曲者を外し、入力したときの形に戻す
    return {
        ready, block, hasPassword: !!get('GROUP_PASSWORD'), title: get('TITLE'), theme: theme_(), songs: ready ? columns_() : [1, 2, 3].map(n => get('SOURCE_SHEET') ? get('SONG_' + n) : songBase_(get('SONG_' + n), get('COMPOSER_' + n))),
        composers: [1, 2, 3].map(n => get('COMPOSER_' + n)), form: get('FORM_SHEET'), tab: get('FORM_SHEET') && formCfg_().tab, cols: formCols_(get('FORM_SHEET')), source: get('SOURCE_SHEET'), auto: ready && formTriggers_().length > 0, notion: notionState_()
    };
}
// 画面に出すフォームの列。フォームを使っていなければ空
function formCols_(form) { const c = formCfg_(), pick = k => form ? c[k] : ''; return { name: pick('name'), part: pick('part'), kana: pick('kana'), wish: pick('wish') } }
// 設定の控え。スクリプト プロパティは別の管理表から読めないので、引き継ぎに使う分を隠しタブに写しておく
// 共通パスワードと Notion の接続情報は、管理表を見られる人に渡らないよう控えに入れない
const KEEP_ = '設定の控え', KEEP_KEYS_ = ['TITLE', 'THEME', 'COMPOSER_1', 'COMPOSER_2', 'COMPOSER_3', 'FORM_SHEET', ...Object.values(FORM_KEYS_), 'CALENDAR_ID', 'CALENDAR_LINK'];
// 控えとして使ってよいタブか（自分で作ったものか、空のもの）
const ownKeep_ = sh => ['', '項目'].includes(String(sh.getDataRange().getDisplayValues()[0]?.[0] || ''));
// b: 管理表。タブがなければ作る。同じ名前で別の用途のタブがあれば触らない
function keepSettings_(b) {
    const get = k => String(prop_().getProperty(k) || ''), form = get('FORM_SHEET').trim(), cfg = formCfg_();
    // フォームの列は、既定の名前を使っている場合も実際に使う値で残す
    const own = Object.fromEntries(Object.entries(FORM_KEYS_).map(([k, p]) => [p, form ? cfg[k] : '']));
    const want = [['項目', '値（引き継ぎ用の控え。ここを書き換えても設定は変わりません）'], ...KEEP_KEYS_.map(k => [k, k in own ? own[k] : get(k)])];
    let sh = b.getSheetByName(KEEP_);
    if (sh) {
        const now = sh.getDataRange().getDisplayValues();
        if (!ownKeep_(sh) || JSON.stringify(now.map(r => [r[0], r[1] ?? ''])) === JSON.stringify(want)) return;
    } else { sh = b.insertSheet(KEEP_, b.getSheets().length); sh.hideSheet() }
    put_(sh, 1, want);
}
// 前の管理表の控えを読む。控えのない版（0.4.0 まで）なら null
function readKeep_(file) {
    const rows = file.getSheetByName(KEEP_)?.getDataRange().getDisplayValues();
    return rows?.[0]?.[0] === '項目' ? Object.fromEntries(KEEP_KEYS_.map(k => [k, String(rows.find(r => r[0] === k)?.[1] ?? '')])) : null;
}
// 入力されたURLからスプレッドシートを開く。管理表そのものや、開けないものは理由を添えて止める
function openInput_(k, name, raw) {
    let id, file;
    try { id = sheetId_(k, raw) } catch (e) { throw Error(name + 'は、スプレッドシートのURLを入力してください。フォームの編集画面や回答画面のURLではありません') }
    if (id === SpreadsheetApp.getActiveSpreadsheet().getId()) throw Error(name + 'に、このスプレッドシートが指定されています。別のスプレッドシートのURLを入力してください');
    try { file = SpreadsheetApp.openById(id) } catch (e) { throw Error(name + 'を開けませんでした。URLと、このアカウントで開けるかを確認してください') }
    return file;
}
// フォームの回答先のタブと見出しを読み、画面で選べるようにする。保存はしない。回答の中身は返さない
function formColumns_(d) {
    if (typeof d?.form !== 'string' || !d.form.trim() || typeof d.tab !== 'string') throw Error('フォームの回答先のURLを入力してください');
    const file = openInput_('FORM_SHEET', 'フォームの回答先', d.form), tabs = file.getSheets().map(s => s.getName());
    const tab = [d.tab, CFG.tab].find(t => t && tabs.includes(t)) || tabs[0], columns = [...new Set(formHead_(file.getSheetByName(tab)).filter(Boolean))];
    return { tabs, tab, columns };
}
// 設定をスクリプト プロパティに保存する。全項目を先に確かめ、誤りがあれば何も保存しない。曲名は初期化の前だけ変えられる
// 戻り値: { state: 保存後の設定, notes: 知らせること }
function saveSettings_(d) {
    return locked_(() => {
        const now = settingsState_(), out = {}, notes = [];
        if (now.block) throw Error(now.block);
        const text = (v, name, max) => {
            if (typeof v !== 'string') throw Error(name + 'を確認してください');
            const t = v.trim();
            if (t.length > max) throw Error(name + 'は ' + max + ' 文字以内にしてください');
            if (/[\u0000-\u001f\u007f]/.test(t)) throw Error(name + 'に改行などの使えない文字があります');
            return t;
        };
        const three = (a, name, max) => { if (!Array.isArray(a) || a.length !== 3) throw Error(name + 'を確認してください'); return a.map((v, i) => text(v, name + (i + 1), max)) };
        if (!d || typeof d !== 'object') throw Error('入力を確認してください');
        // 空欄なら今のパスワードを残す
        const pass = text(d.password, '共通パスワード', 100);
        if (pass !== d.password) throw Error('共通パスワードの前後の空白を消してください');
        if (!pass && !now.hasPassword) throw Error('共通パスワードを入力してください');
        if (pass && pass.length < 8) throw Error('共通パスワードは 8 文字以上にしてください');
        if (pass) out.GROUP_PASSWORD = pass;
        out.TITLE = text(d.title, '団体名・公演名', 100);
        // 初期設定の画面では選ばない
        if (now.ready && d.theme !== undefined) { if (themeKey_(d.theme) !== d.theme) throw Error('テーマカラーを確認してください'); out.THEME = d.theme }
        const composers = three(d.composers, '作曲者', 60);
        if (!now.ready) {
            const { keys: songs, wrong } = songKeys_(three(d.songs, '曲名', 100), composers), used = songs.filter(Boolean);
            if (!used.length) throw Error('曲名を1曲以上入力してください');
            if (wrong) throw Error(wrong);
            if (used.some(s => s in Object.prototype)) throw Error('曲名は、それぞれ別の名前にしてください');
            songs.forEach((s, i) => { if (!s && composers[i]) throw Error('曲' + (i + 1) + ' の曲名を入力するか、作曲者を消してください'); out['SONG_' + (i + 1)] = s });
            out.SOURCE_SHEET = text(d.source, '前のスプレッドシート', 500);
        }
        composers.forEach((c, i) => out['COMPOSER_' + (i + 1)] = c);
        out.FORM_SHEET = text(d.form, 'フォームの回答先', 500);
        // フォームの列。見出しには改行も使えるので、長さだけを確かめる
        const cols = { tab: d.tab, ...d.cols }, use = !!out.FORM_SHEET;
        for (const [k, p] of Object.entries(FORM_KEYS_)) {
            if (typeof cols[k] !== 'string' || cols[k].length > 500) throw Error('フォームの列を確認してください');
            out[p] = use ? cols[k] : '';
        }
        // フォームに関わる値を変えたときだけ調べる。回答先が開けなくなっていても、ほかの設定は変えられるようにする
        if (use && (!now.ready || out.FORM_SHEET !== now.form.trim() || cols.tab !== now.tab || Object.keys(now.cols).some(k => cols[k] !== now.cols[k]))) {
            if (!cols.name || !cols.part) throw Error('フォームの列を読み込み、氏名とパートの列を選んでください');
            const picked = [cols.name, cols.part, cols.kana, cols.wish].filter(Boolean);
            if (new Set(picked).size !== picked.length) throw Error('フォームの列は、項目ごとに別の列を選んでください');
            const sheet = formTab_(openInput_('FORM_SHEET', 'フォームの回答先', out.FORM_SHEET), cols.tab), head = sheet ? formHead_(sheet) : [], lack = picked.filter(x => !head.includes(x));
            if (!sheet) throw Error('フォームの回答先に「' + cols.tab + '」タブがありません。列を読み込み直してください');
            if (lack.length) throw Error('フォームの回答先に' + lack.map(x => '「' + x + '」').join('') + 'の列がありません。列を読み込み直してください');
        }
        if (out.SOURCE_SHEET) {
            // 曲名は出欠の記録や時間割を結び付ける鍵なので、空白も含めて元の表と同じ文字で保存する
            const file = openInput_('SOURCE_SHEET', '前のスプレッドシート', out.SOURCE_SHEET), songs = readSource_(file).songs, kept = readKeep_(file);
            if (songs.some((x, i) => x.trim() !== out['SONG_' + (i + 1)])) throw Error('曲名が前のスプレッドシートと違います。前の画面に戻り、前のスプレッドシートを読み込み直してください');
            songs.forEach((x, i) => out['SONG_' + (i + 1)] = x);
            // カレンダーの設定とテーマカラーは初期設定の画面にないので、控えから直接写す。先に登録されていれば変えない
            for (const k of ['THEME', 'CALENDAR_ID', 'CALENDAR_LINK']) if (kept?.[k] && !prop_().getProperty(k)) out[k] = kept[k];
        }
        // Notion は初期化の後に設定する
        if (now.ready && d.notion !== undefined) Object.assign(out, notionSettings_(d.notion));
        const auto = now.ready && out.FORM_SHEET !== now.form.trim() ? formTriggers_() : [];
        if (auto.length && use) notes.push('フォーム送信時の自動取り込みは、前の回答先のままです。運営パネルの「外部連携」→「フォームの設定を変える」で「自動取り込みを解除する」を押してから、「フォーム送信時に自動で取り込む」を押し直してください');
        const keep = Object.fromEntries(Object.entries(out).filter(([, v]) => v));
        prop_().setProperties(keep, false);
        for (const k of Object.keys(out)) if (!out[k]) prop_().deleteProperty(k);
        // フォームを使わなくなったら、送信のたびに失敗しないよう自動取り込みも止める
        if (auto.length && !use) { auto.forEach(t => ScriptApp.deleteTrigger(t)); notes.push('フォーム送信時の自動取り込みも解除しました') }
        if (now.ready) keepSettings_(book_());
        return { state: settingsState_(), notes };
    })
}

// ==== server/move.gs ====
// 団員画面の移転。MOVED_TO が PAUSE なら回答を止めて準備中と案内し、URLなら新しい団員画面へ案内する
const APP_URL_ = /^https:\/\/script\.google\.com\/(?:macros|a\/macros\/[\w.-]+|a\/[\w.-]+\/macros)\/s\/[\w-]{20,}\/exec$/;
const moved_ = () => (prop_().getProperty('MOVED_TO') || '').trim();
function move_(d) {
    // 複数のアカウントでログインしていると、URLに /u/4 などが入る。ほかの人は開けないので外す
    const to = typeof d?.to === 'string' ? d.to.trim().replace(/\/macros\/u\/\d+\/s\//, '/macros/s/') : null;
    if (to === null) throw Error('操作を確認してください');
    if (to && to !== 'PAUSE') {
        if (!APP_URL_.test(to)) throw Error('新しい団員画面のURLを確認してください。「デプロイ」で表示されるウェブアプリのURL（https://script.google.com/ で始まり /exec で終わるもの）を入力します');
        let own = ''; try { own = ScriptApp.getService().getUrl() || '' } catch (e) { }
        if (own.match(/\/s\/([\w-]+)/)?.[1] === to.match(/\/s\/([\w-]+)/)[1]) throw Error('このスプレッドシートの団員画面のURLです。新しいスプレッドシートの団員画面のURLを入力してください');
    }
    locked_(() => to ? prop_().setProperties({ MOVED_TO: to }, false) : prop_().deleteProperty('MOVED_TO'));
    notify_(!to ? '団員画面を再開しました' : to === 'PAUSE' ? '団員画面を止めました。団員には移転の準備中と表示します' : '前のURLを開いた団員に、新しい団員画面を案内します', 10);
}
// 移転中に doGet が返すページ。URLは保存時と同じ形だけを使う
function movedPage_(to) {
    const url = APP_URL_.test(to) ? to : '';
    const [, main, deep] = THEMES_[theme_()];
    return HtmlService.createHtmlOutput('<div style="max-width:480px;margin:48px auto;padding:0 20px;font:16px/1.8 system-ui,sans-serif;color:#2b1f1e"><h1 style="font-size:20px;color:' + deep + '">' + (url ? '出欠表は新しい場所に移りました' : '出欠表の移転を準備しています') + '</h1>'
        + (url ? '<p><a target="_top" style="display:inline-block;padding:12px 20px;border-radius:10px;background:' + main + ';color:white;text-decoration:none;font-weight:600" href="' + url + '">新しい出欠表を開く</a></p><p>ブックマークやホーム画面に追加している場合は、新しい画面で登録し直してください。</p><p style="font-size:14px;color:#6e5754">「ファイルを開くことができません」と出るときは、上のボタンを長押しして、シークレットウィンドウ（プライベートブラウズ）で開いてください。URLを貼り付けて開く場合は、途中に <b>/u/4</b> のような部分（数字は人によって違います）があれば消します。</p>'
            : '<p>今は回答を受け付けていません。新しい出欠表の案内をお待ちください。</p>') + '</div>');
}

// ==== server/setup.gs ====
// 保存した設定で管理表を作る。曲名は起動時に読むので、保存とは別の呼び出しで行う
function initialize_(d) {
    if (typeof d?.empty !== 'boolean') throw Error('始め方を選んでください');
    if (!prop_().getProperty('GROUP_PASSWORD')) throw Error('先に設定を保存してください');
    setup_(d.empty);
    // カレンダーは管理表ができてから作る。失敗しても管理表はそのまま使えるので、知らせるだけにする
    const notes = [];
    if (d.calendar === true && !prop_().getProperty('CALENDAR_ID')) try { calendarNew_(); notes.push(notice_ + '。練習予定を入れた後、運営パネルで書き出しと団員への案内をします') } catch (e) { notes.push('Google カレンダーは作れませんでした（' + e.message + '）。タブはできています。カレンダーは、後から運営パネルで作れます') }
    refreshMenu_();
    return { state: settingsState_(), notes };
}
// 初期化で作るタブ（左からの順）
const TABS_ = [ENTRY_, '団員', 'パート', '練習', '履歴', SLOTS_];
// 初期化してよい表か。当てはまった理由ごとに、直し方を添えて止める
function blank_(db, SRC, FORM) {
    const known = prop_().getProperty('db'), again = '新しい空のスプレッドシートを作り、Apps Script を入れて手順1からやり直してください';
    if (known === db.getId()) throw Error('このスプレッドシートは初期化済みです（スクリプト プロパティ db にこの表のIDがあります）。初期化をやり直す必要はありません。作り直したい場合は、' + again);
    if (known) throw Error('このスクリプトは別のスプレッドシートで初期化済みです（スクリプト プロパティ db に別の表のIDがあります）。' + again + '。db を消すと、元のスプレッドシートの団員画面が動かなくなります');
    if (db.getId() === SRC) throw Error('この表は SOURCE_SHEET（前のスプレッドシート）に指定されています。引き継ぎ先には、それとは別の、新しい空のスプレッドシートを使ってください');
    if (db.getId() === FORM) throw Error('この表は FORM_SHEET（フォームの回答先）に指定されています。PartiCuera にはフォームの回答先とは別の、新しい空のスプレッドシートを使ってください');
    // ほかのタブがあっても、作るタブと名前が重ならなければよい。既存のタブには書き込まない
    const same = db.getSheets().map(s => s.getName()).filter(n => TABS_.includes(n));
    // 前に使った表の控えが隠れて残っていても、初期化のときに書き直すので止めない
    const old = db.getSheetByName(KEEP_); if (old && !ownKeep_(old)) same.push(KEEP_);
    if (same.length) throw Error('これから作るタブと同じ名前のタブがあります（' + same.map(n => '「' + n + '」').join('') + '）。そのタブの名前を変えるか、' + again);
}
// 各タブの見出し。初期化と引き継ぎの両方で使う。songs: E〜G列ぶんの曲名（使わない曲は空文字）
const unused_ = j => '曲' + (j + 1) + '（未使用）';
const heads_ = songs => ({
    [ENTRY_]: ['エントリーID', '元行', '氏名', 'かな', 'パート', '申請内容', '候補ID', '処理', '団員ID', '回答日時', '乗り番・持ち替え希望'],
    団員: ['ID', '氏名', 'かな', 'パート', ...songs.map((s, j) => s || unused_(j)), '参加開始日', '辞退日(当日から除外)', ORDER_, '予備2'],
    パート: ['パート名', 'セクション', STYLE_HEAD_],
    練習: ['ID', '日付', '名称', '時間', '会場', '練習形態', '対象', '詳細', 'アクセス', '締切日', '段階', 'Notion ID', '同期状態'],
    履歴: ['団員ID', '練習ID', '回答', '到着', '退出', '運営保管欄', '曲別JSON', '更新日時', '版', '期限後'],
    [SLOTS_]: ['練習ID', '曲名', '開始', '終了']
});
// 前の管理表を読む。元の表には書き込まない。見出しが今の版と同じ表だけを受け付ける
// 1.0.0 以降に列を変えるときは、ここで前の版の見出しを見分けて今の列に並べ替える
// 戻り値: { songs: E〜G列ぶんの曲名, tables: { タブ名: 行 }, skipped: IDなどがなく移さない行の数 }
function readSource_(file) {
    const q = a => a.map(x => '「' + x + '」').join(''), lack = TABS_.filter(n => !file.getSheetByName(n));
    if (lack.length) throw Error('前のスプレッドシートに' + q(lack) + 'タブがありません（今あるタブ: ' + q(file.getSheets().map(s => s.getName())) + '）。PartiCuera で作ったスプレッドシートのURLを指定してください');
    const values = Object.fromEntries(TABS_.map(n => [n, file.getSheetByName(n).getDataRange().getDisplayValues()]));
    const songs = [4, 5, 6].map((c, j) => { const t = String(values.団員[0]?.[c] || ''); return t === unused_(j) ? '' : t }), used = songs.filter(x => x.trim());
    if (!used.length || new Set(used).size !== used.length) throw Error('前のスプレッドシートの団員タブのE〜G列の見出しから、曲名を読み取れません');
    const tables = {}; let skipped = 0;
    for (const [n, head] of Object.entries(heads_(songs))) {
        const bad = head.findIndex((h, c) => String(values[n][0]?.[c] || '') !== h);
        if (bad >= 0) throw Error('前のスプレッドシートの「' + n + '」タブの ' + String.fromCharCode(65 + bad) + ' 列の見出しが「' + head[bad] + '」ではありません（今の見出し:「' + (values[n][0]?.[bad] || '空') + '」）。版の違うスプレッドシートか、見出しを変えたスプレッドシートは引き継げません');
        const rows = values[n].slice(1).filter(x => x.slice(0, head.length).some(v => String(v).trim()));
        tables[n] = rows.filter(x => x[0]).map(x => head.map((_, c) => x[c] ?? ''));
        skipped += rows.length - tables[n].length;
    }
    return { songs, tables, skipped };
}
// 引き継ぐ内容を画面で確かめるための件数。氏名や回答は返さない
function sourceInfo_(d) {
    if (typeof d?.source !== 'string' || !d.source.trim()) throw Error('前のスプレッドシートのURLを入力してください');
    const file = openInput_('SOURCE_SHEET', '前のスプレッドシート', d.source), { songs, tables, skipped } = readSource_(file), k = readKeep_(file);
    const settings = k && { title: k.TITLE, composers: [k.COMPOSER_1, k.COMPOSER_2, k.COMPOSER_3], form: k.FORM_SHEET, tab: k.FORM_TAB, cols: Object.fromEntries(['name', 'part', 'kana', 'wish'].map(c => [c, k[FORM_KEYS_[c]]])), calendar: !!k.CALENDAR_ID };
    return { songs, skipped, settings, counts: { members: tables.団員.length, events: tables.練習.length, answers: tables.履歴.length, entries: tables[ENTRY_].length } };
}
// 管理表を作る。empty が false なら、前の管理表（SOURCE_SHEET）の内容を写す
function setup_(empty) {
    locked_(() => {
        const db = SpreadsheetApp.getActiveSpreadsheet(), SRC = sheetId_('SOURCE_SHEET'), FORM = sheetId_('FORM_SHEET');
        if (!empty && !SRC) throw Error('SOURCE_SHEET を設定してください');
        if (new Set(songs_).size !== songs_.length || songs_.some(s => s in Object.prototype)) throw Error('曲名（スクリプト プロパティ SONG_1〜3）は、それぞれ別の名前にしてください');
        blank_(db, SRC, FORM);
        // 引き継ぐときは、IDを含めてそのまま写す。団員・練習・回答の結び付きが保たれる
        const from = empty ? null : readSource_(SpreadsheetApp.openById(SRC)), show = a => a.map(x => x || '（空）').join('、');
        if (from && from.songs.join('\n') !== columns_().join('\n')) throw Error('曲名（スクリプト プロパティ SONG_1〜3）が前のスプレッドシートと違います。前のスプレッドシート: ' + show(from.songs) + '／設定: ' + show(columns_()));
        // 途中で失敗したら、db と作ったタブを消して実行前に戻す（同じ表でやり直せるようにする）
        const made = [], had = !!db.getSheetByName(KEEP_);
        prop_().setProperty('db', db.getId());
        try {
            for (const [name, head] of Object.entries(heads_(columns_()))) {
                const data = from ? from.tables[name] : name === 'パート' ? PART_DEFAULTS_ : [];
                const sh = db.insertSheet(name, made.length); made.push(sh); sh.setFrozenRows(1); sh.getRange(1, 1, 1, head.length).setValues([head]).setBackground('#BC241D').setFontColor('white');
                sh.getRange(2, 1, sh.getMaxRows() - 1, head.length).setNumberFormat('@'); append_(name, data, db);
            }
            dropdowns_(db);
            stripe_(db.getSheetByName('団員'));
            entryFormat_(db);
            keepSettings_(db);
        } catch (e) {
            try { const kept = had ? null : db.getSheetByName(KEEP_); if (kept) made.push(kept); made.reverse().forEach(sh => db.deleteSheet(sh)); prop_().deleteProperty('db') } catch (x) { throw Error('初期化に失敗し、元に戻せませんでした（' + e.message + '）。この表は使わず、新しい空のスプレッドシートでやり直してください') }
            throw Error('初期化に失敗したため、作ったタブを消して元に戻しました。原因を直してから、もう一度実行してください（' + e.message + '）');
        }
    })
}
// 段階・処理の列を、決まった値だけを選べるプルダウンにする（初期化時に実行）
const DROPDOWNS_ = [
    ['練習', 11, PHASES_, '開催未定・中止: 団員に表示しない／詳細未定: 表示して出欠を集める／詳細確定: 時間割と曲ごとの出欠も表示'],
    [ENTRY_, 8, Object.values(ENTRY_STATE_), '登録・復帰する人と、氏名・かな・パートを直した人は「登録する」、登録しない人と退団・休団する人は「登録しない」にして、運営パネルの「エントリーを団員に反映」を実行。「登録済（自動）」はスクリプトが入れる値で、選ばない'],
    ['パート', 3, STYLES_.map(x => x[0]), '運営パネルでの乗り番の入力方法。「Vn（1st or 2nd）」のパートは、全体の出欠も曲ごとの1st・2ndで分かれる']
];
// 処理が済んだ行（登録済（自動）・登録しない）を灰色にし、未処理の行を目立たせる
function entryFormat_(b) {
    const sh = b.getSheetByName(ENTRY_), range = sh.getRange(2, 1, sh.getMaxRows() - 1, 11);
    sh.setConditionalFormatRules(sh.getConditionalFormatRules().concat(SpreadsheetApp.newConditionalFormatRule()
        .whenFormulaSatisfied('=OR($H2="' + ENTRY_STATE_.done + '",$H2="' + ENTRY_STATE_.no + '")').setBackground('#f3eeed').setFontColor('#9a8a88').setRanges([range]).build()));
}
function dropdown_(sh, [, col, list, help]) {
    sh.getRange(2, col, sh.getMaxRows() - 1, 1).setDataValidation(SpreadsheetApp.newDataValidation().requireValueInList(list, true).setAllowInvalid(false).setHelpText(help).build());
}
function dropdowns_(b) {
    for (const x of DROPDOWNS_) {
        const sh = b.getSheetByName(x[0]);
        if (!sh) throw Error(x[0] + ' タブがありません');
        dropdown_(sh, x);
    }
    orderRule_(b.getSheetByName('団員'));
}

// ==== server/entries.gs ====
const norm_ = s => String(s || '').normalize('NFKC').replace(/\s/g, '').toLowerCase();
// 戻り値: エントリーに追加した件数
function sync_() {
    return locked_(() => {
        const FORM = sheetId_('FORM_SHEET'); if (!FORM || FORM === prop_().getProperty('db')) throw Error('FORM_SHEET を確認してください');
        const cfg = formCfg_(), sheet = formTab_(SpreadsheetApp.openById(FORM), cfg.tab), again = '。運営パネルの「外部連携」→「フォームの設定を変える」で、フォームの列を選び直してください';
        if (!sheet) throw Error('フォームの回答先に「' + cfg.tab + '」タブがありません' + again);
        const h = formHead_(sheet), keys = ['name', 'kana', 'part', 'stamp', 'action', 'wish'];
        // 必須は氏名とパート。ほかは指定したときだけ探す。回答日時はフォームが自動で付ける列なので、なければ空にする
        cfg.stamp = [cfg.stamp, 'タイムスタンプ', 'Timestamp'].find(x => x && h.includes(x)) || '';
        const lack = keys.filter(k => cfg[k] ? !h.includes(cfg[k]) : k === 'name' || k === 'part').map(k => '「' + (cfg[k] || { name: '氏名', part: 'パート' }[k]) + '」');
        if (lack.length) throw Error('フォームの回答先に' + lack.join('') + 'の列がありません' + again);
        const ix = keys.map(k => cfg[k] ? h.indexOf(cfg[k]) : -1);
        if (sheet.getLastRow() < 2) return 0;
        const cols = ix.map(x => x < 0 ? [] : sheet.getRange(2, x + 1, sheet.getLastRow() - 1, 1).getDisplayValues());
        // 読む列を後から変えるとエントリーIDも変わるので、元行と回答日時が同じ回答も取り込み済みとみなす
        const q = rows_(ENTRY_), seen = new Set(q.map(r => r[0])), taken = new Set(q.filter(r => r[9]).map(r => r[1] + '/' + r[9])), people = rows_('団員'), out = [];
        cols[0].forEach((_, i) => {
            const [n, k, p, t, a, w] = cols.map(col => col[i]?.[0] || ''); if (!n) return;
            const id = Utilities.base64EncodeWebSafe(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, JSON.stringify([t, n, k, p, a, w]), Utilities.Charset.UTF_8));
            if (seen.has(id) || t && taken.has(i + 2 + '/' + t)) return; seen.add(id);
            const hits = people.filter(m => norm_(m[1]) === norm_(n) || k && norm_(m[2]) === norm_(k)).map(m => m[0]);
            const repeat = q.concat(out).some(m => norm_(m[2]) === norm_(n) || k && norm_(m[3]) === norm_(k));
            out.push([id, i + 2, n, k, p, a, hits.join(','), hits.length || repeat ? ENTRY_STATE_.check : ENTRY_STATE_.todo, uuid_(), t, w]);
        }); append_(ENTRY_, out);
        return out.length;
    })
}
// フォーム送信時の自動取り込み。FORM_SHEET への送信をきっかけに、「フォームの新しい回答を取り込む」（sync_）と同じ処理を行う
// トリガーから呼ぶ関数は末尾 _ を付けられないため公開の入口を置く。団員向けWebアプリから呼ばれても、
// 登録済みトリガーのIDを伴わない呼び出しは何もしない（できるのはエントリーへの取り込みだけで、登録の判断は運営が行う）
const FORM_HANDLER_ = 'onFormResponse';
const formTriggers_ = () => ScriptApp.getProjectTriggers().filter(t => t.getHandlerFunction() === FORM_HANDLER_);
function onFormResponse(e) {
    const uid = e && e.triggerUid;
    if (typeof uid !== 'string' || !uid || !formTriggers_().some(t => t.getUniqueId() === uid)) return;
    sync_();
}
function formTrigger_() {
    const FORM = sheetId_('FORM_SHEET');
    if (!FORM || FORM === prop_().getProperty('db')) throw Error('FORM_SHEET を確認してください');
    SpreadsheetApp.openById(FORM); // 回答先を開けるか（権限・ID）を先に確かめる
    formTriggers_().forEach(t => ScriptApp.deleteTrigger(t));
    ScriptApp.newTrigger(FORM_HANDLER_).forSpreadsheet(FORM).onFormSubmit().create();
    const added = sync_(); // 設定前に届いていた回答も取り込む
    const msg = 'フォーム送信時の自動取り込みを設定しました。回答が届くたびにエントリータブへ追加します（団員への登録は手動）。今回 ' + added + ' 件を追加しました';
    notify_(msg, 10)
    return added;
}
function formTriggerOff_() {
    const list = formTriggers_();
    list.forEach(t => ScriptApp.deleteTrigger(t));
    const msg = list.length ? 'フォーム送信時の自動取り込みを解除しました' : '自動取り込みは設定されていません';
    notify_(msg, 10)
    return list.length;
}
// エントリーと団員を読み、反映する内容を決める。書き込みはしない。誤りがあれば止める
// 団員とはエントリーI列（団員ID）だけで結び付ける。twins: 新しく登録する人のうち、同じ氏名かかなの人がいる行
function approvePlan_() {
    const people = rows_('団員'), parts = parts_(), q = book_().getSheetByName(ENTRY_), todo = [], fresh = [], stray = [], back = [], twins = [], changed = [], no = new Set(), yes = new Set(), done = new Set();
    const at = i => 'エントリー ' + (i + 1) + ' 行目';
    q.getDataRange().getDisplayValues().forEach((r, i) => {
        const state = String(r[7]).trim(), given = String(r[8]).trim();
        if (!i) return;
        if (state === ENTRY_STATE_.no) { no.add(given); return }
        if (state === ENTRY_STATE_.done && !people.some(m => m[0] === given)) { stray.push(i + 1); return }
        if (state === ENTRY_STATE_.done) done.add(given);
        if (state !== ENTRY_STATE_.yes) return;
        // 先頭の番号や空白の違いは無視してパートタブと照合し、パートタブの名前で登録する
        const part = partOf_(parts, r[4])?.name;
        if (!part) throw Error(at(i) + 'のパート「' + r[4] + '」がパートタブにありません。パートタブに追加するか、エントリーのパートを直してください。どの行も登録していません');
        if (!String(r[2]).trim()) throw Error(at(i) + 'の氏名が空です。どの行も登録していません');
        // 団員ID（I列）が空の行（手入力・貼り付けなど）は、ここでIDを作る
        const id = given || uuid_(), member = people.find(m => m[0] === id);
        if (yes.has(id)) throw Error(at(i) + 'の団員ID（I列）が、ほかの「' + ENTRY_STATE_.yes + '」の行と同じです。同じ人なら片方を「' + ENTRY_STATE_.no + '」に、別人ならこの行のI列を空にしてください。どの行も登録していません');
        yes.add(id); todo.push({ i, id, set: id !== r[8] });
        const hit = x => norm_(x[1]) === norm_(r[2]) || r[3] && norm_(x[2]) === norm_(r[3]);
        if (member) {
            if (String(member[8]).trim()) back.push(member);
            // 氏名・かな・パートはエントリーに合わせる。かなが空なら団員のかなを残し、パートは番号や空白だけの違いなら変えない
            const to = [id, r[2], String(r[3]).trim() ? r[3] : member[2], partKey_(member[3]) === partKey_(part) ? member[3] : part];
            const diff = [1, 2, 3].filter(c => String(to[c]).trim() !== String(member[c]).trim());
            if (diff.length) changed.push({ row: i + 1, from: member, to, diff, same: diff.some(c => c < 3) ? people.filter(x => x[0] !== id && hit(x)) : [], key: JSON.stringify([i, member.slice(0, 4), to]) });
            return;
        }
        const m = [id, r[2], r[3], part, '', '', '', today_(), '', '', ''];
        const same = [...people.filter(hit).map(m => ({ m })), ...fresh.filter(hit).map(m => ({ m, fresh: true }))];
        // key: 確認画面に出した内容。確認後に相手や行が変わっていないかを見る
        if (same.length) twins.push({ row: i + 1, m, same, key: JSON.stringify([i, m.slice(1, 4), same.map(x => [x.fresh ? '' : x.m[0], ...x.m.slice(1, 4), x.m[8]])]) });
        fresh.push(m);
    });
    // 同じIDの行に「登録する」「登録済（自動）」もあれば（行のコピーなど）、そちらを優先する。辞退日が入っている人はそのままにする
    [...yes, ...done].forEach(id => no.delete(id));
    return { parts, q, todo, fresh, stray, back, twins, changed, left: people.filter(m => no.has(m[0]) && !String(m[8]).trim()) };
}
// エントリーの「登録する」「登録しない」を団員に反映する。全行を先に確かめ、誤りがあれば何も書き込まずに止める
// 登録する: 団員にいなければ追加する。いれば氏名・かな・パートをエントリーに合わせ、辞退日が入っている人は空に戻す（復帰）
// 登録しない: 団員にいれば辞退日に実行した日を入れる（退団・休団）。行は消さない。既に入っている辞退日は変えない
// 「登録済（自動）」なのに団員にいない行（手で選んだ誤操作など）は、登録せずに知らせる
// 同じ氏名・かなの人がいる行は、同じ人の再回答か別人かを機械では決められないので、運営に確かめてから別人として登録する。登録後はIDだけで見分ける
// 戻り値: { added: 追加した人数, known: 既に団員にいて登録済にした人数（復帰・内容の更新を除く）, changed: 内容を更新した人の氏名, back: 復帰した人の氏名, left: 退団・休団にした人の氏名, rows: 追加した行番号, stray: 誤りの疑いがある行番号 }
function approve_() {
    // 確認は、画面を開いている間に団員の保存を待たせないよう、ロックの外で行う。ロックの中で読み直し、確認した分だけを反映する
    const ask = approvePlan_(), named = new Set([...ask.twins, ...ask.changed].map(t => t.key)), agreed = new Set(ask.left.map(m => m[0]));
    const who = m => m[1] + '（' + m[3] + '）', stop = '\n\nキャンセルすると、ほかの人も含めて何も反映しません。';
    const canceled = { added: 0, known: 0, changed: [], back: [], left: [], rows: [], stray: [], canceled: true };
    const ok = (title, text) => { const ui = SpreadsheetApp.getUi(); return ui.alert(title, text + stop, ui.ButtonSet.OK_CANCEL) === ui.Button.OK };
    if (ask.twins.length && !ok('同じ氏名・かなの人の確認', '同じ氏名かかなの人がいます。次の ' + ask.twins.length + ' 人を、別人として新しく登録しますか？\n\n'
        + ask.twins.map(t => 'エントリー ' + t.row + ' 行目 ' + who(t.m) + '\n' + t.same.map(x => '　← ' + (x.fresh ? '今回いっしょに登録する人' : String(x.m[8]).trim() ? '退団・休団の日が入っている団員' : '既にいる団員') + ': ' + who(x.m)).join('\n')).join('\n')
        + '\n\n別人なら「OK」を押します。団員画面で見分けられるよう、エントリーの氏名（C列）を「山田 花子（Vn）」のように直しておきます。\n同じ人の再回答なら「キャンセル」を押し、その行を「' + ENTRY_STATE_.no + '」にします。退団・休団からの復帰なら、さらに元のエントリーを「' + ENTRY_STATE_.yes + '」にします（元のエントリーがなければ、団員タブの辞退日を空にします）。')) return canceled;
    if (ask.changed.length && !ok('団員の内容を変える確認', '次の ' + ask.changed.length + ' 人の内容を、エントリーに合わせて変えます。\n\n'
        + ask.changed.map(t => 'エントリー ' + t.row + ' 行目 ' + who(t.from) + '\n' + t.diff.map(c => '　' + ['', '氏名', 'かな', 'パート'][c] + ': ' + (t.from[c] || '（空）') + ' → ' + t.to[c]).join('\n') + t.same.map(x => '\n　※ 同じ氏名かかなの団員がいます: ' + who(x)).join('')).join('\n')
        + '\n\n出欠の記録と乗り番はそのまま残ります。パートを変えた人は、団員タブの乗り番も確認してください。\n団員タブの内容が正しいときは「キャンセル」を押し、エントリーを同じ内容に直します。')) return canceled;
    if (ask.left.length && !ok('退団・休団にする団員の確認', 'エントリーが「' + ENTRY_STATE_.no + '」になっている次の ' + ask.left.length + ' 人を、今日（' + today_() + '）から退団・休団にします。\n\n' + ask.left.map(who).join('\n') + '\n\n違う人がいるときは「キャンセル」を押し、その人のエントリーを「' + ENTRY_STATE_.yes + '」に直してください。')) return canceled;
    return locked_(() => {
        const { parts, q, todo, fresh, stray, back, twins, changed, left: leaving } = approvePlan_();
        if ([...twins, ...changed].some(t => !named.has(t.key))) throw Error('確認している間に、エントリーか団員が変わりました。もう一度実行してください。どの行も登録していません');
        // IDを先に書く。団員への追加が途中で止まっても、やり直したときに同じ人とわかる
        for (const t of todo) if (t.set) q.getRange(t.i + 1, 9).setNumberFormat('@').setValue(t.id);
        // 既にいる団員の内容と辞退日は、行の位置が変わる並べ替えの前に書く。確認画面に出した人だけを退団・休団にする
        const left = leaving.filter(m => agreed.has(m[0]));
        if (left.length || back.length || changed.length) {
            const sh = book_().getSheetByName('団員'), ids = sh.getDataRange().getDisplayValues().map(r => r[0]);
            const end = (m, v) => sh.getRange(ids.indexOf(m[0]) + 1, 9).setNumberFormat('@').setValue(v);
            left.forEach(m => end(m, today_())); back.forEach(m => end(m, ''));
            changed.forEach(t => put_(sh, ids.indexOf(t.to[0]) + 1, [t.to]));
        }
        upgradeParts_();
        append_('団員', fresh);
        for (const t of todo) q.getRange(t.i + 1, 8).setValue(ENTRY_STATE_.done);
        // 登録する人がいなくても、名簿全体を毎回並べ替える（かなや順序強制を直した後にも使える）
        const members = book_().getSheetByName('団員'), ordered = upgradeOrder_(members), sorted = sortMembers_(parts, ordered);
        stripe_(members);
        const added = new Set(fresh.map(m => m[0])), rows = members.getDataRange().getDisplayValues().flatMap((r, i) => i && added.has(r[0]) ? [i + 1] : []);
        // 続いた行は「3〜5」のようにまとめる
        const runs = rows.reduce((a, x) => { const z = a.at(-1); if (z && z[1] === x - 1) z[1] = x; else a.push([x, x]); return a }, []).map(([a, b]) => a === b ? a : a + '〜' + b);
        const where = runs.slice(0, 5).join('、') + (runs.length > 5 ? ' ほか' : '') + ' 行目';
        const known = todo.length - fresh.length - new Set([...back.map(m => m[0]), ...changed.map(t => t.to[0])]).size, names = a => a.slice(0, 5).map(m => m[1]).join('、') + (a.length > 5 ? ' ほか' : '');
        const msg = [!todo.length && !left.length ? 'エントリータブH列が「' + ENTRY_STATE_.yes + '」の行はありませんでした' : '団員タブに ' + fresh.length + ' 人を追加しました' + (fresh.length ? '（' + where + '）' : '') + (known ? '。既に団員にいる ' + known + ' 人は「' + ENTRY_STATE_.done + '」にしました' : '')];
        if (changed.length) msg.push('内容を更新: ' + names(changed.map(t => t.to)) + '（' + changed.length + ' 人）');
        if (back.length) msg.push('復帰: ' + names(back) + '（' + back.length + ' 人）');
        if (left.length) msg.push('退団・休団: ' + names(left) + '（' + left.length + ' 人、' + today_() + ' から）');
        if (sorted) msg.push('名簿を並べ替えました');
        if (!ordered) msg.push(ORDER_NG_);
        const odd = ordered ? members.getDataRange().getDisplayValues().slice(1).filter(r => String(r[ORDER_COL_ - 1] || '').trim() && order_(r[ORDER_COL_ - 1]) === null) : [];
        if (odd.length) msg.push('順序強制が数字でないため、空欄と同じに並べました: ' + names(odd));
        if (stray.length) msg.push('エントリー ' + stray.slice(0, 5).join('・') + (stray.length > 5 ? ' ほか' : '') + ' 行目は「' + ENTRY_STATE_.done + '」ですが団員タブにいません。登録するなら H列を「' + ENTRY_STATE_.yes + '」にして、もう一度実行してください');
        notify_(msg.join('。'), 20)
        return { added: fresh.length, known, changed: changed.map(t => t.to[1]), back: back.map(m => m[1]), left: left.map(m => m[1]), rows, stray };
    })
}

// ==== server/attendance.gs ====
function check_(pass) {
    const expected = prop_().getProperty('GROUP_PASSWORD');
    if (!expected || typeof pass !== 'string' || pass !== expected) throw Error('共通パスワードを確認してください');
    if (moved_()) throw Error('この出欠表は移転のため、今は使えません。ページを開き直すと案内が表示されます');
}
function roster(pass) {
    check_(pass);
    const parts = parts_();
    return rows_('団員').filter(r => !day_(r[8]) || day_(r[8]) > today_()).map(([id, n, k, p]) => ({ id, n, p, section: partOf_(parts, p)?.section || '' }));
}
function doGet() { const to = moved_(); return (to ? movedPage_(to) : HtmlService.createHtmlOutputFromFile('Index').append('<script>paint("' + theme_() + '")</script>')).setTitle('PartiCuera｜練習出欠').addMetaTag('viewport', 'width=device-width, initial-scale=1').setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL) }
function state_(key) {
    check_(key?.pass);
    const today = today_(), parts = parts_(), people = rows_('団員').map(([id, n, k, p, a, b, c, start, end]) => withPart_(parts, { id, n, p, roles: roles_([a, b, c]), start: day_(start), end: day_(end) }));
    const me = people.filter(m => m.id === key.id && (!m.end || m.end > today));
    if (me.length !== 1) throw Error('氏名を選択し直してください');
    const my = me[0].id;
    const lost = people.find(m => (!m.end || m.end > today) && !m.section);
    if (lost) throw Error('団員タブのパート「' + lost.p + '」（団員ID ' + lost.id + '）がパートタブにありません。パートタブに追加するか、団員のパートを直してください');
    const slots = rows_(SLOTS_);
    // 曲名と一致しない行は「休憩」などの自由記入として見せるだけにし、出欠の計算では数えない
    const badTime = slots.find(([id, s, a, b]) => songs_.includes(s) && (![a, b].every(t => /^([01]\d|2[0-3]):[0-5]\d$/.test(t)) || a >= b));
    if (badTime) throw Error('時間割の時刻（練習ID ' + badTime[0] + '、' + badTime[1] + '、' + badTime[2] + '〜' + badTime[3] + '）を確認してください。HH:mm 形式で、開始は終了より前にします');
    const events = events_().map(([id, d, title, time, place, teacher, group, detail, url, limit, raw]) => ({ phase: phase_(raw), id, d, title, time, place, teacher, group, detail: phase_(raw) === "詳細確定" ? detail : "", url, limit, slots: phase_(raw) === "詳細確定" ? slots.filter(r => r[0] === id).map(r => r.slice(1)) : [] })).filter(e => ['詳細未定', '詳細確定'].includes(e.phase)).sort((a, b) => a.d.localeCompare(b.d));
    // 表示する練習と名簿にいる団員の回答だけを、最新の行から作る。曲別JSONは詳細確定の練習で、許される回答だけを残す
    const byM = new Map(people.map(m => [m.id, m])), byE = new Map(events.map(e => [e.id, e]));
    const answers = latest_((mid, eid) => byM.has(mid) && byE.has(eid), ([mid, eid, s, a, b, n, c, ts, v, late]) => {
        const m = byM.get(mid), e = byE.get(eid), x = { s, a, b, n: '', c: e.phase === '詳細確定' ? JSON.parse(c) : {}, v, late };
        for (const t of Object.keys(x.c)) { const i = songs_.indexOf(t); if (i < 0 || !allowed_(m, e, i, x.c[t])) delete x.c[t] }
        return x;
    });
    // 団員が共有カレンダーを追加するためのリンク。Googleカレンダーの共有リンク以外は渡さない。書き出し先がなければ中身が空のままなので、出さない
    const link = (prop_().getProperty('CALENDAR_LINK') || '').trim(), calendar = (prop_().getProperty('CALENDAR_ID') || '').trim() && /^https:\/\/calendar\.google\.com\/[^\s"'<>]*$/.test(link) ? link : '';
    return { today, my, people, parts: parts.map(p => p.name), sections: sections_(parts, people), events, answers, songs: songs_, composers: composers_, calendar, label: prop_().getProperty('TITLE') || '練習出欠' };
}
function loadData(key) { return state_(key) }
function allowed_(m, e, i, v) {
    if (e.phase !== '詳細確定' || !e.slots.some(t => t[0] === songs_[i])) return false;
    return off_(m, i) ? v === '代奏' : !!m.roles[i] && ['出席', '欠席', '未定'].includes(v)
}
// 団員×練習ごとの最新の回答。履歴は下の行ほど新しいので、下から読み、一度見た組み合わせより上の行は飛ばす
// keep(m, e): 残す組み合わせか。read(row): 残す行の読み方（最新の行だけで呼ぶ）
function latest_(keep = () => true, read = ([m, e, s, a, b]) => ({ s, a, b })) {
    const rows = rows_('履歴'), out = {};
    for (let i = rows.length - 1; i >= 0; i--) {
        const r = rows[i], k = r[0] + '/' + r[1];
        if (k in out || !keep(r[0], r[1])) continue;
        out[k] = read(r);
    }
    return out;
}
function saveData(key, batch) {
    return locked_(() => {
        const D = state_(key), m = D.people.find(p => p.id === D.my), seen = new Set();
        if (!Array.isArray(batch) || !batch.length || batch.length > D.events.length) throw Error('件数エラー');
        const out = batch.map(({ id, s, a, b, n, c, v, revision }) => {
            const e = D.events.find(x => x.id === id), old = D.answers[m.id + '/' + id];
            if (!e || revision !== JSON.stringify([e.d, e.time, e.phase, e.slots, m.roles]) || seen.has(id) || !eligible_(m, e, old) || (old?.v || '') !== v) throw Error('更新が競合したか、対象外です。再読み込みしてください');
            seen.add(id);
            if (!['出席', '欠席', '早退', '遅刻', '未定', '途中参加'].includes(s) || typeof n !== 'string' || n.length > 200) throw Error('出欠・メモを確認');
            const valid = t => typeof t === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(t);
            if (!['遅刻', '途中参加'].includes(s)) a = '';
            if (!['早退', '途中参加'].includes(s)) b = '';
            if (a && !valid(a) || b && !valid(b) || a && b && a >= b) throw Error('時刻を確認');
            const range = span_(e.time);
            if (range && [a, b].some(t => t && (t <= range[0] || t >= range[1]))) throw Error('到着・退出時刻は練習時間（' + range.join('〜') + '）の中から選んでください');
            const clean = {};
            for (const song of Object.keys(c)) {
                const i = songs_.indexOf(song);
                if (i < 0 || !allowed_(m, e, i, c[song])) throw Error('乗り番または時間割を確認し、再読み込みしてください');
                clean[song] = c[song];
            }
            return [m.id, id, s, a, b, "", JSON.stringify(clean), now_(), uuid_(), e.limit && D.today > e.limit ? '期限後' : ''];
        });
        append_('履歴', out); SpreadsheetApp.flush();
        // ロック中なので他の保存は割り込まない。履歴を読み直さず、書いた行で手元の結果を更新する
        for (const [mid, eid, s, a, b, n, c, ts, v, late] of out) D.answers[mid + '/' + eid] = { s, a, b, n: '', c: JSON.parse(c), v, late };
        return D;
    })
}

// ==== server/calendar.gs ====
// 任意。運営アカウントの共有Googleカレンダーへ練習予定を書き出す（外部データの更新）
// 各予定に練習IDのタグを付けて照合し、変わった予定だけを更新する。タグのない予定には触れない
const CAL_TAG_ = 'particuera', CAL_HASH_ = 'particuera-hash';
function calendarItems_() {
    const slots = rows_(SLOTS_), work = s => work_(s, composers_[songs_.indexOf(s)]), skipped = [];
    const items = events_().filter(r => ['詳細未定', '詳細確定'].includes(phase_(r[10]))).map(([id, d, title, time, place, teacher, group, detail, url, limit, raw]) => {
        const phase = phase_(raw);
        if (!/^\d{4}-\d{2}-\d{2}$/.test(d)) { skipped.push(id); return null }
        const t = time.match(/(\d{1,2}):(\d\d)\s*[-~〜～–]\s*(\d{1,2}):(\d\d)/), at = (h, m) => new Date(d + 'T' + h.padStart(2, '0') + ':' + m + ':00+09:00');
        const start = t && at(t[1], t[2]), end = t && at(t[3], t[4]), timed = !!t && !isNaN(start) && !isNaN(end) && start < end;
        const lines = [phase === '詳細確定' ? '詳細確定' : '詳細未定・出欠受付中'];
        if (time) lines.push('時間 ' + time);
        if (teacher) lines.push('練習形態 ' + teacher);
        if (group) lines.push('対象 ' + group);
        if (limit) lines.push('回答期限 ' + limit);
        if (/^https:\/\//.test(url)) lines.push('アクセス ' + url);
        // 時間割と進行予定はアプリと同じく確定後だけ載せる
        if (phase === '詳細確定') { const own = slots.filter(r => r[0] === id); if (own.length) lines.push('', ...own.map(([, s, a, b]) => slotTime_(a, b, '–') + '　' + work(s))); if (detail) lines.push('', detail) }
        lines.push('', 'PartiCuera から自動で反映しています。このカレンダーで直接編集しても、次に上書きしたときに PartiCuera の内容に戻ります。');
        return { id, title: title + (phase === '詳細未定' ? '（詳細未定）' : ''), d, timed, start: timed ? start : null, end: timed ? end : null, location: place, description: lines.join('\n') };
    }).filter(Boolean);
    return { items, skipped };
}
function calendarHash_(x) { return Utilities.base64EncodeWebSafe(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, JSON.stringify(x), Utilities.Charset.UTF_8)) }
// 終日予定の日付。スクリプトのタイムゾーンが日本時間でなくても日付がずれにくいよう正午を使う
const calendarDay_ = d => new Date(d + 'T12:00:00+09:00');
// 練習予定用のカレンダーを新しく作り、IDを登録する。公開範囲は CalendarApp では変えられないので、運営がカレンダーの設定で決める
function calendarNew_() {
    locked_(() => {
        const get = k => (prop_().getProperty(k) || '').trim();
        if (get('CALENDAR_ID')) throw Error('カレンダーは登録済みです（スクリプト プロパティ CALENDAR_ID）。新しく作る必要はありません');
        if (get('CALENDAR_LINK')) throw Error('CALENDAR_LINK が登録されています。同じカレンダーのIDを CALENDAR_ID に登録してください。新しいカレンダーを作るときは、先に CALENDAR_LINK を消します');
        const name = (get('TITLE') || 'PartiCuera') + ' 練習予定', cal = CalendarApp.createCalendar(name, { timeZone: 'Asia/Tokyo' });
        prop_().setProperties({ CALENDAR_ID: cal.getId() }, false);
        keepSettings_(book_());
        notify_('Google カレンダー「' + name + '」を作りました。まだ非公開です', 10);
    });
}
// 共有リンクの cid は、カレンダーIDを base64 にして末尾の = を除いたもの
const calendarCid_ = id => Utilities.base64EncodeWebSafe(id).replace(/=+$/, '');
// 公開範囲を決めた後に、団員画面へ「カレンダーに追加」を出す
function calendarShow_() {
    locked_(() => {
        const id = (prop_().getProperty('CALENDAR_ID') || '').trim();
        if (!id) throw Error('先に CALENDAR_ID を登録してください');
        prop_().setProperties({ CALENDAR_LINK: 'https://calendar.google.com/calendar/u/0?cid=' + calendarCid_(id) }, false);
        keepSettings_(book_());
        notify_('団員画面の練習予定に「カレンダーに追加」を出しました', 10);
    });
}
function calendarSync_() {
    return locked_(() => {
        const id = (prop_().getProperty('CALENDAR_ID') || '').trim();
        if (!/^[\w.+-]+@[\w.-]+$/.test(id)) throw Error('CALENDAR_ID にカレンダーIDを設定してください（カレンダーの設定 →「カレンダーの統合」）');
        const cal = CalendarApp.getCalendarById(id);
        if (!cal) throw Error('カレンダーが見つかりません。CALENDAR_ID と、このアカウントの編集権限を確認してください');
        const { items, skipped } = calendarItems_(), want = new Map(items.map(x => [x.id, x])), seen = new Set(), n = { add: 0, update: 0, remove: 0, keep: 0 };
        const opts = x => ({ location: x.location, description: x.description });
        for (const ev of cal.getEvents(new Date('2000-01-01T00:00:00Z'), new Date('2100-01-01T00:00:00Z'))) {
            const key = ev.getTag(CAL_TAG_);
            if (!key) continue;
            // 日付形式の誤りで読めなかった練習は、既存の予定をそのまま残す
            if (skipped.includes(key) && !seen.has(key)) { seen.add(key); n.keep++; continue }
            const x = want.get(key);
            // 対象外（開催未定・中止・削除済み）、重複、終日と時刻指定の切替は作り直す
            if (!x || seen.has(key) || ev.isAllDayEvent() === x.timed) { ev.deleteEvent(); n.remove++; Utilities.sleep(100); continue }
            seen.add(key);
            const h = calendarHash_(x);
            if (ev.getTag(CAL_HASH_) === h) { n.keep++; continue }
            ev.setTitle(x.title); ev.setLocation(x.location); ev.setDescription(x.description);
            if (x.timed) ev.setTime(x.start, x.end); else ev.setAllDayDate(calendarDay_(x.d));
            ev.setTag(CAL_HASH_, h); n.update++; Utilities.sleep(100);
        }
        for (const x of items) {
            if (seen.has(x.id)) continue;
            const ev = x.timed ? cal.createEvent(x.title, x.start, x.end, opts(x)) : cal.createAllDayEvent(x.title, calendarDay_(x.d), opts(x));
            ev.setTag(CAL_TAG_, x.id); ev.setTag(CAL_HASH_, calendarHash_(x)); n.add++; Utilities.sleep(100);
        }
        const msg = 'カレンダーに上書きしました: 追加 ' + n.add + '、更新 ' + n.update + '、削除 ' + n.remove + '、変更なし ' + n.keep + (skipped.length ? '。日付形式の誤りで ' + skipped.length + ' 件を飛ばしました（練習ID ' + skipped.join(', ') + '）' : '');
        notify_(msg, 10)
        return { ...n, skipped };
    })
}

// ==== server/notion.gs ====
// 任意の取り込み（Notion は読むだけ）。Notion の合奏予定DB
// 使う列は運営パネルの「外部連携」で選ぶ。一つも登録されていなければ NC_ の列名を使う。登録があれば、空の項目は「使わない」とみなす
const NC_ = { title: 'Name', date: '日付', time: '時間', place: '会場名', url: 'アクセス', teacher: '指揮者' };
const NOTION_KEYS_ = { title: 'NOTION_COL_TITLE', date: 'NOTION_COL_DATE', time: 'NOTION_COL_TIME', place: 'NOTION_COL_PLACE', url: 'NOTION_COL_URL', teacher: 'NOTION_COL_TEACHER' };
const NOTION_TYPES_ = ['title', 'rich_text', 'select', 'status', 'multi_select', 'formula', 'rollup', 'date', 'checkbox', 'people', 'url', 'number', 'email', 'phone_number'];
function notionCols_() {
    const own = Object.fromEntries(Object.entries(NOTION_KEYS_).map(([k, p]) => [k, prop_().getProperty(p) || '']));
    return Object.values(own).some(Boolean) ? own : { ...NC_ };
}
// 画面に渡す設定。シークレットは値を渡さず、設定済みかどうかだけを渡す
function notionState_() {
    const get = k => (prop_().getProperty(k) || '').trim();
    return { on: get('NOTION_ENABLED') === 'YES', hasToken: !!get('NOTION_TOKEN'), url: get('NOTION_DATABASE_ID'), source: get('NOTION_SOURCE_ID'), cols: notionCols_() };
}
// データベースのURLかIDから、末尾の32文字のIDを読む。読めなければ空文字
function notionId_(raw) { const m = String(raw).trim().replace(/[?#].*$/, '').replace(/\/+$/, '').replace(/-/g, '').match(/[0-9a-f]{32}$/i); return m ? m[0].toLowerCase() : '' }
// データベースの列を読み、画面で選べるようにする。保存はしない。ページの中身は読まない
// d: { token: 空なら保存済みのもの, url, source: データソースが複数あるときに選んだID }
function notionColumns_(d) {
    if (!d || ![d.token, d.url, d.source].every(v => typeof v === 'string' && v.length <= 1000)) throw Error('Notion の設定を確認してください');
    const token = d.token.trim() || prop_().getProperty('NOTION_TOKEN') || '', id = notionId_(d.url);
    if (!token) throw Error('Notion のシークレットを入力してください');
    if (!/^[\x21-\x7e]+$/.test(token)) throw Error('Notion のシークレットに使えない文字があります。コピーし直してください');
    if (d.url.trim() ? !id : !notionId_(d.source)) throw Error('Notion のデータベースのURLを入力してください。データベースをページとして開いたときのURLです');
    const sources = id ? (notion_('databases/' + id, null, token).data_sources || []).map(s => ({ id: s.id, name: s.name || '（名前なし）' })) : [{ id: d.source, name: '' }];
    if (!sources.length) throw Error('このデータベースからは練習予定を読めません。リンクドビューの場合は、元のデータベースのURLを入力してください');
    const source = (sources.find(s => notionId_(s.id) === notionId_(d.source)) || sources[0]).id;
    const columns = Object.entries(notion_('data_sources/' + source, null, token).properties || {}).filter(([, p]) => NOTION_TYPES_.includes(p.type)).map(([name, p]) => ({ name, type: p.type }));
    return { source, sources, columns };
}
// 設定画面から保存する値を確かめる。戻り値はスクリプト プロパティに書く値（空文字は削除）
function notionSettings_(d) {
    if (!d || typeof d.on !== 'boolean') throw Error('Notion の設定を確認してください');
    if (!d.on) return { NOTION_ENABLED: '' };
    const now = notionState_(), cols = d.cols || {}, out = { NOTION_ENABLED: 'YES' };
    for (const [k, p] of Object.entries(NOTION_KEYS_)) {
        if (typeof cols[k] !== 'string' || cols[k].length > 500) throw Error('Notion の列を確認してください');
        out[p] = cols[k];
    }
    if (!cols.date) throw Error('Notion の列を読み込み、日付の列を選んでください');
    const picked = Object.keys(NOTION_KEYS_).map(k => cols[k]).filter(Boolean);
    // 選び間違いを防ぐ。会場の文字にリンクを付けている団体があるので、会場とアクセスのURLだけは同じ列でよい
    const single = Object.keys(NOTION_KEYS_).filter(k => k !== 'url' || cols.url !== cols.place).map(k => cols[k]).filter(Boolean);
    if (new Set(single).size !== single.length) throw Error('Notion の列は、項目ごとに別の列を選んでください。同じ列を選べるのは、会場とアクセスのURLだけです');
    // Notion に関わる値を変えたときだけ調べる。Notion につながらないときも、ほかの設定は変えられるようにする
    if (now.on && !String(d.token).trim() && d.url === now.url && d.source === now.source && Object.keys(NOTION_KEYS_).every(k => cols[k] === now.cols[k])) return {};
    const r = notionColumns_(d), lack = picked.filter(x => !r.columns.some(c => c.name === x));
    if (d.source && notionId_(r.source) !== notionId_(d.source)) throw Error('Notion のデータベースが変わっています。列を読み込み直してください');
    if (lack.length) throw Error('Notion のデータベースに' + lack.map(x => '「' + x + '」').join('') + 'の列がありません。列を読み込み直してください');
    out.NOTION_DATABASE_ID = notionId_(d.url); out.NOTION_SOURCE_ID = r.source;
    if (d.token.trim()) out.NOTION_TOKEN = d.token.trim();
    return out;
}
function notion_(path, body, token = prop_().getProperty('NOTION_TOKEN')) {
    if (!token) throw Error('NOTION_TOKEN 未設定');
    const opt = { headers: { Authorization: 'Bearer ' + token, 'Notion-Version': '2025-09-03' }, followRedirects: false, muteHttpExceptions: true };
    if (body) Object.assign(opt, { method: 'post', contentType: 'application/json', payload: JSON.stringify(body) });
    const response = UrlFetchApp.fetch('https://api.notion.com/v1/' + path, opt);
    if (response.getResponseCode() !== 200) {
        const code = response.getResponseCode();
        throw Error('Notion取得失敗 ' + code + '。' + (code === 401 ? 'シークレットを確認してください' : code === 404 ? 'データベースのURLと、データベースにインテグレーションの接続を追加したかを確認してください' : '時間をおいてやり直し、続くときはインテグレーションの権限を確認してください'));
    }
    return JSON.parse(response.getContentText());
}
// 文字に付いたリンク。ロールアップなら、リレーション先の文字に付いたものを探す
function href_(p) {
    const x = p?.[p.type];
    if (p?.type === 'rollup') return (x.array || []).map(href_).find(Boolean) || '';
    return ['title', 'rich_text'].includes(p?.type) && x.find(i => i.href)?.href || '';
}
function field_(p) {
    if (!p) throw Error('列がありません。運営パネルの「外部連携」にある Notion の設定で、列を読み込んで選び直してください');
    const x = p[p.type];
    switch (p.type) {
        case 'title': case 'rich_text': return x.map(i => i.plain_text).join('');
        case 'select': case 'status': return x?.name || '';
        case 'multi_select': return x.map(i => i.name).join(', ');
        case 'formula': return field_(x);
        // ロールアップはリレーション先の値。配列なら各値を文字にして「, 」でつなぐ
        case 'rollup':
            if (x.type === 'array') return x.array.map(field_).filter(Boolean).join(', ');
            if (['number', 'date'].includes(x.type)) return field_(x);
            throw Error('ロールアップの集計結果（' + x.type + '）を読めません。Notionでロールアップの計算を「元の値を表示」などにしてください');
        case 'date': return x?.start?.slice(0, 10) || '';
        case 'checkbox': case 'boolean': return x ? '有' : '無';
        case 'people': return x.map(u => u.name || '').filter(Boolean).join(', ');
        case 'url': case 'number': case 'string': case 'email': case 'phone_number': return String(x ?? '');
        default: throw Error('未対応のプロパティ型 ' + p.type);
    }
}
function syncNotion_() {
    const props = prop_();
    if (props.getProperty('NOTION_ENABLED') !== 'YES') throw Error('Notion からの取り込みは無効です');
    rows_('練習'); // 使わなくなった列が残っていないかを、通信の前に確かめる
    let source = props.getProperty('NOTION_SOURCE_ID');
    if (!source) {
        const id = props.getProperty('NOTION_DATABASE_ID') || '';
        if (!/^[a-f0-9-]{32,36}$/i.test(id)) throw Error('NOTION_DATABASE_ID または NOTION_SOURCE_ID を設定してください');
        const db = notion_('databases/' + id);
        if (db.data_sources?.length !== 1) throw Error('NOTION_SOURCE_ID を指定してください');
        source = db.data_sources[0].id;
    }
    if (!/^[a-f0-9-]{32,36}$/i.test(source)) throw Error('データソースIDを確認');
    const pages = []; let cursor;
    do {
        const data = notion_('data_sources/' + source + '/query', { page_size: 100, ...(cursor ? { start_cursor: cursor } : {}) });
        pages.push(...data.results); cursor = data.next_cursor;
        if (cursor) Utilities.sleep(400);
    } while (cursor);
    // ロールアップが空の件数。リレーション先DBに接続がないと、エラーにならず空で返る
    const emptyRollup = {}, cols = notionCols_();
    const items = pages.map(page => {
        // 使わない列は undefined にして、練習タブの今の値を残す
        const read = k => {
            if (!cols[k]) return undefined;
            const p = page.properties[cols[k]]; let v;
            try { v = field_(p) } catch (e) { throw Error('Notionの「' + cols[k] + '」列: ' + e.message) }
            if (p.type === 'rollup' && !v) emptyRollup[cols[k]] = (emptyRollup[cols[k]] || 0) + 1;
            return v;
        };
        const place = read('place'), same = cols.url && cols.url === cols.place, text = same ? place : read('url');
        // 会場と同じ列でリンクがなければ、会場名をURLとして入れない
        const url = href_(page.properties[cols.url]) || (same && !/^https?:/.test(text) ? '' : text);
        const d = date_(read('date')), title = read('title');
        if (!d || !page.id) throw Error('日付のない行があります。取り込みを中止しました');
        return { id: page.id, d, title, time: read('time'), place, url, teacher: read('teacher') };
    });
    const result = locked_(() => merge_(items));
    const empty = Object.entries(emptyRollup);
    const msg = 'Notion から ' + items.length + ' 件を取り込みました' + (result ? '。新しい練習が ' + result + ' 件あります。対象（練習タブG列）には全セクションを入れてあります。分奏などは出ないセクションを消してから、段階を「詳細未定」にしてください' : '') + (empty.length ? '。ロールアップが空: ' + empty.map(([k, n]) => '「' + k + '」' + n + '件').join('、') + '。リレーション先のデータベースにも Notion の接続を追加しているか確認してください' : '');
    notify_(msg, 15)
    return { result, emptyRollup };
}
function merge_(items) {
    const sh = book_().getSheetByName('練習');
    upgradePhases_(sh);
    const rows = fit_('練習', sh.getDataRange().getDisplayValues()).slice(1);
    if (new Set(items.map(x => x.id)).size !== items.length) throw Error('Notion ID重複');
    const ids = rows.map(r => r[11]).filter(Boolean);
    if (new Set(ids).size !== ids.length) throw Error('練習タブのNotion ID重複');
    // 新しい練習の対象は、パートタブにあるセクションすべて。分奏などは、取り込んだ後に運営が直す
    const actions = [], fresh = [], all = sections_(parts_()).join(', ');
    // 名称がない練習には「練習-01」のような番号を付ける。新しい練習に日付の早い順で続きの番号を振り、付けた名称は後から変えない
    let no = Math.max(0, ...rows.map(r => Number(/^練習-(\d+)$/.exec(r[2])?.[1] || 0)));
    const order = x => x.d + ' ' + (x.time || '');
    for (const item of [...items].sort((a, b) => order(a).localeCompare(order(b)))) {
        const idx = rows.findIndex(r => r[11] === item.id), old = rows[idx] || [], or = (v, c) => v === undefined ? old[c] ?? '' : v;
        const { id, d } = item, title = item.title?.trim() || old[2] || '練習-' + String(++no).padStart(2, '0'), time = or(item.time, 3), place = or(item.place, 4), teacher = or(item.teacher, 5), url = or(item.url, 8);
        if (idx < 0) {
            fresh.push([uuid_(), d, title, time, place, teacher, all, '', url, '', '開催未定', id, '新規・対象確認']);
            continue;
        }
        const r = rows[idx], changed = day_(r[1]) !== d || r[3] !== time;
        actions.push([idx, [r[0], d, title, time, place, teacher, r[6], r[7], url, r[9], changed ? '開催未定' : r[10], id, changed ? '日時変更・要確認' : phase_(r[10]) === '開催未定' ? r[12] : '同期済']]);
    }
    rows.forEach((r, i) => { if (r[11] && !items.some(t => t.id === r[11])) actions.push([i, [...r.slice(0, 10), '開催未定', r[11], '取得外・要確認']]) });
    actions.forEach(([i, r]) => sh.getRange(i + 2, 1, 1, 13).setNumberFormat('@').setValues([r.map(v => String(v ?? '').replace(/^=/, "'="))]));
    append_('練習', fresh);
    // 練習タブを日付の昇順（同じ日は時間順）に並べる。行は練習IDで参照するので、並べ替えても記録には影響しない
    const n = sh.getLastRow();
    // 文字として並べるので、2027/1/10 のように書いた日付は先に 2027-01-10 の形へそろえる
    if (n > 2) {
        const range = sh.getRange(2, 2, n - 1, 1), now = range.getDisplayValues(), to = now.map(([v]) => [day_(v)]);
        if (to.some(([v], i) => v !== now[i][0])) range.setNumberFormat('@').setValues(to);
        sh.getRange(2, 1, n - 1, 13).sort([{ column: 2, ascending: true }, { column: 4, ascending: true }]);
    }
    return fresh.length;
}
