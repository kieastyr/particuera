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
