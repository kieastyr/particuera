// メニューは作業の流れの順に並べる。初期化は済むまでの間だけ表示する
function onOpen() {
    const ui = SpreadsheetApp.getUi(), menu = ui.createMenu('PartiCuera');
    let ready = false;
    try { ready = !!prop_().getProperty('db') } catch (e) { }
    if (!ready) menu.addItem('初期設定', 'settings_').addSeparator();
    else menu.addItem('運営パネル', 'panel_').addSeparator();
    menu.addItem('フォームの新しい回答を取り込む', 'sync_').addItem('エントリーを団員に反映', 'approve_')
        .addSubMenu(ui.createMenu('フォーム送信時の自動取り込み').addItem('設定する', 'formTrigger_').addItem('解除する', 'formTriggerOff_')).addSeparator()
        .addItem('Notion から練習予定を取り込む', 'syncNotion_').addItem('Google カレンダーに上書きする', 'calendarSync_').addSeparator()
        .addItem('曲順検討（運営用）', 'planner_');
    if (ready) menu.addSeparator().addItem('設定の確認・変更', 'settings_');
    menu.addToUi();
}
