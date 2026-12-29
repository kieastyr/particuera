// ---- 運営パネル（D.mode が panel）と乗り番の入力（roles）。どの画面も同じサイドバーの中で切り替える ----
function bootPanel(d) {
    D = d; notes = []; error = ''; $('brand').textContent = '運営用' + (d.label ? ' ｜ ' + d.label : '') + (d.demo ? ' ・ 体験版（保存されません）' : '');
    $('title').textContent = d.mode === 'roles' ? '乗り番の入力' : '運営パネル';
    if (d.mode === 'roles') R = { part: (d.parts.find(p => d.people.some(m => m.p === p.name && empty(m))) || d.parts.find(p => d.people.some(m => m.p === p.name)) || {}).name || '', edit: {}, sure: false };
    show()
}
const enter = d => boot({ ...d, token: D.token, demo: D.demo, panel: true });
// シートを手で直した後に、開き直さず今の内容にする
function refresh() { call('panel', {}, '読み込んでいます…', r => { enter(r.state); notes = ['最新の状態にしました'] }) }
function openView(action) { call(action, {}, '読み込んでいます…', r => enter(r.state)) }
function home() {
    const w = D.mode === 'roles' ? R : P, dirty = D.mode === 'roles' ? Object.keys(R.edit).length : !D.mode && D.events.some(changed);
    if (dirty && !w.sure) { w.sure = true; notes = []; error = '保存していない変更があります。捨てて戻るときは、もう一度「運営パネルに戻る」を押してください'; show(); return window.scrollTo?.(0, 0) }
    openView('panel')
}
function run(action, text, data = {}) { call(action, data, text, r => { enter(r.state); notes = r.notes; if (action === 'move') moveTo = '' }); window.scrollTo?.(0, 0) }
const act = (name, js, hint, main) => button(name, js, main) + (hint ? '<small>' + hint + '</small>' : '');
function panel() {
    const q = D.entries, wait = q.todo + q.check;
    return '<p class="refresh">' + button('最新の状態にする', 'refresh()') + '</p>' + notices() + (D.moved ? '<p class="note"><b>' + (D.moved === 'PAUSE' ? '団員画面を止めています。' : '団員を新しい画面へ案内しています。') + '</b>このスプレッドシートの団員画面では、出欠を見たり答えたりできません。</p>' : '') + '<h2>名簿</h2><div class="box menu"><div>在籍 ' + D.members + ' 人' + (D.unset ? '　<span class="tag">乗り番が未入力 ' + D.unset + ' 人</span>' : '') + '</div>' +
        act('乗り番を入力する', "openView('roles')", '', D.unset > 0) + '</div><div class="box menu"><div>エントリー　' + (wait || q.yes ? (wait ? '<span class="tag">確認待ち ' + wait + ' 件' + (q.check ? '（うち重複の疑い ' + q.check + '）' : '') + '</span>' : '') + (q.yes ? '<span class="tag">反映待ち ' + q.yes + ' 件</span>' : '') : '確認待ちはありません') + '</div>' +
        act('エントリーを団員に反映', "run('approve','反映しています… スプレッドシートに確認画面が出たら、そちらで答えてください。')", 'エントリータブのH列で「登録する」「登録しない」を選んでから押します。名簿の並べ替えも行います。', q.yes > 0) + '</div>' +
        '<h2>練習</h2><div class="box menu">' + strayBox() + (D.fresh ? '<div><span class="tag">対象の確認待ち ' + D.fresh + ' 件</span></div><small>Notion から取り込んだ練習です。練習タブのG列（対象）には全セクションが「, 」区切りで入っています。分奏などは、出ないセクションを消してください。確認できたらK列（段階）を「詳細未定」にすると、団員に公開され、この表示も消えます。</small>' : '') + act('曲順検討を開く', "openView('planner')") + '</div>' +
        '<h2>外部連携</h2>' + linkBox('Google フォーム → エントリー', D.auto ? '自動で取り込み中' : D.form ? '使用中' : '', formBox()) + linkBox('Notion → 練習', D.notion ? '使用中' : '', notionBox()) + linkBox('練習 → Google カレンダー', D.calendar ? D.calendarLink ? '使用中' : '団員に未案内' : D.calendarLink ? 'ID が未登録' : '', calendarBox()) +
        '<h2>設定</h2><div class="box menu">' + act('設定の確認・変更', "openView('settings')") + '</div>' + moving() + '<h2>バージョン</h2><div class="box menu"><div>PartiCuera ' + esc(D.version) + '</div>' + (D.version === VERSION ? '' : '<p class="error">Code.gs と Admin.html の版が違います（Admin.html は ' + VERSION + '）。同じ版のファイルにそろえてください。</p>') +
        act('タブを新しい版に合わせる', "run('upgrade','タブを確認しています…')", 'Apps Script のコードを新しい版に差し替えた後に1回押します。ふだんの編集では押す必要はありません。') + '</div>'
}
// 対象の書き間違い。その人たちが黙って対象外になるので、直し方と一緒に知らせる
function strayBox() {
    const a = D.stray || [];
    return a.length ? '<p class="error">対象を確認してください: ' + a.slice(0, 5).map(x => '「' + esc(x.title) + '」（' + (x.empty ? '空欄' : esc(x.names.join('、'))) + '）').join('、') + (a.length > 5 ? ' ほか ' + (a.length - 5) + ' 件' : '') + '</p><small>練習タブのG列（対象）には、パートタブにあるセクション名を「, 」で区切って入れます。空欄や違う名前だと、回答できない団員が出ます。</small>' : ''
}
// 外部連携の1つ分。名前は、データが「どこから → どこへ」動くかで書く。使っているものは開いておき、使っていないものは閉じて名前だけを見せる
const linkBox = (name, state, body) => '<details class="box menu"' + (state ? ' open' : '') + '><summary><b>' + name + '</b><span class="' + (state ? 'tag' : 'muted') + '">' + (state || '使っていません') + '</span></summary>' + body + '</details>';
function formBox() {
    return D.form ? act('フォームの新しい回答を取り込む', "run('sync','フォームの回答を確認しています…')", D.auto ? 'フォームが送信されるたびに、自動でも取り込んでいます。' : '') + act('フォームの設定を変える', "openPart('form')", '使う列と、自動取り込みを変えられます。') :
        act('フォームとの連携を設定する', "openPart('form')", '入団フォームなどの回答から名簿を作るときに使います。')
}
function notionBox() {
    return D.notion ? act('Notion から練習予定を取り込む', "run('notion','Notion から取り込んでいます…')", 'Notion には書き込みません。新しい練習は「開催未定」で入ります。') + act('Notion の設定を変える', "openPart('notion')") :
        act('Notion との連携を設定する', "openPart('notion')", '練習予定を Notion のデータベースで管理しているときに使います。')
}
// 連携ごとの設定画面。Notion は設定しに来た画面なので、印は付けた状態で始める。やめるときに外して保存する
function openPart(name) { call('settings', {}, '読み込んでいます…', r => { enter(r.state); part = name; if (name === 'notion') F.notion.on = true; $('title').textContent = name === 'form' ? 'Google フォームの設定' : 'Notion の設定' }) }
// カレンダー連携。作る → 書き出す → 公開範囲を決めて団員に案内する、の順に出す。書き出し先がなければ書き出しのボタンは出さない
function calendarBox() {
    if (!D.calendar) return D.calendarLink ? '<p class="error">CALENDAR_ID が未登録のため、Google カレンダーに書き出せません</p><small>団員画面の「カレンダーに追加」も出していません。スクリプト プロパティ CALENDAR_ID に、CALENDAR_LINK と同じカレンダーのIDを登録して開き直してください。</small>' :
        act('練習予定用の Google カレンダーを作る', "run('calendarNew','カレンダーを作っています…')", '任意です。このアカウントに新しいカレンダーを作ります。団員にはまだ見えません。');
    return act('Google カレンダーに上書きする', "run('calendar','カレンダーに上書きしています… 数分かかることがあります。')", '練習タブの内容で、前に入れた予定を更新します。手で追加した予定は変わりません。') + (D.calendarLink ? '' :
        '<div class="note"><b>カレンダーは、団員にまだ案内していません</b><ol><li><a target="_blank" rel="noopener noreferrer" href="' + esc(D.calendarSettings) + '">カレンダーの設定</a>の「アクセス権限」で、「一般公開して誰でも利用できるようにする」を選びます。URLを知っている人は、誰でも日時・会場・練習形態（指揮者名など）を見られます</li><li>下のボタンを押します</li></ol>' + button('団員画面に「カレンダーに追加」を出す', "run('calendarShow','設定しています…')") + '</div>')
}
// 新しい管理表への移転。写す前に止め、新しい団員画面ができたら案内に切り替える
let moveTo = '';
function moving() {
    const on = D.moved && D.moved !== 'PAUSE';
    return '<h2>新しいスプレッドシートへの移転</h2><div class="box menu"><small>新しい版のスプレッドシートへ引き継ぐときに使います。</small>' +
        (D.moved ? '' : act('団員画面を止める', "run('move','団員画面を止めています…',{to:'PAUSE'})", '引き継ぐ前に押します。団員には移転の準備中と表示し、回答を受け付けません。')) +
        (on ? '<div style="overflow-wrap:anywhere"><small>案内先: ' + esc(D.moved) + '</small></div>' : '') +
        '<label>新しい団員画面のURL<input type="text" autocomplete="off" spellcheck="false" value="' + esc(moveTo) + '" oninput="moveTo=this.value"></label>' +
        act(on ? '案内先を変える' : '新しい画面を案内する', 'sendTo()', '前のURLを開いた団員に、新しい画面へのリンクを表示します。') +
        (D.moved ? act('この団員画面を再開する', "run('move','再開しています…',{to:''})", '移転をやめて、このスプレッドシートを使い続けるときに押します。') : '') + '</div>'
}
function sendTo() {
    if (!moveTo.trim()) { notes = []; error = '新しい団員画面のURLを入力してください'; show(); return window.scrollTo?.(0, 0) }
    run('move', '案内を設定しています…', { to: moveTo.trim() })
}
let R;
const empty = m => m.roles.every(v => !v.trim()), current = m => R.edit[m.id] || m.roles;
// 入力のたびに画面全体は描き直さず、件数と色だけを変える
function put(id, j, v, el) {
    const m = D.people.find(m => m.id === id), a = [...current(m)]; a[j] = v; R.sure = false;
    if (a.every((x, i) => x === m.roles[i])) delete R.edit[id]; else R.edit[id] = a;
    if (el) el.className = a[j] === m.roles[j] ? '' : 'edited';
    tally()
}
const tallyText = () => { const n = Object.keys(R.edit).length; return n ? n + ' 人を変更中' : '変更なし' };
function tally() { const n = Object.keys(R.edit).length; $('tally').textContent = tallyText(); $('store').disabled = !n }
function fillAll() { D.people.filter(m => m.p === R.part && current(m).every(v => !v.trim())).forEach(m => R.edit[m.id] = m.roles.map(() => '○')); R.sure = false; show() }
function cell(m, j, style) {
    const v = current(m)[j], cls = v === m.roles[j] ? '' : ' class="edited"', name = ' aria-label="' + esc(m.n + ' ' + D.songs[j]) + '"';
    if (style === '自由入力') return '<input type="text" list="words" maxlength="20" autocomplete="off" value="' + esc(v) + '"' + cls + name + ' data-id="' + esc(m.id) + '" oninput="put(this.dataset.id,' + j + ',this.value,this)">';
    const list = style === '○' ? ['○', '降り番'] : ['1st', '2nd', '降り番'];
    return '<select' + cls + name + ' data-id="' + esc(m.id) + '" onchange="put(this.dataset.id,' + j + ',this.value,this)">' + options([['', '－'], ...list.map(x => [x, x]), ...(v && !list.includes(v) ? [[v, '※' + v]] : [])], v) + '</select>'
}
function roles() {
    const names = D.parts.map(p => p.name), stray = [...new Set(D.people.map(m => m.p).filter(p => !names.includes(p)))], parts = [...D.parts, ...stray.map(name => ({ name, style: '自由入力' }))].filter(p => D.people.some(m => m.p === p.name));
    const style = parts.find(p => p.name === R.part)?.style || '自由入力', list = D.people.filter(m => m.p === R.part), blanks = list.filter(m => current(m).every(v => !v.trim())).length;
    if (!parts.length) return backLink() + '<p>団員がいません。先に名簿を入れてください。</p>';
    const words = [...new Set(['降り番', '○', '1st', '2nd', '3rd', '4th', ...list.flatMap(m => m.roles)])].filter(Boolean);
    const hint = { '○': '乗る曲は「○」、乗らない曲は「降り番」を選びます。', 自由入力: '1st、Picc など自由に入力します。乗らない曲は「降り番」と入れます。' }[style] || '曲ごとに 1st・2nd・降り番 を選びます。全体の出欠も、曲ごとの1st・2ndで分かれます。';
    return backLink() + notices() + '<label>パート<select onchange="R.part=this.value;show()">' + options(parts.map(p => { const n = D.people.filter(m => m.p === p.name && current(m).every(v => !v.trim())).length; return [p.name, p.name + (n ? '（未入力 ' + n + '人）' : '')] }), R.part) + '</select></label>' +
        '<small>' + hint + 'どれか1曲でも入れると、残りの空欄は降り番として扱います。</small>' + (style === '○' && blanks ? '<p>' + button('未入力の ' + blanks + ' 人を全曲「○」にする', 'fillAll()') + '</p>' : '') +
        '<datalist id="words">' + join(words.map(w => '<option value="' + esc(w) + '">')) + '</datalist>' +
        join(list.map(m => '<div class="box"><b>' + esc(m.n) + '</b>' + (style !== '自由入力' && current(m).some(v => v && ![...(style === '○' ? ['○'] : ['1st', '2nd']), '降り番'].includes(v)) ? '<div><small>※は選び直してください</small></div>' : '') + (m.wish ? '<div><small>希望: ' + esc(m.wish) + '</small></div>' : '') + '<div class="cells">' + join(D.songs.map((s, j) => '<label><span' + (twinSong_(s, D.songs) ? ' class="wrap"' : '') + ' title="' + esc(s) + '">' + esc(s) + '</span>' + cell(m, j, style) + '</label>')) + '</div></div>')) +
        '<div class="stick row"><span id="tally">' + tallyText() + '</span><button id="store" class="main" onclick="store()"' + (Object.keys(R.edit).length ? '' : ' disabled') + '>保存する</button></div>'
}
function store() {
    const changes = Object.entries(R.edit).map(([id, v]) => ({ id, was: D.people.find(m => m.id === id).roles, roles: v }));
    if (changes.length) call('saveRoles', { changes }, '乗り番を保存しています…', r => { const part = R.part; enter(r.state); R.part = part; notes = r.notes; window.scrollTo?.(0, 0) })
}
