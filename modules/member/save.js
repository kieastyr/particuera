function fail(err) { busy = false; $('app').inert = false; if (!D) $('app').textContent = '接続を確認してください。'; status(err.message || String(err)) }
function save() {
    if (busy) return;
    if (Array.from(dirty.values()).some(x => !x.s)) return status('練習全体の出欠も選んでください');
    const bad = D.events.find(e => dirty.has(e.id) && [dirty.get(e.id).a, dirty.get(e.id).b].some(t => outside(e, t)));
    if (bad) return status(day(bad) + 'の時刻が練習時間外です');
    if (!confirm(nameP(me.p) + '　' + me.n + ' さんの出欠を ' + dirty.size + ' 件保存しますか？')) return;
    const batch = Array.from(dirty, ([id, x]) => { const e = D.events.find(t => t.id === id); return { ...x, id, revision: JSON.stringify([e.d, e.time, e.phase, e.slots, me.roles]) } });
    if (batch.some(x => !x.s || x.a && x.b && x.a >= x.b)) return status('出欠と到着・退出時刻を確認してください');
    busy = true; $('app').inert = true; status('保存中…');
    const done = d => { busy = false; $('app').inert = false; dirty.clear(); ready(d); status('保存しました') };
    if (typeof google === 'undefined') { batch.forEach(x => { const e = D.events.find(t => t.id === x.id); D.answers[D.my + '/' + x.id] = { ...x, late: e.limit && D.today > e.limit ? '期限後' : '' } }); done(D) }
    else google.script.run.withSuccessHandler(done).withFailureHandler(fail).saveData(key, batch)
}
window.onbeforeunload = e => { if (dirty.size) { e.preventDefault(); e.returnValue = '' } };
