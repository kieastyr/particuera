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
