// modules/ のファイルから、Apps Script に貼り付ける src/ の3ファイルを組み立てる。
//   node scripts/build.cjs          src/ を書き直す
//   node scripts/build.cjs --check  src/ が modules/ と一致するかだけを確かめる
// GAS の画面と体験版はどちらも1ファイルで動かすため、ロゴも data URI として埋め込む。
const fs=require('fs'),path=require('path'),root=path.join(__dirname,'..');
const read=f=>fs.readFileSync(path.join(root,f),'utf8'),uri=f=>'data:image/png;base64,'+fs.readFileSync(path.join(root,f)).toString('base64');
// つなぐ順。起動時に値を決める const があるため、config・start など順番に意味があるものがある
const SERVER=['config','sheets','ids','parts','members','upgrade','menu','panel','roles','planner','slots','settings','move','setup','entries','attendance','calendar','notion'].map(f=>'server/'+f+'.gs');
const MEMBER=['state','app','event','answer','plan','personal','overview','save','login','demo','start'].map(f=>'member/'+f+'.js');
const ADMIN=['planner','slots','setup','panel','demo'].map(f=>'admin/'+f+'.js');
const RULES='shared/rules.js',SCREEN='shared/screen.js',THEME='shared/theme.css',NOTE='modules/ から組み立てたファイル。直すときは modules/ を編集し、node scripts/build.cjs を実行する';
const part=f=>'// ==== '+f+' ====\n'+read('modules/'+f).trimEnd();
const indent=s=>s.replace(/^(?=.)/gm,'        ');
function fill(text,values){
 const out=text.replace(/\{\{([A-Z]+)\}\}/g,(m,k)=>{if(!(k in values))throw Error('差し込む値がありません: '+m);return values[k]});
 return out.trimEnd()+'\n';
}
function build(){
 const VERSION=read('modules/VERSION').trim();
 if(!/^\d+\.\d+\.\d+$/.test(VERSION))throw Error('modules/VERSION を 0.6.0 のような番号にしてください');
 const code=list=>list.map(part).join('\n\n').replaceAll('{{VERSION}}',VERSION);
 const page=(dir,list)=>fill(read('modules/'+dir+'/page.html'),{
  STYLE:indent(read('modules/'+THEME).trimEnd()+'\n\n'+read('modules/'+dir+'/style.css').trimEnd()),SCRIPT:indent('// '+NOTE+'\n'+code([RULES,SCREEN,...list])),
  LOGO:uri('assets/logo/web/particuera_logo_color_480.png'),ICON:uri('assets/logo/particuera_icon_navy_32.png')});
 return {
  'src/Code.gs':'// PartiCuera  Copyright 2026 Kai Kudo\n// SPDX-License-Identifier: Apache-2.0\n// 新しい非公開スプレッドシートにバインドして使用\n// '+NOTE+'\n\n'+code([...SERVER.slice(0,1),RULES,...SERVER.slice(1)])+'\n',
  'src/Index.html':page('member',MEMBER),'src/Admin.html':page('admin',ADMIN)};
}
// つなぐ一覧に入れ忘れたファイル
function missing(){
 const listed=new Set([...SERVER,...MEMBER,...ADMIN,RULES,SCREEN]);
 return ['server','member','admin','shared'].flatMap(d=>fs.readdirSync(path.join(root,'modules',d)).map(f=>d+'/'+f)).filter(f=>/\.(gs|js)$/.test(f)&&!listed.has(f));
}
const stale=()=>Object.entries(build()).filter(([f,s])=>read(f)!==s).map(([f])=>f);
module.exports={build,missing,stale};
if(require.main===module){
 const left=missing();if(left.length)throw Error('scripts/build.cjs の一覧にないファイルがあります: '+left.join('、'));
 const old=stale();
 if(process.argv.includes('--check')){if(old.length){console.error('modules/ と違います: '+old.join('、')+'\nsrc/ を直接直していたら、その変更を modules/ に写してから node scripts/build.cjs を実行してください');process.exit(1)}console.log('src/ は modules/ と一致しています')}
 else{const files=build();for(const f of old)fs.writeFileSync(path.join(root,f),files[f]);console.log(old.length?'更新: '+old.join('、'):'変更なし')}
}
