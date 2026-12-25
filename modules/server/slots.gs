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
