// ---- 初期設定と設定変更（D.mode が setup のとき）。入力は F に持ち、確認の段で一度に保存する ----
// アプリの版。Code.gs の VERSION_ と比べる
const VERSION = '{{VERSION}}';
// part: 設定変更のうち、一部だけを見せるとき（'form'・'notion'）。stopping: フォームの利用をやめるボタンを1回押したか
let F, part = '', stopping = false, step = 0, notes = [], error = '', busy = '';
const STEPS = ['公演と共通パスワード', '始め方', '曲', '確認'];
function bootSetup(d) {
    D = d; $('brand').textContent = '運営用' + (d.demo ? ' ・ 体験版（保存されません）' : ''); $('title').textContent = d.ready ? '設定の確認・変更' : '初期設定';
    part = ''; stopping = false; step = 0; notes = []; error = ''; fill(d); show()
}
function fill(d) { F = { password: '', title: d.title, theme: themeKey_(d.theme), songs: [...d.songs], composers: [...d.composers], form: d.form, tab: d.tab, cols: { ...d.cols }, sheet: null, source: d.source, from: null, empty: !d.source, calendar: false, notion: { on: false, hasToken: false, url: '', source: '', ...d.notion, token: '', cols: { ...d.notion?.cols }, sheet: null } } }
// path: 'title' や 'songs.0'。入力のたびに F に写すので、描き直しても消えない
const get = path => path.split('.').reduce((o, k) => o[k], F);
function set(path, v) { const [k, i] = path.split('.'); if (i === undefined) F[k] = v; else F[k][i] = v }
const field = (path, name, hint = '', more = '') => '<label>' + name + '<input type="text" autocomplete="off" spellcheck="false" value="' + esc(get(path)) + '" oninput="set(\'' + path + '\',this.value)"' + more + '>' + (hint ? '<small>' + hint + '</small>' : '') + '</label>';
const passwordField = () => field('password', '共通パスワード', D.hasPassword ? '設定済みです。空欄なら今のパスワードのままです。変えると、すぐに新しいものへ切り替わります。' : '8文字以上。団員全員に配るので、ほかで使っているものは避けます。', D.hasPassword ? ' placeholder="変えるときだけ入力"' : '') +
    '<div class="note"><b>共通パスワードでは本人確認ができません。</b>知っている人は、他の団員の名前を選んで出欠を見たり変えたりできます。</div>';
