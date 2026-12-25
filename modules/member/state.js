// 画面の状態と、名簿・回答の読み方
const songs = ['序曲', '組曲', '交響曲'], composers = [], states = ['出席', '遅刻', '早退', '途中参加', '欠席', '未定'];
const work = s => { const c = composers[songs.indexOf(s)]; return c ? c + '：' + s : s };
let D, key, me, view = 'plan', selected, song = '', filter = '', past = false, only = false, dirty = new Map(), busy = false;
const blank = () => ({ s: '', a: '', b: '', n: '', c: {}, v: '' });
const ans = (m, e) => D.answers[m.id + '/' + e.id] || blank(), mine = e => dirty.get(e.id) || ans(me, e);
const role = (m, s) => m.roles[songs.indexOf(s)] || '';
const takes = (m, s) => role(m, s) && role(m, s) !== '降り番';
const options = (list, val) => list.map(x => '<option ' + (val === x ? 'selected' : '') + '>' + esc(x) + '</option>').join('');
// 表示用のパート名。先頭の番号（「1. 」「01_」など）は並び順の目印なので表示しない
const nameP = p => String(p || '').replace(/^\s*[0-9０-９]+\s*(?:[._．。、:：)）\-]\s*|\s+)/, '');
const partOrder = p => { const i = (D.parts || []).indexOf(p); return i < 0 ? 1e9 : i };
// 回答のチップ。色は data-s の値で決まる
const chip = (s, extra) => '<span class="chip" data-s="' + esc(s) + '">' + esc(label(s) + (extra ? ' ' + extra : '')) + '</span>';
const order = ['出席', '代奏', '遅刻', '早退', '途中参加', '一部参加', '時刻未定', '未定', '欠席', '未回答'];
// セクションが対象に入っている練習か。練習の対象ではヴァイオリン・中低弦を「弦」と書く
const calls = (e, g) => !g || e.group.includes(['中低弦', 'ヴァイオリン'].includes(g) ? '弦' : g);
const trial = typeof google === 'undefined';
let layer = '', planLayer = '', names = [], sampleData;
