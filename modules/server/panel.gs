// 初期設定と設定変更のサイドバー（Admin.html の mode: setup）
// google.script.run から呼ぶ関数は末尾 _ を付けられず、団員向けWebアプリからも呼べてしまう。そこで入口を admin だけにし、
// 管理表のメニューから開いたときに発行した鍵（6時間有効）がない呼び出しは、何もせずに断る
const ADMIN_KEY_ = 'admin/';
const ADMIN_ACTIONS_ = { columns: d => formColumns_(d), notionColumns: d => notionColumns_(d), source: d => sourceInfo_(d), save: d => saveSettings_(d), initialize: d => initialize_(d),
    panel: () => { fillIds_(); return { state: panelState_(), notes: [] } }, settings: () => ({ state: { ...settingsState_(), mode: 'setup' }, notes: [] }), planner: () => { fillIds_(); return { state: plannerData_(), notes: [] } },
    roles: () => ({ state: rolesState_(), notes: [] }), saveRoles: d => { const n = saveRoles_(d); return { state: rolesState_(), notes: [n + ' 人の乗り番を保存しました'] } },
    saveSlots: d => { const n = saveSlots_(d); return { state: plannerData_(), notes: [n] } },
    sync: () => operate_(() => notify_('フォームの新しい回答を ' + sync_() + ' 件、エントリーに追加しました', 10)), approve: () => operate_(() => { fillIds_(); if (approve_().canceled) notice_ = 'キャンセルしました。何も反映していません' }),
    notion: () => operate_(syncNotion_), calendar: () => operate_(() => { fillIds_(); calendarSync_() }), calendarNew: () => operate_(calendarNew_), calendarShow: () => operate_(calendarShow_), autoOn: () => operate_(formTrigger_), autoOff: () => operate_(formTriggerOff_),
    upgrade: () => operate_(upgrade_), move: d => operate_(() => move_(d))
};
function adminToken_() { const t = uuid_() + uuid_(); CacheService.getScriptCache().put(ADMIN_KEY_ + t, '1', 21600); return t }
function admin(token, action, data) {
    if (typeof token !== 'string' || !/^[\w-]{20,100}$/.test(token) || CacheService.getScriptCache().get(ADMIN_KEY_ + token) !== '1') throw Error('画面を開いてから時間がたったため、操作できません。スプレッドシートの「PartiCuera」メニューから開き直してください');
    if (typeof action !== 'string' || !Object.prototype.hasOwnProperty.call(ADMIN_ACTIONS_, action)) throw Error('操作を確認してください');
    return ADMIN_ACTIONS_[action](data);
}
function sidebar_(state, title) {
    const data = JSON.stringify({ ...state, theme: theme_(), token: adminToken_() }).replace(/</g, '\\u003c');
    SpreadsheetApp.getUi().showSidebar(HtmlService.createHtmlOutputFromFile('Admin').append('<script>boot(' + data + ')</script>').setTitle(title));
}
function settings_() { sidebar_({ ...settingsState_(), mode: 'setup' }, 'PartiCuera の設定') }
// 運営パネル。メニューの操作をボタンで行い、曲順検討・乗り番の入力・設定も同じサイドバーで開く
function panel_() {
    // スクリプト プロパティを直接変えた場合にも追いつくように、開くたびに控えを確かめる。控えの失敗では止めない
    try { locked_(() => keepSettings_(book_())) } catch (e) { console.warn('設定の控えを更新できませんでした', e) }
    fillIds_();
    sidebar_(panelState_(), 'PartiCuera 運営パネル');
}
function operate_(f) { notice_ = ''; f(); return { state: panelState_(), notes: notice_ ? [notice_] : [] } }
// これからの公開中の練習のうち、対象が空か、パートタブにないセクション名が入っているもの。そのままだと回答できない人が出る
function strayTargets_() {
    let known; try { known = ['弦', ...sections_(parts_())] } catch (e) { return [] }
    return events_().filter(r => ['詳細未定', '詳細確定'].includes(phase_(r[10])) && date_(r[1]) >= today_()).map(r => ({ title: r[2] || r[1], empty: !targets_(r[6]).length, names: targets_(r[6]).filter(x => !known.includes(x)) })).filter(x => x.empty || x.names.length);
}
function panelState_() {
    const get = k => (prop_().getProperty(k) || '').trim(), count = v => entries.filter(r => String(r[7]).trim() === v).length;
    const entries = rows_(ENTRY_), members = present_();
    return {
        mode: 'panel', label: get('TITLE'), members: members.length, unset: members.filter(r => !roles_(r.slice(4, 7)).some(v => String(v).trim())).length,
        entries: { todo: count(ENTRY_STATE_.todo), check: count(ENTRY_STATE_.check), yes: count(ENTRY_STATE_.yes) },
        stray: strayTargets_(), fresh: rows_('練習').filter(r => r[12] === '新規・対象確認' && phase_(r[10]) === '開催未定').length, form: !!get('FORM_SHEET'), auto: formTriggers_().length > 0, notion: get('NOTION_ENABLED') === 'YES', calendar: !!get('CALENDAR_ID'), calendarLink: !!get('CALENDAR_LINK'),
        calendarSettings: get('CALENDAR_ID') && 'https://calendar.google.com/calendar/r/settings/calendar/' + calendarCid_(get('CALENDAR_ID')),
        version: VERSION_, moved: moved_()
    };
}
