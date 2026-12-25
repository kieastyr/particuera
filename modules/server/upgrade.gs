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
        let ng = ok ? '' : ORDER_NG_;
        try { if (targetDropdown_(b)) done.push('練習タブの「対象」列（複数選べます）') } catch (e) { ng += (ng && '。') + targetNg_(e) }
        stripe_(members);
        keepSettings_(b);
        notify_([done.length ? '新しい版に合わせました: ' + done.join('、') : ng ? '' : 'タブは最新の状態です', ng].filter(Boolean).join('。'), 10);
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
