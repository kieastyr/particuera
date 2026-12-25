// メニューは作業の流れの順に並べる。初期化が済むまでは「初期設定」だけを出し、Notion とカレンダーの項目は、使う設定になっているときだけ出す
function onOpen() {
    const ui = SpreadsheetApp.getUi(), menu = ui.createMenu('PartiCuera');
    // 設定を読めないときは、使えるはずの項目を隠さないよう、すべて出す
    let ready = false, notion = true, calendar = true, known = false;
    try { ready = !!prop_().getProperty('db'); notion = prop_().getProperty('NOTION_ENABLED') === 'YES'; calendar = !!(prop_().getProperty('CALENDAR_ID') || '').trim(); known = true } catch (e) { }
    if (!ready) menu.addItem('初期設定', 'settings_');
    if (known && !ready) return menu.addToUi();
    if (!ready) menu.addSeparator();
    else menu.addItem('運営パネル', 'panel_').addSeparator();
    menu.addItem('フォームの新しい回答を取り込む', 'sync_').addItem('エントリーを団員に反映', 'approve_')
        .addSubMenu(ui.createMenu('フォーム送信時の自動取り込み').addItem('設定する', 'formTrigger_').addItem('解除する', 'formTriggerOff_')).addSeparator();
    if (notion) menu.addItem('Notion から練習予定を取り込む', 'syncNotion_');
    if (calendar) menu.addItem('Google カレンダーに上書きする', 'calendarSync_');
    if (notion || calendar) menu.addSeparator();
    menu.addItem('曲順検討（運営用）', 'planner_');
    if (ready) menu.addSeparator().addItem('設定の確認・変更', 'settings_');
    menu.addToUi();
}
// 設定が変わって項目が増えたときに、再読み込みを待たずにメニューを作り直す。できなくても、次に開いたときに変わる
function refreshMenu_() { try { onOpen() } catch (e) { console.warn('メニューを作り直せませんでした', e) } }
