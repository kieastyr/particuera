let D, selected = '', layer = '', song = '';
const work = s => work_(s, (D.composers || [])[D.songs.indexOf(s)]);
const role = (m, s) => m.roles[D.songs.indexOf(s)] || '', takes = (m, s) => role(m, s) && role(m, s) !== '降り番';
const ans = (m, e) => D.answers[m.id + '/' + e.id] || { s: '', a: '', b: '' };
const options = (list, val) => list.map(([v, t]) => '<option value="' + esc(v) + '" ' + (val === v ? 'selected' : '') + '>' + esc(t) + '</option>').join('');
// 保存されているテーマカラー。設定画面で試した色は、保存せずに離れると元に戻る
let theme = 'red';
function boot(d) {
    if (d.theme) theme = d.theme; paint(theme);
    if (d.mode === 'setup') return bootSetup(d);
    if (d.mode) return bootPanel(d);
    D = d; $('title').textContent = '曲順検討'; layer = song = ''; notes = []; error = ''; P = { edit: {}, ask: false, sure: false, wrong: '' }; $('brand').textContent = '運営用' + (d.label ? ' ｜ ' + d.label : '') + (d.demo ? ' ・ 体験版（架空データ）' : '');
    selected = (D.events.find(e => e.d >= D.today) || D.events.at(-1) || {}).id || ''; render()
}
// 1st・2nd で分けるパートの絞り込み。曲を選べばその曲、選ばなければ乗り番のある全曲で決める
function side(m) { const on = song ? [song].filter(s => takes(m, s)) : D.songs.filter(s => takes(m, s)), set = [...new Set(on.map(s => sideOf(role(m, s))))]; return set.includes('1st') && set.includes('2nd') ? '両方' : set.length === 1 ? set[0] : '' }
// layer: セクション名。1st・2nd で絞るときは、名前に使われないタブ文字でつなぐ
const inLayer = m => { const [g, k] = layer.split('\t'); return !layer || m.section === g && (!k || m.split && side(m) === k) };
const layers = () => [['', '全体'], ...D.sections.flatMap(g => [[g, g], ...(D.people.some(m => m.section === g && m.split && m.roles.some(sideOf)) ? [['1st', '1st'], ['2nd', '2nd'], ['両方', '曲により1st・2nd']].map(([k, t]) => [g + '\t' + k, '　' + g + ' ' + t]) : [])])];
const backLink = () => D.panel ? '<p>' + button('運営パネルに戻る', 'home()') + '</p>' : '';
function planning(e, list) {
    const t = e.time.match(/(\d{1,2}):(\d\d)\s*[-~〜～–]\s*(\d{1,2}):(\d\d)/);
    if (!t) return '<p>練習の「時間」に開始・終了時刻（例 13:00-17:00）が入ると、時間帯別に表示します。</p>';
    const fmt = n => String(Math.floor(n / 60)).padStart(2, '0') + ':' + String(n % 60).padStart(2, '0');
    let out = '';
    for (let i = +t[1] * 60 + +t[2], end = +t[3] * 60 + +t[4]; i < end && end <= 1440; i += 30) {
        const a = fmt(i), b = fmt(Math.min(end, i + 30)), n = list.filter(m => result(ans(m, e), '', ['', a, b]) === '出席').length;
        out += '<div class="row"><span>' + a + ' – ' + b + '</span><b>' + n + ' / ' + list.length + ' 人</b></div><div class="bar"><div style="width:' + 100 * n / (list.length || 1) + '%"></div></div>'
    }
    return out
}
// 押すと開く欄。開いた状態は、練習を選び直しても保つ。key: 状態を持つ変数の名前
let half = false, sums = false;
const fold = (key, open, title, body) => '<details class="box ' + key + '"' + (open ? ' open' : '') + ' ontoggle="' + key + '=this.open"><summary><b>' + title + '</b></summary>' + body + '</details>';
// 確定した練習の、曲ごとの合計時間
const spell = n => (n >= 60 ? Math.floor(n / 60) + '時間' : '') + (n % 60 || !n ? n % 60 + '分' : '');
function totals() {
    const { events, rows } = D.time, line = (tag, name, n) => '<div class="row"><' + tag + '>' + esc(name) + '</' + tag + '><' + tag + ' class="nowrap">' + spell(n) + '</' + tag + '></div>';
    return fold('sums', sums, '曲ごとの合計時間（確定分）', events ? '<small>詳細確定の練習 ' + events + ' 件の合計です。過去の練習も含みます。</small>' +
        join(D.songs.map(s => { const own = rows.filter(r => r[0] === s).sort((x, y) => y[2] - x[2]); return '<div class="sum">' + line('b', work(s), own.reduce((n, r) => n + r[2], 0)) + join(own.map(r => line('span', r[1] || '（練習形態なし）', r[2]))) + '</div>' })) : '<p>曲の時間割が入った、詳細確定の練習はまだありません。</p>')
}
function render() {
    const e = D.events.find(t => t.id === selected);
    if (!e) { $('app').innerHTML = backLink() + notices() + '<p>詳細未定の練習はありません。練習タブのK列（段階）を「詳細未定」にすると表示します。</p>' + totals(); return }
    const list = D.people.filter(m => inLayer(m) && eligible_(m, e, ans(m, e)) && (!song || takes(m, song)));
    const all = list.map(m => result(ans(m, e), '', null));
    $('app').innerHTML = backLink() + notices() + '<label>練習<select onchange="selected=this.value;P.ask=false;P.wrong=\'\';notes=[];error=\'\';render()">' + options(D.events.map(t => [t.id, day(t) + ' ' + t.title + (changed(t) ? '（未保存）' : '')]), selected) + '</select></label>' +
        '<label>セクション<select onchange="layer=this.value;render()">' + options(layers(), layer) + '</select></label>' +
        '<label>曲（乗り番のある人だけで集計）<select onchange="song=this.value;render()">' + options([['', '全曲・全員'], ...D.songs.map(s => [s, work(s)])], song) + '</select></label>' +
        '<div class="box"><b>' + esc(day(e) + ' ' + e.title) + '</b>　<span class="muted">' + esc(e.time || '時間未定') + '</span><div>対象 ' + list.length + '人　' + join([...new Set(all)].map(s => '<span class="tag">' + esc(label(s)) + ' ' + all.filter(t => t === s).length + '</span>')) + '</div></div>' +
        fold('half', half, '30分ごとの参加見込み', '<small>各枠の全時間に参加できる人数です。時刻未定・未定・未回答は含みません。</small>' + planning(e, list)) + totals() + timetable(e) +
        (D.demo ? '' : '<small>開いた時点の保存済みデータです。最新にするには開き直してください。</small>')
}