const formField = () => (part === 'form' ? field('form', 'フォームの回答先', '回答が入るスプレッドシートのURLです。フォームの編集画面のURLではありません。') : field('form', 'フォームの回答先（任意）', 'フォームから名簿を取り込むときだけ、回答先スプレッドシートのURLを入れます。後からでも設定できます。')) + '<p>' + button('列を読み込む', 'columns()') + '</p>' + columnFields();
// 読み込んだ見出しから、どの列を名簿に使うかを選ぶ。読み込む前は、保存済みの列だけを見せる
const COLUMNS = [['name', '氏名（必須）'], ['part', 'パート（必須）'], ['kana', 'ふりがな（任意）'], ['wish', '乗り番・持ち替えの希望（任意）']];
function columnFields() {
    if (!F.sheet) return F.cols.name || F.cols.part ? '<small>今の列: ' + COLUMNS.filter(([k]) => F.cols[k]).map(([k, t]) => t.replace(/（.*/, '') + '＝' + esc(F.cols[k])).join('、') + '</small>' : '';
    const pick = (value, list, action) => '<select onchange="' + action + '">' + options(list, value) + '</select></label>';
    return '<div class="box"><label>タブ' + pick(F.tab, F.sheet.tabs.map(t => [t, t]), 'F.tab=this.value;columns()') +
        COLUMNS.map(([k, t]) => '<label>' + t + pick(F.cols[k], [['', k === 'name' || k === 'part' ? '選んでください' : '使わない'], ...F.sheet.columns.map(c => [c, c])], "set('cols." + k + "',this.value)")).join('') +
        '<small>ふりがなを使わないと、名簿ではパートごとに登録した順に並びます。</small></div>'
}
// フォームの設定画面。自動取り込みの切り替えは、保存した回答先に対して行うので、保存してから出す
function formPart() {
    return formField() + notices() + (F.sheet ? saveRow('sync', 'フォームの回答を確認しています…') : '') + (D.form ? '<h2>自動取り込み</h2><div class="box menu"><small>' + (D.auto ? '今は、フォームが送信されるたびにエントリーへ追加しています。' : 'フォームが送信されるたびに、エントリーへ自動で追加できます。') + '団員への反映は、これまでどおり手で行います。</small>' +
        button(D.auto ? '自動取り込みを解除する' : 'フォーム送信時に自動で取り込む', 'toggleAuto()') + '</div><h2>連携をやめる</h2><div class="box menu"><small>回答先の設定を消し、自動取り込みも解除します。取り込んだエントリーと団員は残ります。</small>' + button(stopping ? 'もう一度押すと、連携をやめます' : 'フォームとの連携をやめる', 'stopForm()') + '</div>' : '')
}
function toggleAuto() { call(D.auto ? 'autoOff' : 'autoOn', {}, D.auto ? '解除しています…' : '設定しています…', r => { D.auto = r.state.auto; notes = r.notes }); window.scrollTo?.(0, 0) }
function stopForm() {
    if (!stopping) { stopping = true; return show() }
    F.form = ''; stopping = false; save()
}
// 列を選べるようになってから出す保存ボタン。取り込まずに保存だけもできる
const saveRow = (action, text) => '<div class="row">' + button('保存して取り込む', "saveImport('" + action + "','" + text + "')", true) + button('保存する', 'save()') + '</div>';
function saveImport(action, text) {
    call('save', values(), '保存しています…', saved => {
        D = { ...D, ...saved.state }; fill(D);
        call(action, {}, text, r => { enter(r.state); notes = ['設定を保存しました', ...saved.notes, ...r.notes] }, () => { error = '設定は保存しましたが、取り込めませんでした。' + error })
    })
}
// 見出しの文字から列を推測する。選び直せるので、当てはまらなければ空のままにする
function guess(k, list) {
    const kana = /ふりがな|フリガナ|かな|カナ/;
    return { name: list.find(c => /氏名|名前/.test(c) && (!kana.test(c) || /漢字/.test(c))), part: list.find(c => /パート|楽器/.test(c)), kana: list.find(c => kana.test(c) && !/漢字/.test(c)) }[k] || ''
}
function columns() {
    if (!F.form.trim()) { error = 'フォームの回答先のURLを入力してください'; return show() }
    call('columns', { form: F.form, tab: F.tab }, 'フォームの列を読み込んでいます…', r => {
        F.sheet = r; F.tab = r.tab;
        // 推測するのは、選んだ列が1つもないときだけ。「使わない」にした項目を、読み込み直しで選び直さない
        const first = !COLUMNS.some(([k]) => r.columns.includes(F.cols[k]));
        for (const [k] of COLUMNS) if (!r.columns.includes(F.cols[k])) F.cols[k] = first ? guess(k, r.columns) : ''
    })
}
// Notion 連携。列はデータベースから読み込んで選ぶ。シークレットは画面に戻ってこないので、変えるときだけ入れる
const NOTION_COLUMNS = [['title', '名称（任意）'], ['date', '日付（必須）'], ['time', '時間（任意）'], ['place', '会場（任意）'], ['teacher', '練習形態（任意）'], ['url', 'アクセスのURL（任意）']];
function notionFields() {
    const n = F.notion, pick = (value, list, action) => '<select onchange="' + action + '">' + options(list, value) + '</select></label>';
    return '<label><input type="checkbox"' + (n.on ? ' checked' : '') + ' onchange="F.notion.on=this.checked;show()">Notion から練習予定を取り込む</label>' + (!n.on ? '<small>練習予定を Notion のデータベースで管理しているときだけ使います。Notion には書き込みません。</small>' :
        '<small>先に Notion で内部インテグレーションを作り、練習予定のデータベースの「接続」に追加します。会場などを別のデータベースから引いているときは、そのデータベースにも追加します。</small>' +
        '<label>シークレット<input type="password" autocomplete="off" spellcheck="false" value="' + esc(n.token) + '" oninput="F.notion.token=this.value"' + (n.hasToken ? ' placeholder="変えるときだけ入力"' : '') + '><small>' + (n.hasToken ? '設定済みです。空欄なら今のもののままです。' : 'インテグレーションの画面に出る「内部インテグレーションシークレット」です。') + '</small></label>' +
        field('notion.url', 'データベースのURL', '練習予定のデータベースをページとして開いたときのURLです。') + '<p>' + button('列を読み込む', 'notionColumns()') + '</p>' +
        (n.sheet ? '<div class="box">' + (n.sheet.sources.length > 1 ? '<label>データソース' + pick(n.source, n.sheet.sources.map(s => [s.id, s.name]), 'F.notion.source=this.value;notionColumns()') : '') +
            NOTION_COLUMNS.map(([k, t]) => '<label>' + t + pick(n.cols[k] || '', [['', k === 'title' ? '自動で付ける（練習-01 など）' : k === 'date' ? '選んでください' : '使わない'], ...n.sheet.columns.map(c => [c.name, c.name])], 'F.notion.cols.' + k + '=this.value')).join('') +
            '<small>使わない項目は、取り込んでも練習タブの今の値を変えません。名称が空の練習には「練習-01」のような番号を付けます。会場の文字に地図のリンクを付けているときは、「アクセスのURL」に会場と同じ列を選べます。</small></div>' :
            n.hasToken && n.url + n.source ? '<small>今の列: ' + NOTION_COLUMNS.filter(([k]) => n.cols[k]).map(([k, t]) => t.replace(/（.*/, '') + '＝' + esc(n.cols[k])).join('、') + '</small>' : ''))
}
// 保存ボタンは、列を選べるようになってから出す。連携をやめるときは、使っている場合だけ出す
// 取り込むと日時の変わった練習が「開催未定」に戻るので、保存だけのボタンも残す
function notionSave() {
    if (!F.notion.on) return D.notion?.on ? '<p>' + button('保存する', 'save()', true) + '</p>' : '';
    return F.notion.sheet ? saveRow('notion', 'Notion から取り込んでいます…') : ''
}
function notionColumns() {
    const n = F.notion;
    call('notionColumns', { token: n.token, url: n.url, source: n.source }, 'Notion の列を読み込んでいます…', r => {
        n.sheet = r; n.source = r.source;
        // 列は推測しない。「使わない」にした項目に、別の列が選ばれてしまうため。なくなった列は、使っている連携のときだけ知らせる
        const lost = NOTION_COLUMNS.filter(([k]) => n.cols[k] && !r.columns.some(c => c.name === n.cols[k]));
        if (n.on && D.notion?.on && lost.length) notes = ['Notion に' + lost.map(([k]) => '「' + n.cols[k] + '」').join('') + 'の列がありません。' + lost.map(([, t]) => t.replace(/（.*/, '')).join('・') + 'の列を選び直してください'];
        for (const [k] of lost) n.cols[k] = ''
    })
}
const composerFields = () => [0, 1, 2].map(i => (D.ready || !F.empty) && !F.songs[i] ? '' : D.ready || !F.empty ? field('composers.' + i, '「' + esc(F.songs[i]) + '」の作曲者（任意）') :
    '<div class="box">' + field('songs.' + i, '曲' + (i + 1) + ' の曲名' + (i ? '（任意）' : ''), i ? '' : '正式名称でなくてもかまいません。団員が区別できる短い名前にすると、スマートフォンで見やすくなります。<br>例: 「ニュルンベルクのマイスタージンガー」第1幕への前奏曲 → マイスタージンガー、あるいはマイジン') + field('composers.' + i, '作曲者（任意）') + '</div>').join('');
