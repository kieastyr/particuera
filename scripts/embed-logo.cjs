// assets/logo の画像を src/*.html に data URI として埋め込む。
// GAS の画面と体験版はどちらも1ファイルで動かすため、画像を別ファイルとして参照しない。
// ロゴを差し替えたら、リポジトリ直下で node scripts/embed-logo.cjs を実行する。
const fs=require('fs');
const uri=f=>'data:image/png;base64,'+fs.readFileSync(f).toString('base64');
const logo=uri('assets/logo/web/particuera_logo_color_480.png'),icon=uri('assets/logo/particuera_icon_navy_32.png');
for(const f of ['src/Index.html','src/Admin.html']){
 const before=fs.readFileSync(f,'utf8');
 const after=before
  // 属性の間の空白・改行は問わない（エディタの自動整形で改行されても埋め込める）
  .replace(/(<img\s+id="logo"\s+alt="PartiCuera"\s+src=")[^"]*(")/,'$1'+logo+'$2')
  .replace(/(<link\s+rel="icon"\s+href=")[^"]*(")/,'$1'+icon+'$2');
 if(!after.includes(logo)||!after.includes(icon))throw Error(f+' にロゴの差し込み位置がありません');
 fs.writeFileSync(f,after);
 console.log(f,before===after?'変更なし':'更新',Math.round(after.length/1024)+'KB');
}
