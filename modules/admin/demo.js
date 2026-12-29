// 体験版の運営パネル。架空の名簿だけを使い、保存した乗り番はページを開いている間だけ残る
let demoRoles, demoMoved = '', demoSlots = {}, demoFixed = [], demoAuto = false;
function demoPanel() { return { mode: 'panel', demo: true, label: '', members: 9, unset: demoList().people.filter(empty).length, entries: { todo: 2, check: 1, yes: 0 }, form: true, auto: demoAuto, notion: false, calendar: true, calendarLink: true, calendarSettings: '', version: VERSION, moved: demoMoved } }
function demoList() {
    return demoRoles ||= {
        mode: 'roles', songs: ['序曲', '組曲', '交響曲'], parts: [['フルート', '自由入力'], ['ホルン', '自由入力'], ['ヴァイオリン', '1st・2nd'], ['ヴィオラ', '○'], ['コントラバス', '○']].map(([name, style]) => ({ name, style })),
        people: [['波多野 凪', 'フルート', '1st', '', 'Picc', 'ピッコロ希望'], ['星野 葵', 'フルート', '2nd', '1st', ''], ['森川 奏', 'ホルン', '1st', '1st', '2nd'], ['花井 桃', 'ヴァイオリン', '1st', '1st', '1st'], ['早瀬 花', 'ヴァイオリン', '2nd', '1st', '2nd'], ['白石 朔', 'ヴァイオリン', '', '', ''], ['椎名 光', 'ヴァイオリン', '○', '降り番', '○'], ['北原 陸', 'ヴィオラ', '', '', ''], ['青山 澪', 'コントラバス', '○', '降り番', '○']].map(([n, p, a, b, c, wish = ''], i) => ({ id: 'p' + i, n, p, roles: [a, b, c], wish }))
    }
}
function demoReply(action, data) {
    if (action === 'planner') return { state: demo() };
    if (action === 'saveSlots') { demoSlots[data.id] = [...data.rows].sort((x, y) => x[1].localeCompare(y[1])); if (data.final) demoFixed.push(data.id); return { state: demo(), notes: [data.final ? '確定しました（体験版では、この画面の表示だけが変わります）' : '下書きを保存しました（体験版では、ページを開いている間だけ残ります）'] } }
    if (action === 'settings') return { state: { ...demoSetup(), ready: true, hasPassword: true, songs: ['序曲', '組曲', '交響曲'], form: 'https://docs.google.com/spreadsheets/d/demo/edit', tab: 'フォームの回答 1', cols: { name: '氏名（漢字）', part: '希望パート', kana: '氏名（ふりがな）', wish: '' }, auto: demoAuto } };
    if (action === 'autoOn' || action === 'autoOff') { demoAuto = action === 'autoOn'; return { state: demoPanel(), notes: ['体験版では、この画面の表示だけが変わります'] } }
    if (action === 'notionColumns') return { source: 'demo', sources: [{ id: 'demo', name: '練習予定' }], columns: [['Name', 'title'], ['日付', 'date'], ['時間', 'rich_text'], ['会場名', 'rollup'], ['指揮者', 'rollup'], ['アクセス', 'url']].map(([name, type]) => ({ name, type })) };
    if (action === 'roles') return { state: demoList() };
    if (action === 'saveRoles') { demoRoles = { ...demoRoles, people: demoRoles.people.map(m => ({ ...m, roles: data.changes.find(x => x.id === m.id)?.roles || m.roles })) }; return { state: demoRoles, notes: [data.changes.length + ' 人の乗り番を保存しました'] } }
    if (action === 'move') { demoMoved = data.to; return { state: demoPanel(), notes: ['体験版では、この画面の表示だけが変わります'] } }
    if (action === 'notion') return { state: { ...demoPanel(), notion: true }, notes: ['体験版では実行されません'] };
    return { state: demoPanel(), notes: action === 'panel' ? [] : ['体験版では実行されません'] }
}
function demoSetup() { return { mode: 'setup', demo: true, ready: false, block: '', hasPassword: false, title: '', theme, songs: ['', '', ''], composers: ['', '', ''], form: '', tab: '', cols: { name: '', part: '', kana: '', wish: '' }, source: '' } }
// 単体で開いたときは架空データで動かす。GASでは開くときに boot(...) が追記される
// #setup を付けて開くと、初期設定の画面を架空の設定で試せる
window.addEventListener('load', () => { if (!D) boot(({ '#setup': demoSetup, '#panel': demoPanel }[window.location?.hash] || demo)()) });
function demo() {
    const people = ['青山 澪', '西野 悠', '波多野 凪', '星野 葵', '森川 奏', '浜田 春', '北原 陸', '花井 桃'].map((n, i) => ({ n, id: 'p' + i, p: ['コントラバス', 'コントラバス', 'フルート', 'フルート', 'ホルン', '打楽器', 'ヴィオラ', 'ヴァイオリン'][i], section: ['中低弦', '中低弦', '木管', '木管', '金管', '打楽器', '中低弦', 'ヴァイオリン'][i], roles: i === 0 ? ['○', '降り番', '○'] : i === 2 ? ['1st', '', 'Picc'] : i === 3 ? ['2nd', '1st', ''] : i === 4 ? ['1st', '1st', '2nd'] : ['○', '○', '○'] }));
    const events = [['e1', '2027-01-11', '合奏 B'], ['e5', '2027-02-11', '合奏 D']].map(([id, d, title]) => ({ id, d, title, group: '木管, 金管, 弦, 打楽器', time: '13:00〜17:00', phase: '詳細未定', slots: demoSlots[id] || [] })).filter(e => !demoFixed.includes(e.id));
    const answers = {}; events.forEach(e => people.forEach((m, i) => answers[m.id + '/' + e.id] = { s: ['', '出席', '遅刻', '欠席', '出席', '未定', '出席', '出席'][i], a: i === 2 ? '14:00' : '', b: '' }));
    // 確定済みの練習の合計（分）。この画面で確定した分も足す
    const time = { events: 4 + demoFixed.length, rows: [['序曲', '団指揮', 105], ['序曲', '弦トレーナー', 60], ['組曲', '団指揮', 120], ['組曲', '木管トレーナー', 60], ['交響曲', '団指揮', 150], ['交響曲', '客演指揮', 75]] };
    demoFixed.forEach(id => demoSlots[id].forEach(([s, a, b]) => { const r = time.rows.find(x => x[0] === s && x[1] === '団指揮'); if (r) r[2] += minutes(b) - minutes(a) }));
    return { time, people, sections: ['木管', '金管', '打楽器', 'ヴァイオリン', '中低弦'], events, answers, songs: ['序曲', '組曲', '交響曲'], composers: ['シュルト', 'ラムース', 'ベーヴェン'], today: '2026-12-23', demo: true }
}
