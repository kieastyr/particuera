// アプリの版。番号は modules/VERSION で決める。Admin.html の版と違えば、運営パネルで差し替え漏れを知らせる
const VERSION_ = '{{VERSION}}';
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
