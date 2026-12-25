// パートマスタ。初期化時の値で、運営がパートタブで名前・並び・セクションを変えられる
// 列: パート名、セクション、打楽器なしの練習で除外（○）
const SECTIONS_ = ['木管', '金管', '打楽器', 'ヴァイオリン', '中低弦'];
// 乗り番の入力方式（パートタブD列）。1st・2nd のパートは、曲ごとの乗り番で出欠の表示を分ける。空欄ならセクションから決める
// STYLES_ は [プルダウンの候補, 処理での呼び名]。候補名を変える前の値（呼び名と同じ）も読む
const STYLE_HEAD_ = '乗り番の入力', STYLES_ = [['管打（自由入力）', '自由入力'], ['Vn（1st or 2nd）', '1st・2nd'], ['中低弦（○）', '○']];
const styleOf_ = (style, section) => STYLES_.find(x => x.includes(String(style || '').trim()))?.[1] || (section === 'ヴァイオリン' ? '1st・2nd' : section === '中低弦' ? '○' : '自由入力');
const styleLabel_ = (style, section) => STYLES_.find(x => x[1] === styleOf_(style, section))[0];
const PART_DEFAULTS_ = [['フルート', '木管', '', '管打（自由入力）'], ['オーボエ', '木管', '', '管打（自由入力）'], ['クラリネット', '木管', '', '管打（自由入力）'], ['ファゴット', '木管', '', '管打（自由入力）'], ['ホルン', '金管', '', '管打（自由入力）'], ['トランペット', '金管', '', '管打（自由入力）'], ['トロンボーン', '金管', '', '管打（自由入力）'], ['チューバ', '金管', '', '管打（自由入力）'], ['打楽器', '打楽器', '○', '管打（自由入力）'], ['鍵盤', '打楽器', '', '管打（自由入力）'], ['ヴァイオリン', 'ヴァイオリン', '', 'Vn（1st or 2nd）'], ['ヴィオラ', '中低弦', '', '中低弦（○）'], ['チェロ', '中低弦', '', '中低弦（○）'], ['コントラバス', '中低弦', '', '中低弦（○）']];
// パート名の照合用。全角半角・空白・大文字小文字と、先頭の番号（「1. 」「01_」など）を無視する
// 番号の後に記号か空白があるときだけ番号とみなす（「1st Violin」の 1 は残す）
const partKey_ = s => String(s || '').normalize('NFKC').replace(/^\s*\d+\s*(?:[._。、:)\-]\s*|\s+)/, '').replace(/\s/g, '').toLowerCase();
const partRows_ = rows => rows.map(([name, section, perc, style]) => ({ name: String(name).trim(), section: String(section).trim(), percOff: String(perc).trim() === '○', style: styleOf_(style, String(section).trim()) }));
function parts_() {
    const sh = book_().getSheetByName('パート');
    if (!sh) throw Error('パートタブがありません。このスプレッドシートは旧版で作られています。新しいスプレッドシートで初期化し直してください');
    const list = partRows_(sh.getDataRange().getDisplayValues().slice(1).filter(r => String(r[0]).trim()));
    if (!list.length) throw Error('パートタブにパートを入力してください');
    const bad = list.find(p => !SECTIONS_.includes(p.section));
    if (bad) throw Error('パートタブ「' + bad.name + '」のセクションを ' + SECTIONS_.join('・') + ' から選んでください');
    const keys = list.map(p => partKey_(p.name)), dup = keys.findIndex((k, i) => keys.indexOf(k) !== i);
    if (dup >= 0) throw Error('パートタブに同じパートが2つあります（「' + list[keys.indexOf(keys[dup])].name + '」と「' + list[dup].name + '」）。番号や空白の違いは同じパートとみなします');
    return list;
}
const partOf_ = (list, s) => list.find(p => partKey_(p.name) === partKey_(s));
// 団員に所属セクション、打楽器除外の有無、1st・2nd で分けるか（split）を付ける（判定はすべてパートタブによる）
function withPart_(list, m) { const p = partOf_(list, m.p); return { ...m, section: p?.section || '', percOff: !!p?.percOff, split: p?.style === '1st・2nd' } }
