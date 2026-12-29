// 団員画面の移転。MOVED_TO が PAUSE なら回答を止めて準備中と案内し、URLなら新しい団員画面へ案内する
const APP_URL_ = /^https:\/\/script\.google\.com\/(?:macros|a\/macros\/[\w.-]+|a\/[\w.-]+\/macros)\/s\/[\w-]{20,}\/exec$/;
const moved_ = () => (prop_().getProperty('MOVED_TO') || '').trim();
function move_(d) {
    // 複数のアカウントでログインしていると、URLに /u/4 などが入る。ほかの人は開けないので外す
    const to = typeof d?.to === 'string' ? d.to.trim().replace(/\/macros\/u\/\d+\/s\//, '/macros/s/') : null;
    if (to === null) throw Error('操作を確認してください');
    if (to && to !== 'PAUSE') {
        if (!APP_URL_.test(to)) throw Error('新しい団員画面のURLを確認してください。「デプロイ」で表示されるウェブアプリのURL（https://script.google.com/ で始まり /exec で終わるもの）を入力します');
        let own = ''; try { own = ScriptApp.getService().getUrl() || '' } catch (e) { }
        if (own.match(/\/s\/([\w-]+)/)?.[1] === to.match(/\/s\/([\w-]+)/)[1]) throw Error('このスプレッドシートの団員画面のURLです。新しいスプレッドシートの団員画面のURLを入力してください');
    }
    locked_(() => to ? prop_().setProperties({ MOVED_TO: to }, false) : prop_().deleteProperty('MOVED_TO'));
    notify_(!to ? '団員画面を再開しました' : to === 'PAUSE' ? '団員画面を止めました。団員には移転の準備中と表示します' : '前のURLを開いた団員に、新しい団員画面を案内します', 10);
}
// 移転中に doGet が返すページ。URLは保存時と同じ形だけを使う
function movedPage_(to) {
    const url = APP_URL_.test(to) ? to : '';
    const [, main, deep] = THEMES_[theme_()];
    return HtmlService.createHtmlOutput('<div style="max-width:480px;margin:48px auto;padding:0 20px;font:16px/1.8 system-ui,sans-serif;color:#2b1f1e"><h1 style="font-size:20px;color:' + deep + '">' + (url ? '出欠表は新しい場所に移りました' : '出欠表の移転を準備しています') + '</h1>'
        + (url ? '<p><a target="_top" style="display:inline-block;padding:12px 20px;border-radius:10px;background:' + main + ';color:white;text-decoration:none;font-weight:600" href="' + url + '">新しい出欠表を開く</a></p><p>ブックマークやホーム画面に追加している場合は、新しい画面で登録し直してください。</p><p style="font-size:14px;color:#6e5754">「ファイルを開くことができません」と出るときは、上のボタンを長押しして、シークレットウィンドウ（プライベートブラウズ）で開いてください。URLを貼り付けて開く場合は、途中に <b>/u/4</b> のような部分（数字は人によって違います）があれば消します。</p>'
            : '<p>今は回答を受け付けていません。新しい出欠表の案内をお待ちください。</p>') + '</div>');
}
