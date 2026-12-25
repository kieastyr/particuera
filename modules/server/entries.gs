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
