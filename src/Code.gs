// 新しい非公開スプレッドシートにバインドして使用
function sheetId_(k) {
    const raw = (prop_().getProperty(k) || '').trim();
    if (!raw) return '';
    const m = raw.match(/^(?:https:\/\/docs\.google\.com\/spreadsheets\/(?:u\/\d+\/)?d\/)?([a-zA-Z0-9_-]{15,})(?:[/?#].*)?$/);
    if (!m) throw Error(k + ' にスプレッドシートのURLまたはIDを指定してください');
    return m[1];
}
const CFG = { tab: 'フォームの回答 1', name: '氏名（漢字）', kana: '氏名（ふりがな）', part: '希望パート', stamp: 'タイムスタンプ', action: '', wish: '' };
const prop_ = () => PropertiesService.getScriptProperties();
const songs_ = [1, 2, 3].map((i, j) => prop_().getProperty('SONG_' + i) || ['序曲', '組曲', '交響曲'][j]);
// 作曲者は表示専用。曲名を照合キーとする履歴・曲枠・団員列には影響しない
const composers_ = [1, 2, 3].map(i => String(prop_().getProperty('COMPOSER_' + i) || '').trim().slice(0, 60));
// パートマスタ。初期化時の値で、運営がパートタブで名前・並び・セクションを変えられる
// 列: パート名、セクション、打楽器なしの練習で除外（○）
const SECTIONS_ = ['木管', '金管', '打楽器', 'ヴァイオリン', '中低弦'];
const PART_DEFAULTS_ = [['フルート', '木管', ''], ['オーボエ', '木管', ''], ['クラリネット', '木管', ''], ['ファゴット', '木管', ''], ['ホルン', '金管', ''], ['トランペット', '金管', ''], ['トロンボーン', '金管', ''], ['チューバ', '金管', ''], ['打楽器', '打楽器', '○'], ['鍵盤', '打楽器', ''], ['ヴァイオリン', 'ヴァイオリン', ''], ['ヴィオラ', '中低弦', ''], ['チェロ', '中低弦', ''], ['コントラバス', '中低弦', '']];
// パート名の照合用。全角半角・空白・大文字小文字と、先頭の番号（「1. 」「01_」など）を無視する
// 番号の後に記号か空白があるときだけ番号とみなす（「1st Violin」の 1 は残す）
const partKey_ = s => String(s || '').normalize('NFKC').replace(/^\s*\d+\s*(?:[._。、:)\-]\s*|\s+)/, '').replace(/\s/g, '').toLowerCase();
const partRows_ = rows => rows.map(([name, section, perc]) => ({ name: String(name).trim(), section: String(section).trim(), percOff: String(perc).trim() === '○' }));
function parts_() {
    const sh = book_().getSheetByName('パート');
    if (!sh) throw Error('パートタブがありません。この管理表は旧版で作られています。新しい管理表で初期化し直してください');
    const list = partRows_(sh.getDataRange().getDisplayValues().slice(1).filter(r => String(r[0]).trim()));
    if (!list.length) throw Error('パートタブにパートを入力してください');
    const bad = list.find(p => !SECTIONS_.includes(p.section));
    if (bad) throw Error('パートタブ「' + bad.name + '」のセクションを ' + SECTIONS_.join('・') + ' から選んでください');
    const keys = list.map(p => partKey_(p.name)), dup = keys.findIndex((k, i) => keys.indexOf(k) !== i);
    if (dup >= 0) throw Error('パートタブに同じパートが2つあります（「' + list[keys.indexOf(keys[dup])].name + '」と「' + list[dup].name + '」）。番号や空白の違いは同じパートとみなします');
    return list;
}
const partOf_ = (list, s) => list.find(p => partKey_(p.name) === partKey_(s));
// 団員に所属セクションと打楽器除外の有無を付ける（判定はすべてパートタブによる）
function withPart_(list, m) { const p = partOf_(list, m.p); return { ...m, section: p?.section || '', percOff: !!p?.percOff } }
// 練習の段階。旧版の値（保留・募集・確定）も同じ意味として読む
const PHASES_ = ['開催未定', '詳細未定', '詳細確定', '中止'];
const OLD_PHASES_ = { 保留: '開催未定', 募集: '詳細未定', 確定: '詳細確定' };
const phase_ = v => { const t = String(v || '').trim(); return OLD_PHASES_[t] || t };
function off_(m, i) { return m.roles[i] === '降り番' || (!m.roles[i] && m.roles.some(Boolean)) }
function allowed_(m, e, i, v) {
    if (e.phase !== '詳細確定' || !e.slots.some(t => t[0] === songs_[i])) return false;
    return off_(m, i) ? v === '代奏' : !!m.roles[i] && ['出席', '欠席', '未定'].includes(v)
}
function book_() {
    const id = prop_().getProperty('db');
    if (!id) throw Error('管理表が初期化されていません（スクリプト プロパティ db がありません）。PartiCuera メニューの「空の管理表で開始」または「初回移行」を先に実行してください。初期化済みの管理表で db を消した場合は、この管理表のIDを db に登録し直します');
    return SpreadsheetApp.openById(id);
}
const rows_ = s => book_().getSheetByName(s).getDataRange().getDisplayValues().slice(1).filter(r => r[0]);
const uuid_ = () => Utilities.getUuid();
const today_ = () => Utilities.formatDate(new Date(), 'Asia/Tokyo', 'yyyy-MM-dd');
function date_(s) { const m = s.match(/^(\d{4})[\/-](\d+)[\/-](\d+)/); return m ? m[1] + '-' + m[2].padStart(2, '0') + '-' + m[3].padStart(2, '0') : '' }
// b: 書き込む管理表。初期化中は作成中の表を渡す（openById で開き直した表には、同じ実行中に作ったタブが見えないことがある）
function append_(s, a, b) {
    if (!a.length) return;
    const sh = (b || book_()).getSheetByName(s), n = sh.getLastRow();
    if (n + a.length > sh.getMaxRows()) sh.insertRowsAfter(sh.getMaxRows(), a.length);
    sh.getRange(n + 1, 1, a.length, a[0].length).setNumberFormat('@').setValues(a.map(r => r.map(x => String(x ?? '').replace(/^=/, "'="))));
}
function locked_(f) { const l = LockService.getScriptLock(); l.waitLock(15000); try { return f() } finally { try { SpreadsheetApp.flush() } finally { l.releaseLock() } } }
// メニューは作業の流れの順に並べる。初期化は済むまでの間だけ表示する
function onOpen() {
    const ui = SpreadsheetApp.getUi(), menu = ui.createMenu('PartiCuera');
    let ready = false;
    try { ready = !!prop_().getProperty('db') } catch (e) { }
    if (!ready) menu.addSubMenu(ui.createMenu('初期化（最初に1回だけ）').addItem('空の管理表で開始', 'empty_').addItem('初回移行', 'init_')).addSeparator();
    menu.addItem('フォーム差分確認', 'sync_').addItem('新規承認を反映', 'approve_').addSeparator()
        .addItem('Notion同期', 'syncNotion_').addItem('Googleカレンダー同期', 'calendarSync_').addSeparator()
        .addItem('曲順検討（運営用）', 'planner_').addToUi();
}
// 運営用サイドバー。管理表のメニューからのみ開け、団員向けWebアプリからは呼び出せない（関数名末尾 _）
// データは開いた時点の写しを埋め込み、google.script.run 用の公開関数は追加しない
function plannerData_() {
    // 集計に使う列だけを渡す（氏名・かな・メモは含めない）
    const parts = parts_(), people = rows_('団員').map(([id, n, k, p, a, b, c, start, end]) => withPart_(parts, { id, p, roles: [a, b, c], start, end }));
    const events = rows_('練習').map(([id, d, title, time, place, teacher, group, perc, detail, url, limit, phase]) => ({ id, d, title, time, group, perc, phase: phase_(phase) })).filter(e => e.phase === '詳細未定').sort((a, b) => a.d.localeCompare(b.d));
    const answers = {};
    for (const [m, e, s, a, b] of rows_('履歴')) answers[m + '/' + e] = { s, a, b };
    return { today: today_(), people, events, answers, songs: songs_, composers: composers_, label: prop_().getProperty('TITLE') || '' };
}
function planner_() {
    const data = JSON.stringify(plannerData_()).replace(/</g, '\\u003c');
    SpreadsheetApp.getUi().showSidebar(HtmlService.createHtmlOutputFromFile('Admin').append('<script>boot(' + data + ')</script>').setTitle('曲順検討'));
}
// 初期化してよい表か。当てはまった理由ごとに、直し方を添えて止める
function blank_(db, SRC, FORM) {
    const known = prop_().getProperty('db'), again = '新しい空のスプレッドシートを作り、Apps Script を入れて手順1からやり直してください';
    if (known === db.getId()) throw Error('この管理表は初期化済みです（スクリプト プロパティ db にこの表のIDがあります）。初期化をやり直す必要はありません。作り直したい場合は、' + again);
    if (known) throw Error('このスクリプトは別の管理表で初期化済みです（スクリプト プロパティ db に別の表のIDがあります）。' + again + '。db を消すと、元の管理表の団員画面が動かなくなります');
    if (db.getId() === SRC) throw Error('この表は SOURCE_SHEET（旧出欠表）に指定されています。管理表には旧出欠表とは別の、新しい空のスプレッドシートを使ってください');
    if (db.getId() === FORM) throw Error('この表は FORM_SHEET（フォームの回答先）に指定されています。管理表にはフォームの回答先とは別の、新しい空のスプレッドシートを使ってください');
    const sheets = db.getSheets();
    if (sheets.length !== 1) throw Error('タブが ' + sheets.length + ' 個あります（' + sheets.map(s => '「' + s.getName() + '」').join('') + '）。初期化前の表はタブを1つだけにします。途中でエラーになりタブが一部できた表なら、' + again);
    if (sheets[0].getLastRow()) throw Error('タブ「' + sheets[0].getName() + '」に入力があります（' + sheets[0].getLastRow() + ' 行目まで）。初期化前の表は空にします。書式だけでなく、空白に見えるセルの値も消してください');
}
function init_() { setup_(false) }
function empty_() { setup_(true) }
function setup_(empty) {
    locked_(() => {
        const db = SpreadsheetApp.getActiveSpreadsheet(), SRC = sheetId_('SOURCE_SHEET'), FORM = sheetId_('FORM_SHEET');
        if (!empty && !SRC) throw Error('SOURCE_SHEET を設定してください');
        if (new Set(songs_).size !== 3 || songs_.some(s => !s.trim() || s in Object.prototype)) throw Error('異なる3曲の名前を指定してください');
        blank_(db, SRC, FORM);
        const events = [], members = [], log = [], map = new Map(), defaults = partRows_(PART_DEFAULTS_);
        if (!empty) {
            const src = SpreadsheetApp.openById(SRC), range = src.getSheetByName('練習予定').getDataRange(), plan = range.getDisplayValues(), rich = range.getRichTextValues(), formulas = range.getFormulas();
            plan.forEach((r, i) => {
                if (!i || !date_(r[1]) || !r[9]) return;
                if (!r[6] || map.has(r[6])) throw Error('練習のJOINED重複・空白');
                const id = uuid_(); map.set(r[6], id);
                const url = rich[i][7]?.getLinkUrl() || formulas[i][7].match(/HYPERLINK\("([^"]+)"/i)?.[1] || '';
                events.push([id, date_(r[1]), r[0], r[3], r[4], r[5], r[9], r[8], r[10], url, '']);
            });
            for (const tab of ['木管', '金管', '打楽器・鍵盤', 'ヴァイオリン', '中低弦']) {
                const g = src.getSheetByName(tab).getDataRange(), v = g.getDisplayValues(), notes = g.getNotes();
                if (v[1].slice(3, 6).join() != songs_.join()) throw Error(tab + ' 曲名を確認');
                const keys = v[0].slice(6).map(h => map.get(h));
                if (keys.some((k, i) => !k && v[0][i + 6])) throw Error(tab + ' 日程見出し不一致');
                v.forEach((r, i) => {
                    if (!/^\d+_/.test(r[0]) || !r[1]) return;
                    // 旧表の「01_フルート」などは、パートマスタの初期値の名前にそろえる
                    const part = partOf_(defaults, r[0]);
                    if (!part) throw Error(tab + ' のパート「' + r[0] + '」がパートの初期値にありません');
                    const id = uuid_(); members.push([id, r[1], r[2], part.name, ...r.slice(3, 6), '', '', '', '']);
                    keys.forEach((k, j) => { const s = r[j + 6]; if (k && (s || notes[i][j + 6])) log.push([id, k, s, '', '', notes[i][j + 6], '{}', '移行', uuid_(), '']) });
                });
            }
            if (!events.length || !members.length) throw Error('移行対象なし');
        }
        // 途中で失敗したら、db と作ったタブを消して実行前に戻す（同じ表でやり直せるようにする）
        const made = [];
        prop_().setProperty('db', db.getId());
        try {
            for (const [name, head, data] of [
                ['団員', ['ID', '氏名', 'かな', 'パート', ...songs_, '参加開始日', '辞退日(当日から除外)', '予備1', '予備2'], members],
                ['パート', ['パート名', 'セクション', '打楽器なしの練習で除外'], PART_DEFAULTS_],
                ['練習', ['ID', '日付', '名称', '時間', '会場', '指導', '対象', '打楽器', '詳細', 'アクセス', '締切日', '段階', 'Notion ID', '同期状態'], events.map(r => [...r, '詳細未定', '', ''])],
                ['履歴', ['団員ID', '練習ID', '回答', '到着', '退出', '運営保管欄', '曲別JSON', '更新日時', '版', '期限後'], log],
                ['受付', ['受付ID', '元行', '氏名', 'かな', 'パート', '申請内容', '候補ID', '処理', '新規用ID', '回答日時', '乗り番・持ち替え希望'], []],
                ['曲枠', ['練習ID', '曲名', '開始', '終了'], events.flatMap(e => String(e[8] || '').split('\n').flatMap(line => {
                    const t = line.match(/^\s*(\d{1,2}:\d{2})\s*[-~〜～–]\s*(\d{1,2}:\d{2})/), names = songs_.filter(s => line.includes(s));
                    return t && names.length === 1 ? [[e[0], names[0], t[1].padStart(5, '0'), t[2].padStart(5, '0')]] : [];
                }))]]) {
                const sh = db.insertSheet(name); made.push(sh); sh.setFrozenRows(1); sh.getRange(1, 1, 1, head.length).setValues([head]).setBackground('#BC241D').setFontColor('white');
                sh.getRange(2, 1, sh.getMaxRows() - 1, head.length).setNumberFormat('@'); append_(name, data, db);
            }
            dropdowns_(db);
        } catch (e) {
            try { made.reverse().forEach(sh => db.deleteSheet(sh)); prop_().deleteProperty('db') } catch (x) { throw Error('初期化に失敗し、元に戻せませんでした（' + e.message + '）。この表は使わず、新しい空のスプレッドシートでやり直してください') }
            throw Error('初期化に失敗したため、作ったタブを消して元に戻しました。原因を直してから、もう一度実行してください（' + e.message + '）');
        }
    })
}
// 段階・処理の列を、決まった値だけを選べるプルダウンにする（初期化時に実行）
const DROPDOWNS_ = [
    ['練習', 12, PHASES_, '開催未定・中止: 団員に表示しない／詳細未定: 表示して出欠を集める／詳細確定: 曲枠と曲ごとの出欠も表示'],
    ['受付', 8, ['保留', '重複確認', '新規承認', '確認済', '登録済'], '登録する人を「新規承認」にして、メニューの「新規承認を反映」を実行'],
    ['パート', 2, SECTIONS_, '団員画面の絞り込みと、練習タブG列（対象）の判定に使うセクション'],
    ['パート', 3, ['○'], '練習タブH列が「無」の練習で対象外にするパートに○']
];
function dropdowns_(b) {
    for (const [tab, col, list, help] of DROPDOWNS_) {
        const sh = b.getSheetByName(tab);
        if (!sh) throw Error(tab + ' タブがありません');
        sh.getRange(2, col, sh.getMaxRows() - 1, 1).setDataValidation(SpreadsheetApp.newDataValidation().requireValueInList(list, true).setAllowInvalid(false).setHelpText(help).build());
    }
}
const norm_ = s => String(s || '').normalize('NFKC').replace(/\s/g, '').toLowerCase();
function sync_() {
    locked_(() => {
        const FORM = sheetId_('FORM_SHEET'); if (!FORM || FORM === prop_().getProperty('db')) throw Error('FORM_SHEET を確認してください');
        const src = SpreadsheetApp.openById(FORM), sheet = CFG.tab ? src.getSheetByName(CFG.tab) : src.getSheets()[0];
        if (!sheet) throw Error('タブ名を確認');
        const h = sheet.getRange(1, 1, 1, sheet.getLastColumn()).getDisplayValues()[0].map(x => x.trim());
        const ix = ['name', 'kana', 'part', 'stamp', 'action', 'wish'].map(k => CFG[k] ? h.indexOf(CFG[k]) : -1);
        if (ix.some((x, i) => x < 0 && (i < 4 || i === 4 && CFG.action || i === 5 && CFG.wish))) throw Error('CFGの見出しを確認');
        if (sheet.getLastRow() < 2) return;
        const cols = ix.map(x => x < 0 ? [] : sheet.getRange(2, x + 1, sheet.getLastRow() - 1, 1).getDisplayValues());
        const q = rows_('受付'), seen = new Set(q.map(r => r[0])), people = rows_('団員'), out = [];
        cols[0].forEach((_, i) => {
            const [n, k, p, t, a, w] = cols.map(col => col[i]?.[0] || ''); if (!n) return;
            const id = Utilities.base64EncodeWebSafe(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, JSON.stringify([t, n, k, p, a, w]), Utilities.Charset.UTF_8));
            if (seen.has(id)) return; seen.add(id);
            const hits = people.filter(m => norm_(m[1]) === norm_(n) || k && norm_(m[2]) === norm_(k)).map(m => m[0]);
            const repeat = q.concat(out).some(m => norm_(m[2]) === norm_(n) || k && norm_(m[3]) === norm_(k));
            out.push([id, i + 2, n, k, p, a, hits.join(','), hits.length || repeat ? '重複確認' : '保留', uuid_(), t, w]);
        }); append_('受付', out);
    })
}
function approve_() {
    locked_(() => {
        const people = rows_('団員'), parts = parts_(), q = book_().getSheetByName('受付');
        q.getDataRange().getDisplayValues().forEach((r, i) => {
            if (!i || r[7] !== '新規承認' || !r[8]) return;
            // 先頭の番号や空白の違いは無視してパートタブと照合し、パートタブの名前で登録する
            const part = partOf_(parts, r[4])?.name;
            if (!part) throw Error('受付 ' + (i + 1) + ' 行目のパート「' + r[4] + '」がパートタブにありません。パートタブに追加するか、受付のパートを直してください');
            if (!people.some(m => m[0] === r[8])) {
                if (people.some(m => norm_(m[1]) === norm_(r[2]) || r[3] && norm_(m[2]) === norm_(r[3]))) throw Error('同名・同かな候補あり。別人なら団員表へ新規用IDで手動追加してください');
                const m = [r[8], r[2], r[3], part, '', '', '', today_(), '', '', '']; append_('団員', [m]); people.push(m);
            }
            q.getRange(i + 1, 8).setValue('登録済');
        });
    })
}
function check_(pass) {
    const expected = prop_().getProperty('GROUP_PASSWORD');
    if (!expected || typeof pass !== 'string' || pass !== expected) throw Error('共通パスワードを確認してください');
}
function roster(pass) {
    check_(pass);
    const parts = parts_();
    return rows_('団員').filter(r => !r[8] || r[8] > today_()).map(([id, n, k, p]) => ({ id, n, p, section: partOf_(parts, p)?.section || '' }));
}
function doGet() { return HtmlService.createHtmlOutputFromFile('Index').setTitle('PartiCuera｜練習出欠').addMetaTag('viewport', 'width=device-width, initial-scale=1').setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL) }
function state_(key) {
    check_(key?.pass);
    const today = today_(), parts = parts_(), people = rows_('団員').map(([id, n, k, p, a, b, c, start, end]) => withPart_(parts, { id, n, p, roles: [a, b, c], start, end }));
    const me = people.filter(m => m.id === key.id && (!m.end || m.end > today));
    if (me.length !== 1) throw Error('氏名を選択し直してください');
    const my = me[0].id;
    const lost = people.find(m => (!m.end || m.end > today) && !m.section);
    if (lost) throw Error('団員タブのパート「' + lost.p + '」（団員ID ' + lost.id + '）がパートタブにありません。パートタブに追加するか、団員のパートを直してください');
    const slots = rows_('曲枠');
    const badSong = slots.find(([id, s]) => !songs_.includes(s));
    if (badSong) throw Error('曲枠の曲名「' + badSong[1] + '」（練習ID ' + badSong[0] + '）が設定と一致しません。曲名は ' + songs_.map(s => '「' + s + '」').join('') + ' のいずれかと完全に同じにしてください（スクリプト プロパティ SONG_1〜3）');
    const badTime = slots.find(([id, s, a, b]) => ![a, b].every(t => /^([01]\d|2[0-3]):[0-5]\d$/.test(t)) || a >= b);
    if (badTime) throw Error('曲枠の時刻（練習ID ' + badTime[0] + '、' + badTime[1] + '、' + badTime[2] + '〜' + badTime[3] + '）を確認してください。HH:mm 形式で、開始は終了より前にします');
    const events = rows_('練習').map(([id, d, title, time, place, teacher, group, perc, detail, url, limit, raw]) => ({ phase: phase_(raw), id, d, title, time, place, teacher, group, perc, detail: phase_(raw) === "詳細確定" ? detail : "", url, limit, slots: phase_(raw) === "詳細確定" ? slots.filter(r => r[0] === id).map(r => r.slice(1)) : [] })).filter(e => ['詳細未定', '詳細確定'].includes(e.phase)).sort((a, b) => a.d.localeCompare(b.d));
    const answers = {};
    for (const [m, e, s, a, b, n, c, ts, v, late] of rows_('履歴')) answers[m + '/' + e] = { s, a, b, n: '', c: events.find(t => t.id === e)?.phase === '詳細確定' ? JSON.parse(c) : {}, v, late };
    const byM = new Map(people.map(m => [m.id, m])), byE = new Map(events.map(e => [e.id, e]));
    for (const [k, x] of Object.entries(answers)) {
        const [mid, eid] = k.split('/'), m = byM.get(mid), e = byE.get(eid);
        if (!m || !e) { delete answers[k]; continue }
        for (const s of Object.keys(x.c)) { const i = songs_.indexOf(s); if (i < 0 || !allowed_(m, e, i, x.c[s])) delete x.c[s] }
    }
    // 団員が共有カレンダーを追加するためのリンク。Googleカレンダーの共有リンク以外は渡さない
    const link = (prop_().getProperty('CALENDAR_LINK') || '').trim(), calendar = /^https:\/\/calendar\.google\.com\/[^\s"'<>]*$/.test(link) ? link : '';
    return { today, my, people, parts: parts.map(p => p.name), events, answers, songs: songs_, composers: composers_, calendar, label: prop_().getProperty('TITLE') || '練習出欠' };
}
function loadData(key) { return state_(key) }
// 練習の対象か。セクションはパートタブで決まり、練習タブG列ではヴァイオリン・中低弦を「弦」と書く
function eligible_(m, e, x) {
    const g = ['ヴァイオリン', '中低弦'].includes(m.section) ? '弦' : m.section;
    return !!g && e.group.includes(g) && !(m.percOff && e.perc === '無') && x?.s !== '打楽器無し' && (!m.start || m.start <= e.d) && (!m.end || m.end > e.d);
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
            const clean = {};
            for (const song of Object.keys(c)) {
                const i = songs_.indexOf(song);
                if (i < 0 || !allowed_(m, e, i, c[song])) throw Error('乗り番または曲枠を確認し、再読み込みしてください');
                clean[song] = c[song];
            }
            return [m.id, id, s, a, b, "", JSON.stringify(clean), new Date().toISOString(), uuid_(), e.limit && D.today > e.limit ? '期限後' : ''];
        });
        append_('履歴', out); SpreadsheetApp.flush(); return state_(key);
    })
}

