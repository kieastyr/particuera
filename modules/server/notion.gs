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
