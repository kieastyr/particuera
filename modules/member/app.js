function ready(d) {
    $('top').className = 'in'; $('tabs').hidden = false; $('foot').hidden = view !== 'mine';
    if (d.songs) songs.splice(0, songs.length, ...d.songs);
    composers.splice(0, composers.length, ...(d.composers || []));
    $('brand').textContent = d.label || 'DEMO';
    // 練習予定は自分のセクションから見せる。保存後の再表示では、選び直したセクションを保つ
    const first = !D; D = d; me = D.people.find(m => m.id === D.my); if (first) planLayer = D.sections.includes(me.section) ? me.section : '';
    $('who').textContent = nameP(me.p) + '　' + me.n + (typeof google === 'undefined' ? '　｜ 体験版・架空データ' : ''); $('who').innerHTML += ' <button class="logout" onclick="logout()">ログアウト</button>'; render()
}
// 全体の出欠は、他のタブから開くたびに直近（今日以降で最も近い）の練習から見せる
function switchTo(v) { if (!D || busy) return; if (v === 'all' && view !== 'all') selected = undefined; view = v; $('foot').hidden = view !== 'mine'; render(); window.scrollTo(0, 0) }
// 練習予定から、その練習の全体の出欠を開く。見ていたセクションのまま、曲と絞り込みは解除する
function openAll(id) { if (busy) return; switchTo('all'); layer = planLayer; go(id); render() }
function status(t) {
    $('msg').textContent = t || (dirty.size ? dirty.size + '件の変更あり' : '変更なし'); $('save').disabled = !dirty.size || busy; $('undo').hidden = !dirty.size || busy;
    const n = D ? unanswered().length : 0; $('left').hidden = !n; $('left').textContent = n; $('left').title = '未回答 ' + n + '件';
    if (!D || view !== 'mine' || !$('count')) return;
    const all = D.events.filter(e => e.d >= D.today && relevant(e)).length;
    $('count').textContent = '未回答 ' + n + ' / ' + all + '件'; $('done').style.width = 100 * (1 - n / (all || 1)) + '%'
}
// 保存前の変更だけを捨てて、最後に保存した回答に戻す
function undo() {
    if (busy || !dirty.size || !confirm('保存していない ' + dirty.size + ' 件の変更を取り消しますか？')) return;
    dirty.clear(); render(); status('変更を取り消しました')
}
function render() {
    document.querySelectorAll('nav button').forEach(b => b.className = b.dataset.v === view ? 'on' : '');
    $('app').innerHTML = view === 'plan' ? calendar() : view === 'all' ? overview() : personal(); status()
}