// 任意。運営アカウントの共有Googleカレンダーへ練習予定を書き出す（外部データの更新）
// 各予定に練習IDのタグを付けて照合し、変わった予定だけを更新する。タグのない予定には触れない
const CAL_TAG_ = 'particuera', CAL_HASH_ = 'particuera-hash';
function calendarItems_() {
    const slots = rows_('曲枠'), work = s => { const c = composers_[songs_.indexOf(s)]; return c ? c + '：' + s : s }, skipped = [];
    const items = rows_('練習').filter(r => ['詳細未定', '詳細確定'].includes(phase_(r[11]))).map(([id, d, title, time, place, teacher, group, perc, detail, url, limit, raw]) => {
        const phase = phase_(raw);
        if (!/^\d{4}-\d{2}-\d{2}$/.test(d)) { skipped.push(id); return null }
        const t = time.match(/(\d{1,2}):(\d\d)\s*[-~〜～–]\s*(\d{1,2}):(\d\d)/), at = (h, m) => new Date(d + 'T' + h.padStart(2, '0') + ':' + m + ':00+09:00');
        const start = t && at(t[1], t[2]), end = t && at(t[3], t[4]), timed = !!t && !isNaN(start) && !isNaN(end) && start < end;
        const lines = [phase === '詳細確定' ? '詳細確定' : '詳細未定・出欠受付中'];
        if (time) lines.push('時間 ' + time);
        if (teacher) lines.push('指導 ' + teacher);
        if (group) lines.push('対象 ' + group + (perc === '無' ? '（打楽器なし）' : ''));
        if (limit) lines.push('回答期限 ' + limit);
        if (/^https:\/\//.test(url)) lines.push('アクセス ' + url);
        // 曲枠と進行予定はアプリと同じく確定後だけ載せる
        if (phase === '詳細確定') { const own = slots.filter(r => r[0] === id); if (own.length) lines.push('', ...own.map(([, s, a, b]) => a + '–' + b + '　' + work(s))); if (detail) lines.push('', detail) }
        lines.push('', 'PartiCuera から自動で反映しています。このカレンダーで直接編集しても、次の同期で上書きされます。');
        return { id, title: title + (phase === '詳細未定' ? '（詳細未定）' : ''), d, timed, start: timed ? start : null, end: timed ? end : null, location: place, description: lines.join('\n') };
    }).filter(Boolean);
    return { items, skipped };
}
function calendarHash_(x) { return Utilities.base64EncodeWebSafe(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, JSON.stringify(x), Utilities.Charset.UTF_8)) }
// 終日予定の日付。スクリプトのタイムゾーンが日本時間でなくても日付がずれにくいよう正午を使う
const calendarDay_ = d => new Date(d + 'T12:00:00+09:00');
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
        const msg = 'カレンダー同期: 追加 ' + n.add + '、更新 ' + n.update + '、削除 ' + n.remove + '、変更なし ' + n.keep + (skipped.length ? '。日付形式の誤りで ' + skipped.length + ' 件を飛ばしました（練習ID ' + skipped.join(', ') + '）' : '');
        try { SpreadsheetApp.getActiveSpreadsheet()?.toast(msg, 'PartiCuera', 10) } catch (e) { }
        return { ...n, skipped };
    })
}