const notices = () => (error ? '<p class="error" role="alert">' + esc(error) + '</p>' : '') + notes.map(n => '<p class="note">' + esc(n) + '</p>').join('');
const button = (text, action, main) => '<button' + (main ? ' class="main"' : '') + ' onclick="' + action + '">' + text + '</button>';
function show() {
    $('app').inert = !!busy;
    if (!busy && !D.mode) return render();
    if (!busy && D.mode === 'panel') return $('app').innerHTML = panel();
    if (!busy && D.mode === 'roles') return $('app').innerHTML = roles();
    $('app').innerHTML = busy ? '<p role="status">' + esc(busy) + '</p>' : D.block ? '<p class="error" role="alert">' + esc(D.block) + '</p>' : D.created ? created() : D.ready ? editing() : wizard()
}
// 同じ曲名があるとき、管理表での書き方を知らせる
function twinNote() {
    const t = songKeys_(F.songs, F.composers).keys.filter((s, i, a) => twinSong_(s, a));
    return t.length ? '<p class="note">同じ曲名があるので、タブの見出しと時間割には' + t.map(s => '「' + esc(s) + '」').join('') + 'と書きます。</p>' : ''
}
function wizard() {
    const back = step ? button('戻る', 'move(-1)') : '<span></span>';
    const body = [
        () => field('title', '団体名・公演名（任意）', '団員画面のロゴの下に出ます。例: ○○交響楽団 第10回定期演奏会') + passwordField(),
        () => '<fieldset><label><input type="radio" name="from"' + (F.empty ? ' checked' : '') + ' onchange="F.empty=true;show()">新しく始める</label><label><input type="radio" name="from"' + (F.empty ? '' : ' checked') + ' onchange="F.empty=false;show()">前のスプレッドシートから引き継ぐ</label></fieldset>' +
            (F.empty ? '' : field('source', '前のスプレッドシートのURL', 'PartiCuera で作った同じ版のスプレッドシートから、名簿・乗り番・練習・出欠・パートと、団体名やフォームなどの設定を写します。元の表は変えません。') + '<small>先に、前のスプレッドシートの「運営パネル」→「新しいスプレッドシートへの移転」で団員画面を止めておくと、写した後に前の画面へ回答が入るのを防げます。</small>') + formField() + (F.empty ? '<label><input type="checkbox"' + (F.calendar ? ' checked' : '') + ' onchange="F.calendar=this.checked">練習予定用の Google カレンダーを作る（任意）<small style="display:block">このアカウントに新しいカレンダーを作り、練習予定を書き出せるようにします。団員に見せる設定は後で行います。後からでも作れます。</small></label>' : ''),
        () => (F.empty ? '<p class="note"><b>曲名は、初期設定が終わった後は変えられません。</b>名簿と出欠を結び付ける名前になるので、確定してから進みます。</p>' : '<small>曲名は、前のスプレッドシートのものをそのまま使います。</small>') + composerFields(),
        () => '<dl>' + [['団体名・公演名', F.title.trim() || 'なし'], ['共通パスワード', F.password || '設定済みのものを使う'], ['曲', F.songs.map((s, i) => s.trim() && (F.composers[i].trim() ? F.composers[i].trim() + '：' : '') + s.trim()).filter(Boolean).join('\n')], ['始め方', F.empty ? '新しく始める' : '前のスプレッドシートから引き継ぐ' + (F.from ? '\n' + carried() + '\n' : '') + F.source.trim()], ...(F.empty ? [['Google カレンダー', F.calendar ? '新しく作る' : '作らない']] : []), ['フォームの回答先', F.form.trim() || 'なし'], ...(F.form.trim() ? [['フォームの列', COLUMNS.filter(([k]) => F.cols[k]).map(([k, t]) => t.replace(/（.*/, '') + '＝' + F.cols[k]).join('\n')]] : [])]
            .map(([k, v]) => '<dt>' + k + '</dt><dd style="white-space:pre-line">' + esc(v) + '</dd>').join('') + '</dl>' + twinNote() + '<p>この内容を保存し、このスプレッドシートに6つのタブを作ります。</p>'
    ][step]();
    return '<small>' + (step + 1) + ' / ' + STEPS.length + '</small><h2>' + STEPS[step] + '</h2>' + body + notices() + '<div class="row">' + back + (step < 3 ? button('次へ', 'move(1)', true) : button('タブを作る', 'create()', true)) + '</div>'
}
// 次へ進む前の確認。最終的な確認はサーバーが行う
function missing() {
    if (step === 0) return F.password !== F.password.trim() ? '共通パスワードの前後の空白を消してください' : !F.password && !D.hasPassword ? '共通パスワードを入力してください' : F.password && F.password.length < 8 ? '共通パスワードは 8 文字以上にしてください' : '';
    if (step === 2) {
        const used = F.songs.map(s => s.trim()).filter(Boolean), { wrong } = songKeys_(F.songs, F.composers), lone = F.composers.findIndex((c, i) => c.trim() && !F.songs[i].trim());
        return !used.length ? '曲名を1曲以上入力してください' : wrong ? wrong : lone >= 0 ? '曲' + (lone + 1) + ' の曲名を入力するか、作曲者を消してください' : '';
    }
    return step !== 1 ? '' : !F.empty && !F.source.trim() ? '前のスプレッドシートのURLを入力してください' : F.form.trim() && !(F.cols.name && F.cols.part) ? '「列を読み込む」を押して、氏名とパートの列を選んでください' : ''
}
const carried = () => { const c = F.from.counts; return '団員 ' + c.members + ' 人、練習 ' + c.events + ' 件、出欠の記録 ' + c.answers + ' 件、エントリー ' + c.entries + ' 件' };
function move(n) {
    error = n > 0 ? missing() : ''; notes = [];
    // 引き継ぐときは、先へ進む前に元の表を読み、曲名と件数を受け取る
    if (!error && n > 0 && step === 1 && !F.empty) return call('source', { source: F.source }, '前のスプレッドシートを読み込んでいます…', r => {
        const k = r.settings, first = F.loaded !== F.source.trim();
        F.from = r; F.loaded = F.source.trim(); F.songs = r.songs.map(x => x.trim()); step = 2;
        // 控えの値は、初めて読んだときに空欄だけへ入れる。後から直したり消したりした値は戻さない
        if (k && first) {
            if (!F.title.trim()) F.title = k.title;
            F.composers = F.composers.map((c, i) => c.trim() ? c : k.composers[i]);
            if (!F.form.trim() && k.form) Object.assign(F, { form: k.form, tab: k.tab, cols: { ...k.cols }, sheet: null });
        }
        F.composers = F.composers.map((c, i) => F.songs[i] ? c : '');
        notes = [carried() + 'を引き継ぎます。', k ? '団体名・作曲者・フォーム' + (k.calendar ? '・カレンダー' : '') + 'の設定も引き継ぎます。Notion の設定は、後で入れ直してください。' : '前のスプレッドシートに設定の控えがないため、団体名・フォームなどの設定は入れ直してください。', ...(r.skipped ? ['ID がない行など、' + r.skipped + ' 行は引き継ぎません。必要なら、前のスプレッドシートのA列を入れてから読み込み直してください'] : [])]
    });
    if (!error) step += n; show()
}
// 選ぶとすぐこの画面の色が変わる
const themeField = () => '<fieldset><legend>テーマカラー</legend><div class="themes">' + Object.entries(THEMES_).map(([k, [name]]) => '<label><input type="radio" name="theme" value="' + k + '"' + (F.theme === k ? ' checked' : '') + ' onchange="set(\'theme\',this.value);paint(this.value)"><i data-theme="' + k + '"></i>' + name + '</label>').join('') + '</div><small>選ぶとこの画面で試せます。保存すると、団員画面は次に開いたときから変わります。欠席やエラーの赤は、どの色でも変わりません。</small></fieldset>';
function editing() {
    if (part === 'form') return backLink() + formPart();
    if (part === 'notion') return backLink() + notionFields() + notices() + notionSave();
    return backLink() + field('title', '団体名・公演名（任意）', '団員画面のロゴの下に出ます。') + themeField() + passwordField() + '<h2>曲</h2><small>曲名は変えられません。作曲者は表示だけに使うので、いつでも変えられます。' + (F.songs.some(s => twinSong_(s, F.songs)) ? '同じ曲名を区別するために添えた（　）の中の作曲者は、曲名の一部なので変わりません。' : '') + '</small>' + composerFields() +
        notices() + '<p>' + button('保存する', 'save()', true) + '</p>'
}
function created() {
    // メニューの切り替わりは再読み込みまで待つことがあるので、ここから直接パネルを開けるようにする
    const open = '<p>' + button('運営パネルを開く', "openView('panel')", true) + '</p><p class="note">メニューが「初期設定」だけのままなら、このスプレッドシートを再読み込みすると「運営パネル」が出ます。</p>';
    const last = '<li>最後に、このスプレッドシートを再読み込みします。この画面は閉じます。ふだんの操作は、メニューの「運営パネル」から行います';
    if (!F.empty) return '<h2>タブができました</h2>' + notices() + '<p>この画面を開いたまま、次の順に進めます。</p><ol><li>団員・練習・履歴のタブに、前のスプレッドシートの内容が入っていることを確かめます</li><li>Notion 連携とフォームの自動取り込みを使っていた場合は、もう一度設定します</li><li>このスプレッドシートの Apps Script の「デプロイ」で団員画面を公開し、URLをコピーします</li><li>前のスプレッドシートの「運営パネル」→「新しいスプレッドシートへの移転」に、そのURLを入れます。前のURLを開いた団員に、新しい画面を案内します。この項目がない版（0.4.0 まで）では、前の Apps Script でデプロイをアーカイブします</li><li>新しいURLを団員にも知らせます</li>' + last + '</li></ol>' + open;
    return '<h2>タブができました</h2>' + notices() + '<p>この画面を開いたまま、次の順に進めます。</p><ol><li>「パート」タブを、団体で使うパート名に合わせます</li><li>名簿と乗り番を入れます</li><li>練習予定を入れます。Notion で管理している場合は、運営パネルの「外部連携」で設定すると取り込めます</li><li>Apps Script の「デプロイ」で団員画面を公開します</li>' + last + '。乗り番は「運営パネル」からも入力できます</li></ol>' + open + '<p><small>詳しい手順は、導入ガイドの手順4以降にあります。途中で閉じても、作ったタブはそのまま残ります。</small></p>'
}
const values = () => ({ ...F, sheet: undefined, from: undefined, loaded: undefined, source: F.empty ? '' : F.source, notion: D.ready ? { on: F.notion.on, token: F.notion.token, url: F.notion.url, source: F.notion.source, cols: F.notion.cols } : undefined });
function save() { call('save', values(), '保存しています…', r => { D = { ...D, ...r.state }; if (r.state.theme) theme = r.state.theme; notes = ['保存しました', ...r.notes]; fill(D) }) }
// 保存と作成は別の呼び出しにする（曲名は呼び出しの始めに読み込まれるため）
function create() {
    call('save', values(), '設定を保存しています…', saved => {
        D = { ...D, ...saved.state };
        call('initialize', { empty: F.empty, calendar: F.empty && F.calendar }, 'タブを作っています… 1分ほどかかることがあります。', r => { D = { ...D, ...r.state, created: true }; notes = [...saved.notes, ...r.notes] })
    })
}
// fail: 失敗したときに、error を書き足すなどの追加の処理
function call(action, data, text, done, fail) {
    busy = text; error = ''; notes = []; show();
    const ok = r => { busy = ''; done(r); show() }, ng = e => { busy = ''; error = String(e?.message || e).replace(/^(?:Error|エラー): /, ''); fail?.(); show() };
    if (D.demo && !SETUP.includes(action)) return setTimeout(() => ok(demoReply(action, data)), 300);
    if (D.demo && action === 'source') return setTimeout(() => ok({ songs: ['序曲', '組曲', ''], skipped: 0, counts: { members: 30, events: 9, answers: 180, entries: 32 }, settings: { title: '架空フィルハーモニー', composers: ['シュルト', 'ラムース', ''], form: '', tab: '', cols: { name: '', part: '', kana: '', wish: '' }, calendar: true } }), 300);
    if (D.demo) return setTimeout(() => ok(action === 'columns' ? { tabs: ['フォームの回答 1'], tab: 'フォームの回答 1', columns: ['タイムスタンプ', '氏名（漢字）', '氏名（ふりがな）', '希望パート', 'ご意見'] } : { state: action === 'save' ? { title: F.title.trim(), theme: F.theme, composers: F.composers, form: F.form, tab: F.tab, cols: F.cols, source: F.source, hasPassword: true, notion: { ...F.notion, sheet: null, token: '', hasToken: F.notion.hasToken || !!F.notion.token }, ...(D.ready ? {} : { songs: F.songs.map(s => s.trim()) }) } : { ready: true }, notes: [] }), 400);
    google.script.run.withSuccessHandler(ok).withFailureHandler(ng).admin(D.token, action, data)
}
const SETUP = ['columns', 'source', 'save', 'initialize'];
