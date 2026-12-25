// 任意の取り込み（Notion は読むだけ）。Notion の合奏予定DB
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
    if (props.getProperty('NOTION_ENABLED') !== 'YES') throw Error('Notion からの取り込みは無効です');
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
        if (!d || !title || !page.id) throw Error('日付・名称のない行があります。取り込みを中止しました');
        return { id: page.id, d, title, time: read('time'), place: read('place'), url, teacher: read('teacher'), perc: read('perc') };
    });
    const result = locked_(() => merge_(items));
    const empty = Object.entries(emptyRollup);
    const msg = 'Notion から ' + items.length + ' 件を取り込みました' + (empty.length ? '。ロールアップが空: ' + empty.map(([k, n]) => '「' + k + '」' + n + '件').join('、') + '。リレーション先のデータベースにも Notion の接続を追加しているか確認してください' : '');
    notify_(msg, 15)
    return { result, emptyRollup };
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