// 任意の読み取り専用同期。Notion の合奏予定DB
const NC_ = { title: 'Name', date: '日付', time: '時間', place: '会場名', url: 'アクセス', teacher: '指揮者', perc: '打楽器' };
function notion_(path, body) {
    const token = prop_().getProperty('NOTION_TOKEN');
    if (!token) throw Error('NOTION_TOKEN 未設定');
    const opt = { headers: { Authorization: 'Bearer ' + token, 'Notion-Version': '2025-09-03' }, followRedirects: false, muteHttpExceptions: true };
    if (body) Object.assign(opt, { method: 'post', contentType: 'application/json', payload: JSON.stringify(body) });
    const response = UrlFetchApp.fetch('https://api.notion.com/v1/' + path, opt);
    if (response.getResponseCode() !== 200) throw Error('Notion取得失敗 ' + response.getResponseCode() + ' 接続権限とIDを確認');
    return JSON.parse(response.getContentText());
}
function field_(p) {
    if (!p) throw Error('Notion列名とNC_設定を確認');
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
    if (props.getProperty('NOTION_ENABLED') !== 'YES') throw Error('Notion同期は無効です');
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
    const emptyRollup = {};
    const items = pages.map(page => {
        const read = k => {
            const p = page.properties[NC_[k]]; let v;
            try { v = field_(p) } catch (e) { throw Error('Notionの「' + NC_[k] + '」列: ' + e.message) }
            if (p.type === 'rollup' && !v) emptyRollup[NC_[k]] = (emptyRollup[NC_[k]] || 0) + 1;
            return v;
        }, link = page.properties[NC_.url];
        const url = link?.rich_text?.find(x => x.href)?.href || read('url');
        const d = date_(read('date')), title = read('title');
        if (!d || !title || !page.id) throw Error('日付・名称のない行があります。同期を中止しました');
        return { id: page.id, d, title, time: read('time'), place: read('place'), url, teacher: read('teacher'), perc: read('perc') };
    });
    const result = locked_(() => merge_(items));
    const empty = Object.entries(emptyRollup);
    const msg = 'Notion同期: ' + items.length + '件を取得' + (empty.length ? '。ロールアップが空: ' + empty.map(([k, n]) => '「' + k + '」' + n + '件').join('、') + '。リレーション先のデータベースにも Notion の接続を追加しているか確認してください' : '');
    try { SpreadsheetApp.getActiveSpreadsheet()?.toast(msg, 'PartiCuera', 15) } catch (e) { }
    return { result, emptyRollup };
}
// 旧版のプルダウン（保留・募集・確定）が付いた練習タブを、新しい段階の一覧に切り替える
// 一覧外の値は書き込めないため、段階を書き込む前に呼ぶ。先に入力規則を替えてから、旧い値を新しい値に書き換える
function upgradePhases_(sh) {
    const list = sh.getRange(2, 12).getDataValidation()?.getCriteriaValues()?.[0];
    if (!list || Array.from(list).join() === PHASES_.join()) return false;
    const [, , , help] = DROPDOWNS_[0];
    sh.getRange(2, 12, sh.getMaxRows() - 1, 1).setDataValidation(SpreadsheetApp.newDataValidation().requireValueInList(PHASES_, true).setAllowInvalid(false).setHelpText(help).build());
    const n = sh.getLastRow();
    if (n > 1) {
        const cells = sh.getRange(2, 12, n - 1, 1), old = cells.getDisplayValues();
        if (old.some(([v]) => phase_(v) !== v)) cells.setValues(old.map(([v]) => [phase_(v)]));
    }
    return true;
}
function merge_(items) {
    const sh = book_().getSheetByName('練習');
    upgradePhases_(sh);
    const rows = sh.getDataRange().getDisplayValues().slice(1);
    if (new Set(items.map(x => x.id)).size !== items.length) throw Error('Notion ID重複');
    const ids = rows.map(r => r[12]).filter(Boolean);
    if (new Set(ids).size !== ids.length) throw Error('練習タブのNotion ID重複');
    const actions = [], fresh = [];
    for (const item of items) {
        const { id, d, title, time, place, url, teacher, perc } = item;
        const idx = rows.findIndex(r => r[12] === id);
        if (idx < 0) {
            fresh.push([uuid_(), d, title, time, place, teacher, /分奏/.test(title) ? '' : '木管, 金管, 弦, 打楽器', perc, '', url, '', '開催未定', id, '新規・対象確認']);
            continue;
        }
        const r = rows[idx], changed = r[1] !== d || r[3] !== time;
        actions.push([idx, [r[0], d, title, time, place, teacher, r[6], perc, r[8], url, r[10], changed ? '開催未定' : r[11], id, changed ? '日時変更・要確認' : phase_(r[11]) === '開催未定' ? r[13] : '同期済']]);
    }
    rows.forEach((r, i) => { if (r[12] && !items.some(t => t.id === r[12])) actions.push([i, [...r.slice(0, 11), '開催未定', r[12], '取得外・要確認']]) });
    actions.forEach(([i, r]) => sh.getRange(i + 2, 1, 1, 14).setNumberFormat('@').setValues([r.map(v => String(v ?? '').replace(/^=/, "'="))]));
    append_('練習', fresh);
    // 練習タブを日付の昇順（同じ日は時間順）に並べる。行は練習IDで参照するので、並べ替えても記録には影響しない
    const n = sh.getLastRow();
    if (n > 2) sh.getRange(2, 1, n - 1, 14).sort([{ column: 2, ascending: true }, { column: 4, ascending: true }]);
}
