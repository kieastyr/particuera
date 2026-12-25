// 保存した設定で管理表を作る。曲名は起動時に読むので、保存とは別の呼び出しで行う
function initialize_(d) {
    if (typeof d?.empty !== 'boolean') throw Error('始め方を選んでください');
    if (!prop_().getProperty('GROUP_PASSWORD')) throw Error('先に設定を保存してください');
    setup_(d.empty);
    // カレンダーは管理表ができてから作る。失敗しても管理表はそのまま使えるので、知らせるだけにする
    const notes = [];
    try { targetDropdown_(book_()) } catch (e) { notes.push(targetNg_(e)) }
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
// 練習タブG列（対象）に、パートタブB列を候補にした複数選択のプルダウンを付ける。戻り値: 付けたら true、付いていれば false
// 複数選択は SpreadsheetApp では指定できないので、サービスの Google Sheets API を使う
// 「弦」や、複数選択に対応しないスマホでの手入力も使えるよう、候補にない値は拒否せず警告にする
function targetDropdown_(b) {
    if (typeof Sheets === 'undefined') throw Error('Apps Script の「サービス」に Google Sheets API がありません');
    SpreadsheetApp.flush();
    const id = b.getId(), sheetId = b.getSheetByName('練習').getSheetId();
    const now = Sheets.Spreadsheets.get(id, { ranges: ["'練習'!G2"], fields: 'sheets.data.rowData.values.dataValidation' }).sheets?.[0]?.data?.[0]?.rowData?.[0]?.values?.[0]?.dataValidation;
    if (now?.condition?.allowMultipleSelections) return false;
    Sheets.Spreadsheets.batchUpdate({ requests: [{ setDataValidation: {
        range: { sheetId, startRowIndex: 1, startColumnIndex: 6, endColumnIndex: 7 },
        rule: { condition: { type: 'ONE_OF_RANGE', values: [{ userEnteredValue: "='パート'!$B$2:$B" }], allowMultipleSelections: true }, inputMessage: '参加するセクション（複数選べます）。候補はパートタブのB列です', strict: false, showCustomUi: true, customUiMode: 'CHIP' }
    } }] }, id);
    return true;
}
const targetNg_ = e => '練習タブの「対象」列に、複数選べるプルダウンを付けられませんでした（' + e.message + '）。セクション名を「, 」で区切って入力すれば、そのまま使えます。付けるには、Apps Script の「サービス」に Google Sheets API を追加してから、運営パネルの「タブを新しい版に合わせる」を押します';
function dropdowns_(b) {
    for (const x of DROPDOWNS_) {
        const sh = b.getSheetByName(x[0]);
        if (!sh) throw Error(x[0] + ' タブがありません');
        dropdown_(sh, x);
    }
    orderRule_(b.getSheetByName('団員'));
}
