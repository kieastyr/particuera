// 再読み込みはせず、画面の状態を消してログイン画面に戻す
// （GASのWebアプリでは ページの再読み込みは内側の枠だけを読み直すため、真っ白になる）
function logout() {
    if (dirty.size && !confirm('保存していない変更があります。破棄してログアウトしますか？')) return;
    D = me = key = selected = undefined; view = 'plan'; song = filter = layer = planLayer = ''; past = only = busy = false; dirty = new Map();
    remember('');
    $('tabs').hidden = $('foot').hidden = true; $('who').innerHTML = ''; $('brand').textContent = ''; $('top').className = '';
    login(); window.scrollTo(0, 0);
}
function login() {
    if (trial) $('brand').textContent = 'DEMO';
    // 体験版では、すぐ始められるボタンと試せることを先に見せ、本番と同じログイン欄はパスワードを入れた状態で下に置く
    if (trial) sampleData = sampleData || demo();
    const when = id => { const e = sampleData.events.find(t => t.id === id); return day(e) + 'の' + e.title };
    const intro = !trial ? '' : '<article><h2>PartiCuera を体験する</h2><p>オーケストラの練習予定・出欠・乗り番をまとめるアプリです。架空の楽団の団員「青山 澪」（コントラバス）になって試せます。</p><ol><li><b>出欠を答える</b><br>「自分の出欠」で、' + when('e1') + ' に遅刻と到着時刻を入れて保存する</li><li><b>代奏を引き受ける</b><br>' + when('e4') + ' で、降り番の「組曲」を代奏に変えて保存する</li><li><b>集まり具合を見る</b><br>「全体の出欠」で、セクションや曲ごとの人数と代奏を確かめる</li><li><b>これまでの練習を振り返る</b><br>「自分の出欠」の下の「過去の予定を表示」や、「全体の出欠」の「‹」で過去の練習を見る</li></ol><button class="active wide" onclick="tryout()">体験を始める</button><p class="muted">登録も通信もありません。回答はこの画面の中だけに残り、再読み込みすると元に戻ります。</p></article>';
    $('app').innerHTML = intro + '<article><h2>' + (trial ? '別の団員になって試す' : '団員ログイン') + '</h2><form onsubmit="enter();return false"><label for="pw">共通パスワード</label><div class="pw"><input type="password" autocomplete="' + (trial ? 'off" value="cue' : 'current-password') + '" required id="pw"><button type="button" id="eye" aria-label="パスワードを表示" aria-pressed="false" onclick="peek()">' + eye(false) + '</button></div><button class="active" id="go">氏名選択へ</button></form>' + (trial ? '<p class="muted">本番と同じログイン画面です。体験版のパスワード <b>cue</b> は入力してあります。保存した回答は、別の団員で入り直しても残ります。</p>' : '') + '<p id="err" role="alert" class="warn"></p></article>';
}
// 体験版: パスワードと氏名の選択を省いて始める
function tryout() { names = sampleData.people; key = { pass: 'cue', id: 'p0' }; ready({ ...sampleData, my: 'p0' }); window.scrollTo(0, 0) }
// 目のマーク。押すと入力中のパスワードを表示し、もう一度押すと隠す
function eye(open) { return '<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>' + (open ? '' : '<path d="M4 4l16 16"/>') + '</svg>' }
function peek() { const i = $('pw'), b = $('eye'), show = i.type === 'password'; i.type = show ? 'text' : 'password'; b.setAttribute('aria-pressed', String(show)); b.setAttribute('aria-label', show ? 'パスワードを隠す' : 'パスワードを表示'); b.innerHTML = eye(show); i.focus() }
// サーバーは最初にパスワードを確かめる。それ以外のエラーは、パスワードが合った後の原因なのでそのまま見せる
function loginError(e) {
    const m = String(e && e.message || '').replace(/^(?:Exception|Error):\s*/, '');
    if (!m || /共通パスワード/.test(m)) return '共通パスワードを確認してください';
    return '読み込めませんでした: ' + m + '（運営にお知らせください）';
}
// 前回の氏名を、この端末だけに覚える。保存するのは団員IDだけで、パスワードと氏名は保存しない。ログアウトで消す
// 端末やブラウザの設定で保存できないときは、何も覚えずに続ける。体験版では使わない
function remember(id) { if (trial) return; try { if (id) localStorage.setItem('particuera.member', id); else localStorage.removeItem('particuera.member') } catch (e) { } }
function recall() { if (trial) return ''; try { return localStorage.getItem('particuera.member') || '' } catch (e) { return '' } }
// 通信中はボタンの文字を変え、画面全体を操作できなくして二度押しを防ぐ
function wait(text) { const b = $('go'), old = b.textContent; busy = true; $('err').textContent = ''; $('app').inert = true; b.disabled = true; b.textContent = text; return () => { busy = false; $('app').inert = false; b.disabled = false; b.textContent = old } }
function enter() {
    if (busy) return;
    key = { pass: $('pw').value };
    const next = a => { names = a; pick('') };
    if (trial) { if (key.pass !== 'cue') $('err').textContent = 'パスワードが違います'; else next(sampleData.people) }
    else { const end = wait('確認しています…'); google.script.run.withSuccessHandler(a => { end(); next(a) }).withFailureHandler(e => { end(); $('err').textContent = loginError(e) }).roster(key.pass) }
}
function pick(group) {
    const last = recall(), known = names.some(m => m.id === last && (!group || m.section === group));
    $('app').innerHTML = '<article><h2>ご自分の名前を選択</h2><label>セクション<select onchange="pick(this.value)"><option value="">すべて</option>' + options([...new Set(names.map(m => m.section).filter(Boolean))], group) + '</select></label><label>氏名<select id="member"><option value="">選択してください</option>' + join(names.filter(m => !group || m.section === group).map(m => '<option value="' + esc(m.id) + '"' + (m.id === last ? ' selected' : '') + '>' + esc(names.filter(x => x.n === m.n).length > 1 ? m.n + '（' + nameP(m.p) + '）' : m.n) + '</option>')) + '</select></label>' + (known ? '<p class="muted">前回の氏名を選んであります。違う場合は選び直してください。</p>' : '') + '<button class="active" id="go" onclick="start()">出欠表を開く</button><p class="warn" id="err"></p></article>'
}
function start() {
    if (busy) return;
    key.id = $('member').value; if (!key.id) { $('err').textContent = '氏名を選択してください'; return }
    if (trial) ready({ ...sampleData, my: key.id });
    else { const end = wait('出欠表を読み込んでいます…'); google.script.run.withSuccessHandler(d => { end(); remember(key.id); ready(d) }).withFailureHandler(e => { end(); $('err').textContent = e.message }).loadData(key) }
}
