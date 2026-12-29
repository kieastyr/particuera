// 団員画面と運営画面の共通部品
const $ = s => document.getElementById(s), esc = s => String(s ?? '').replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';'), join = a => a.join('');
// 保存値「途中参加」は旧データとの互換のため変えず、表示だけを言い換える
const label = s => s === '途中参加' ? '遅刻かつ早退' : s;
const day = e => e.d.slice(5).replace('-', '/') + '(' + '日月火水木金土'[new Date(e.d + 'T12:00:00').getDay()] + ')';
// テーマカラーを画面に当てる
const paint = t => document.documentElement?.setAttribute('data-theme', themeKey_(t));
// 1st・2nd で分けるパート（m.split）の区分。乗り番の書き方の違いは吸収し、読めないものは空にする
const sideOf = v => { const t = String(v || '').normalize('NFKC').toLowerCase().replace(/[\s.]/g, ''); return /^(?:vn|violin)?1(?:st)?(?:vn|violin)?$/.test(t) ? '1st' : /^(?:vn|violin)?2(?:nd)?(?:vn|violin)?$/.test(t) ? '2nd' : '' };
// その曲・その時間帯での出欠。s: 曲（空なら練習全体）、slot: [曲, 開始, 終了]（なければ時刻を見ない）
function result(x, s, slot) {
    if (s && x.c[s]) return x.c[s];
    if (!slot || !['遅刻', '早退', '途中参加'].includes(x.s)) return x.s || '未回答';
    const [, start, end] = slot;
    if (x.a && x.a >= end || x.b && x.b <= start) return '欠席';
    if (x.s !== '早退' && !x.a || x.s !== '遅刻' && !x.b) return '時刻未定';
    return x.a && x.a > start || x.b && x.b < end ? '一部参加' : '出席'
}
