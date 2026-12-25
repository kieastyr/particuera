// メニューは入口だけを出す。初期化が済むまでは「初期設定」、済んだ後は「運営パネル」と、練習のたびに使う「曲順検討」
// ほかの操作は、件数や説明を見てから押せるように運営パネルにまとめる
function onOpen() {
    const menu = SpreadsheetApp.getUi().createMenu('PartiCuera');
    // 設定を読めないときは、入口をなくさないよう、すべて出す
    let ready = true, known = false;
    try { ready = !!prop_().getProperty('db'); known = true } catch (e) { }
    if (!ready || !known) menu.addItem('初期設定', 'settings_');
    if (ready) menu.addItem('運営パネル', 'panel_').addItem('曲順検討', 'planner_');
    menu.addToUi();
}
// 初期化の後に、再読み込みを待たずにメニューを作り直す。できなくても、次に開いたときに変わる
function refreshMenu_() { try { onOpen() } catch (e) { console.warn('メニューを作り直せませんでした', e) } }
