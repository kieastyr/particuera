const fs=require('fs'),vm=require('vm'),assert=require('assert'),crypto=require('crypto');
// Synthetic spreadsheet rows. No external account or network is used.
const sample={練習予定:[[],['合奏 A','2027/1/10','','13:00-17:00','ホール','指揮','A','','有','木管, 金管, 弦, 打楽器','13:00-14:00 序曲\n14:15-15:00 組曲']]};
for(const [i,tab] of ['木管','金管','打楽器・鍵盤','ヴァイオリン','中低弦'].entries()){
 const part=['01_フルート','05_ホルン','09_打楽器','10_ヴァイオリン','12_チェロ'][i];
 sample[tab]=[['','','','','','','A'],['','','','序曲','組曲','交響曲',''],[part,'奏者'+i,'かな'+i,'1st','','○','出席']];
}
const tables={},db={toast:m=>shown.toast=m,getId:()=>1,getSheets:()=>[{getLastRow:()=>0}],insertSheet:n=>{tables[n]=[];return sheet(tables[n])},getSheetByName:n=>sheet(tables[n])};
function sheet(a){return {getDataRange(){return this},getDisplayValues:()=>a,getRichTextValues:()=>a.map(r=>r.map(()=>null)),getFormulas:()=>a.map(r=>r.map(()=>'')),setFrozenRows(){},getNotes:()=>a.map(r=>r.map(()=>'')),getLastRow:()=>a.length,getMaxRows:()=>5000,getLastColumn:()=>a[0].length,getRange(i,j,h,w){return {getDisplayValues:()=>a.slice(i-1,i-1+h).map(r=>r.slice(j-1,j-1+w)),setValues(v){v.forEach((r,k)=>{a[i+k-1]??=[];r.forEach((x,h)=>a[i+k-1][j+h-1]=x)});return this},setValue(x){this.setValues([[x]])},setBackground(){return this},setFontColor(){},setNumberFormat(){return this},setDataValidation(v){(a.rules??={})[j]={...v,from:i,rows:h};return this}}}}}
const form=[['氏名（漢字）','氏名（ふりがな）','希望パート','タイムスタンプ','希望'],['追加','ついか','ホルン','1'],['追 加','ついか','ホルン','2']];
let dbID;const shown={},calEvents=[];
const props={GROUP_PASSWORD:'test',SOURCE_SHEET:'https://docs.google.com/spreadsheets/d/abcdefghijklmnop/edit',FORM_SHEET:'abcdefghijklmnop',SONG_1:'序曲',SONG_2:'組曲',SONG_3:'交響曲',COMPOSER_2:' ウェッツェル ',CALENDAR_ID:'demo@group.calendar.google.com',CALENDAR_LINK:'https://calendar.google.com/calendar/u/0?cid=ZGVtbw'};
// 架空のカレンダー。タグ・終日・削除だけを模擬する
function calEvent(title,start,end,o,allDay){const tags={},ev={title,start,end,allDay,location:o?.location,description:o?.description,getTag:k=>tags[k]??null,setTag(k,v){tags[k]=v;return ev},isAllDayEvent:()=>allDay,setTitle(t){ev.title=t},setLocation(t){ev.location=t},setDescription(t){ev.description=t},setTime(a,b){ev.start=a;ev.end=b},setAllDayDate(d){ev.start=d},deleteEvent(){calEvents.splice(calEvents.indexOf(ev),1)}};calEvents.push(ev);return ev}
const notion={results:[],next_cursor:null};
const ctx={assert,console,tables,form,shown,props,calEvents,calEvent,notion,UrlFetchApp:{fetch:()=>({getResponseCode:()=>200,getContentText:()=>JSON.stringify(notion)})},CalendarApp:{getCalendarById:id=>id==='demo@group.calendar.google.com'?{getEvents:()=>calEvents.slice(),createEvent:(t,a,b,o)=>calEvent(t,a,b,o,false),createAllDayEvent:(t,d,o)=>calEvent(t,d,null,o,true)}:null},HtmlService:{createHtmlOutputFromFile:f=>({file:f,content:'',append(s){this.content+=s;return this},setTitle(t){this.title=t;return this}})},PropertiesService:{getScriptProperties:()=>({getProperty:k=>props[k]||dbID,setProperty:(k,v)=>dbID=v})},LockService:{getScriptLock:()=>({waitLock(){},releaseLock(){}})},SpreadsheetApp:{newDataValidation:()=>{const r={},b={requireValueInList(l,d){r.list=l;r.dropdown=d;return b},setAllowInvalid(x){r.allowInvalid=x;return b},setHelpText(t){r.help=t;return b},build:()=>r};return b},getUi:()=>({showSidebar:h=>shown.sidebar=h,createMenu:name=>{const m={name,items:[],addItem(l,f){m.items.push([l,f]);return m},addSeparator(){m.items.push('-');return m},addSubMenu(x){m.items.push({sub:x.name,items:x.items});return m},addToUi(){shown.menu=m}};return m}}),getActiveSpreadsheet:()=>db,openById:id=>id===1?db:{getSheetByName:n=>sheet(sample[n]||form),getSheets:()=>[sheet(form)]},flush(){}},Utilities:{sleep(){},getUuid:crypto.randomUUID,formatDate:()=>'2026-12-22',computeDigest:(x,s)=>s,base64EncodeWebSafe:s=>s,DigestAlgorithm:{},Charset:{}},ScriptApp:{getService:()=>({getUrl:()=>'https://example.org'})}};
vm.runInNewContext(fs.readFileSync('src/Code.gs','utf8')+`
// メニューは作業の流れの順。初期化前だけ初期化のサブメニューを出す
const flat=m=>m.items.map(x=>x==='-'?'-':x.sub?{sub:x.sub,items:x.items.map(y=>y[0])}:x[0]);
onOpen();assert.deepEqual(JSON.parse(JSON.stringify(flat(shown.menu))),[{sub:'初期化（最初に1回だけ）',items:['空の管理表で開始','初回移行']},'-','フォーム差分確認','新規承認を反映','-','Notion同期','Googleカレンダー同期','-','曲順検討（運営用）']);
for(const x of shown.menu.items.flatMap(x=>x.items||[x]))if(x!=='-')assert.equal(typeof this[x[1]],'function',x[1]);
assert.throws(()=>rows_('練習'),/管理表が初期化されていません/);assert.throws(()=>merge_([]),/管理表が初期化されていません/);
init_();
// 段階・処理の列は初期化時にプルダウン（一覧外は入力不可）
assert.deepEqual(Array.from(tables.練習.rules[12].list),['保留','募集','確定','中止']);assert.equal(tables.練習.rules[12].allowInvalid,false);assert.equal(tables.練習.rules[12].from,2);
assert.deepEqual(Array.from(tables.受付.rules[8].list),['保留','重複確認','新規承認','確認済','登録済']);assert(!tables.団員.rules);
assert.equal(Object.keys(tables.練習.rules).length,1);
onOpen();assert.deepEqual(JSON.parse(JSON.stringify(flat(shown.menu))),['フォーム差分確認','新規承認を反映','-','Notion同期','Googleカレンダー同期','-','曲順検討（運営用）']);
sync_();sync_();
assert.equal(tables.団員.length,6);assert.equal(tables.練習.length,2);assert.equal(tables.受付.length,3);assert.equal(tables.受付[2][7],'重複確認');
tables.受付[1][7]='新規承認';approve_();approve_();assert.equal(tables.団員.length,7);
tables.団員.at(-1)[8]='2026-12-22';form.push(['追加','ついか','ホルン','3']);sync_();assert.equal(tables.受付.at(-1)[7],'重複確認');assert.equal(tables.団員.length,7);
const key={id:tables.団員[1][0],pass:'test'},d=loadData(key),id=d.events[0].id;
assert.deepEqual(Array.from(d.composers),['','ウェッツェル','']);assert.deepEqual(Array.from(d.songs),['序曲','組曲','交響曲']);
assert.throws(()=>loadData('bad'));
const e=d.events[0],batch=[{id,revision:JSON.stringify([e.d,e.time,e.phase,e.slots,d.people[0].roles]),s:'出席',n:'private',c:{},v:d.answers[d.my+'/'+id]?.v||''}];
saveData(key,batch);assert.throws(()=>saveData(key,batch));assert(!JSON.stringify(loadData({...key,id:tables.団員[2][0]})).includes('private'));
assert.throws(()=>roster('bad'));tables.練習[1][11]='確定';assert(loadData(key).events[0].slots.length);assert.equal(loadData(key).answers[d.my+'/'+id].s,'出席');
const current=loadData(key),evt=current.events[0],req={...batch[0],revision:JSON.stringify([evt.d,evt.time,evt.phase,evt.slots,current.people[0].roles]),v:current.answers[d.my+'/'+id].v,c:{'組曲':'代奏'}};
assert.throws(()=>saveData(key,[{...req,c:{'序曲':'代奏'}}]));
assert.equal(saveData(key,[req]).answers[d.my+'/'+id].c['組曲'],'代奏');
const item={id:'notion1',title:'合奏-1',d:'2027-04-10',time:'昼',place:'a',teacher:'b',url:'',perc:'無'};
merge_([item]);assert.equal(tables.練習.length,3);tables.練習.at(-1)[11]='募集';merge_([{...item,place:'c'}]);assert.equal(tables.練習.at(-1)[4],'c');assert.equal(tables.練習.at(-1)[11],'募集');merge_([{...item,time:'13:00-15:00'}]);assert.equal(tables.練習.at(-1)[11],'保留');assert.equal(tables.練習.length,3);
tables.練習[1][11]='募集';const name=tables.団員[1][1];tables.団員[1][1]='</script><b>x';
const pd=plannerData_();assert.equal(pd.events.length,1);assert.equal(pd.answers[d.my+'/'+id].s,'出席');assert(!('c' in pd.answers[d.my+'/'+id]));assert(!JSON.stringify(pd).includes('private'));assert(!JSON.stringify(pd).includes('<b>x'));
planner_();assert.equal(shown.sidebar.file,'Admin');assert(shown.sidebar.content.startsWith('<script>boot('));assert.equal(shown.sidebar.content.split('</script>').length,2);
tables.団員[1][1]=name;tables.練習[1][11]='確定';assert.equal(plannerData_().events.length,0);
// Notionのプロパティ型（ロールアップ等）を文字に変換する。架空の値のみ
const rt=t=>({type:'rich_text',rich_text:[{plain_text:t}]});
assert.equal(field_({type:'rollup',rollup:{type:'array',array:[{type:'title',title:[{plain_text:'市民ホール'}]}]}}),'市民ホール');
assert.equal(field_({type:'rollup',rollup:{type:'array',array:[rt('指揮A'),rt(''),rt('指揮B')]}}),'指揮A, 指揮B');
assert.equal(field_({type:'rollup',rollup:{type:'date',date:{start:'2027-03-01T10:00:00.000+09:00'}}}),'2027-03-01');
assert.equal(field_({type:'rollup',rollup:{type:'number',number:3}}),'3');
assert.equal(field_({type:'rollup',rollup:{type:'array',array:[{type:'checkbox',checkbox:false}]}}),'無');
assert.throws(()=>field_({type:'rollup',rollup:{type:'incomplete',incomplete:{}}}),/ロールアップの集計結果（incomplete）/);
assert.equal(field_({type:'formula',formula:{type:'boolean',boolean:true}}),'有');
assert.equal(field_({type:'people',people:[{name:'指揮C'},{}]}),'指揮C');
assert.throws(()=>field_({type:'relation',relation:[]}),/未対応のプロパティ型 relation/);
// 曲枠の曲名・時刻の誤りは、該当の練習IDと使える曲名を示して止める
const A0=tables.練習[1][0];tables.曲枠.push([A0,'序曲 ','13:00','14:00']);assert.throws(()=>loadData(key),/「序曲 」（練習ID .+）が設定と一致しません。曲名は 「序曲」「組曲」「交響曲」/);tables.曲枠.pop();
tables.曲枠.push([A0,'序曲','14:00','13:00']);assert.throws(()=>loadData(key),/曲枠の時刻（練習ID .+、序曲、14:00〜13:00）/);tables.曲枠.pop();assert(loadData(key));
// Googleカレンダー同期（差分更新）
assert.equal(loadData(key).calendar,props.CALENDAR_LINK);props.CALENDAR_LINK='javascript:alert(1)';assert.equal(loadData(key).calendar,'');
calEvent('手動の予定',new Date(),new Date(),{},false);
const A=tables.練習[1][0],B=tables.練習[2][0],find=k=>calEvents.filter(x=>x.getTag('particuera')===k);
let r=calendarSync_();assert.equal(r.add,1);assert.equal(find(B).length,0);
const ev=find(A)[0];assert(!ev.allDay);assert.equal(ev.start.toISOString(),'2027-01-10T04:00:00.000Z');assert.equal(ev.end.toISOString(),'2027-01-10T08:00:00.000Z');
assert(ev.description.includes('13:00–14:00　序曲'));assert(ev.description.includes('14:15–15:00　ウェッツェル：組曲'));assert(!ev.description.includes('private'));
r=calendarSync_();assert.deepEqual([r.add,r.update,r.remove,r.keep],[0,0,0,1]);
tables.練習[1][4]='別ホール';r=calendarSync_();assert.equal(r.update,1);assert.equal(ev.location,'別ホール');assert.equal(find(A).length,1);
tables.練習[1][11]='募集';r=calendarSync_();assert.equal(r.update,1);assert(ev.title.endsWith('（出欠募集中）'));assert(!ev.description.includes('序曲'));tables.練習[1][11]='確定';calendarSync_();
tables.練習[2][11]='募集';tables.練習[2][3]='昼';r=calendarSync_();assert.equal(r.add,1);assert(find(B)[0].allDay);
tables.練習[2][3]='10:00-12:00';r=calendarSync_();assert.deepEqual([r.add,r.remove],[1,1]);assert(!find(B)[0].allDay);
tables.練習[2][11]='保留';r=calendarSync_();assert.equal(r.remove,1);assert.equal(find(B).length,0);
calEvent('重複',new Date(),new Date(),{},false).setTag('particuera',A);r=calendarSync_();assert.equal(r.remove,1);assert.equal(find(A).length,1);
const day0=tables.練習[1][1];tables.練習[1][1]='2027/1/10';r=calendarSync_();assert.deepEqual(Array.from(r.skipped),[A]);assert.equal(find(A).length,1);tables.練習[1][1]=day0;
assert(calEvents.some(x=>x.title==='手動の予定'));
props.CALENDAR_ID='';assert.throws(()=>calendarSync_());props.CALENDAR_ID='other@group.calendar.google.com';assert.throws(()=>calendarSync_());
// Notion同期: ロールアップが空なら件数を表示し、値があれば取り込む（架空のページ）
Object.assign(props,{NOTION_ENABLED:'YES',NOTION_TOKEN:'x',NOTION_SOURCE_ID:'0123456789abcdef0123456789abcdef'});
const roll=a=>({type:'rollup',rollup:{type:'array',function:'show_original',array:a}}),page=(id,place)=>({id,properties:{Name:{type:'title',title:[{plain_text:'合奏 N'}]},日付:{type:'date',date:{start:'2027-05-01'}},時間:{type:'rich_text',rich_text:[{plain_text:'13:00-17:00'}]},会場名:roll(place),アクセス:{type:'url',url:''},指揮者:roll([{type:'title',title:[{plain_text:'指揮D'}]}]),打楽器:{type:'checkbox',checkbox:true}}});
notion.results=[page('n-1',[]),page('n-2',[{type:'title',title:[{plain_text:'市民ホール'}]}])];
let ns=syncNotion_();assert.equal(ns.emptyRollup['会場名'],1);assert(!ns.emptyRollup['指揮者']);assert(shown.toast.includes('「会場名」1件'));assert(shown.toast.includes('接続を追加'));
const n2=tables.練習.find(r=>r[12]==='n-2');assert.equal(n2[4],'市民ホール');assert.equal(n2[5],'指揮D');assert.equal(n2[7],'有');
notion.results=[page('n-1',[{type:'rich_text',rich_text:[{plain_text:'小ホール'}]}])];ns=syncNotion_();assert.equal(Object.keys(ns.emptyRollup).length,0);assert(!shown.toast.includes('空'));assert.equal(tables.練習.find(r=>r[12]==='n-1')[4],'小ホール');
tables.団員[1][8]='2026-12-22';assert.throws(()=>loadData(key));console.log('migration, access, conflict, review OK',tables.履歴.length);
`,ctx);
// google.script.run から呼べる関数（末尾 _ なし）が意図せず増えていないか
const gs=fs.readFileSync('src/Code.gs','utf8');
assert.deepEqual([...gs.matchAll(/^function ([A-Za-z0-9]+)\(/gm)].map(m=>m[1]).sort(),['doGet','loadData','onOpen','roster','saveData']);
const html=fs.readFileSync('src/Index.html','utf8'),nav=html.match(/<nav[^]*?<\/nav>/)[0];
assert.deepEqual([...nav.matchAll(/>([^<>]+)<\/button>/g)].map(m=>m[1]),['練習予定','全体の出欠','自分の出欠']);
// ロゴはヘッダーに埋め込み、外部ファイルや外部URLを参照しない（node scripts/embed-logo.cjs で生成）
for(const page of [html,fs.readFileSync('src/Admin.html','utf8')]){
 assert(/<header>[^]*?<img id="logo" alt="PartiCuera" src="data:image\/png;base64,[A-Za-z0-9+/=]{1000,}"/.test(page));
 assert(/<link rel="icon" href="data:image\/png;base64,/.test(page));assert(!page.includes('__LOGO')&&!page.includes('__ICON'));
 // 読み込む外部ファイル（画像・スクリプト・スタイル）はない。リンクはフッターのリポジトリだけ
 assert(![...page.matchAll(/\ssrc="([^"]*)"|<link[^>]*\shref="([^"]*)"/g)].some(m=>/^(?:https?:)?\/\//.test(m[1]||m[2])));
 assert.deepEqual([...page.matchAll(/\shref="(https?:[^"]*)"/g)].map(m=>m[1]),['https://github.com/kieastyr/particuera']);
 assert(/<footer[^>]*>[^]*Powered by <a href="https:\/\/github\.com\/kieastyr\/particuera" target="_blank" rel="noopener noreferrer">PartiCuera<\/a>[^]*オーケストラの予定を一枚の総譜に。[^]*© 2026 Kai Kudo/.test(page));
}
const elements={},ui={confirm:()=>true,console,assert,window:{scrollTo(){}},document:{getElementById:id=>elements[id]??={},querySelectorAll:()=>[]}};
vm.runInNewContext(html.split('<script>')[1].split('</script>')[0]+`
$('pw').value='cue';enter();$('member').value='p0';start();
const plan=$('app').innerHTML;assert.equal(view,'plan');assert($('foot').hidden);assert.equal((plan.match(/<details class="plan">/g)||[]).length,6);assert(!/class="plan" open/.test(plan));assert(plan.includes('2027年1月'));assert(plan.includes('ゼッテルティーニ：序曲'));assert(plan.includes('体験版では無効'));
D.calendar='https://calendar.google.com/calendar/u/0?cid=x';assert(calendar().includes('href="https://calendar.google.com/calendar/u/0?cid=x"'));D.calendar='';
switchTo('mine');assert(!$('foot').hidden);assert.equal((document.getElementById('app').innerHTML.match(/<article/g)||[]).length,3);
change(1,'途中参加');assert($('edit1').innerHTML.includes('>遅刻かつ早退<'));assert(!$('edit1').innerHTML.includes('>途中参加<'));dirty.clear();
const mineView=personal();assert(mineView.includes('練習全体と同じ（未回答）'));assert(!mineView.includes('全体に従う'));assert(mineView.includes('リューヴィット：交響曲'));
change(1,'遅刻');edit(1).a='14:00';save();switchTo('all');selected='e1';assert(!overview().includes('30分'));assert(!overview().includes('曲順検討'));assert(overview().includes('対象'));layer='木管';assert(!overview().includes('青山'));switchTo('plan');assert(calendar().includes('木管分奏'));switchTo('mine');bulk();save();assert(personal().includes('未回答 0'));assert.equal(result(mine(D.events[1]),'交響曲',['交響曲','13:15','14:30']),'一部参加');assert(personal().includes('降り番'));override(4,0,'欠席');assert.equal(edit(4).c['序曲'],'欠席');override(4,0,'');assert(!edit(4).c['序曲']);
override(4,1,'代奏');save();selected='e4';layer='';song='組曲';switchTo('all');assert(overview().includes('代奏 1人'));assert(overview().includes('>ウェッツェル：組曲<'));assert.equal(result(ans(me,D.events[4]),song,null),'代奏');switchTo('mine');override(4,1,'降り番');save();assert(!ans(me,D.events[4]).c[song]);assert(allOff(me,{phase:'確定',slots:[['組曲']]},blank()));assert(!off({roles:['','','']},'組曲'));console.log('UI logic OK')
`,ui)
// 運営用サイドバー（単体表示の体験版）
const adminEls={},load=[],admin={assert,console,document:{getElementById:id=>adminEls[id]??={}},window:{addEventListener:(t,f)=>load.push(f)}};
const adminHtml=fs.readFileSync('src/Admin.html','utf8');
vm.runInNewContext(adminHtml.split('<script>')[1].split('</script>')[0]+`
load.forEach(f=>f());let out=$('app').innerHTML;
assert(D.demo);assert.equal(selected,'e1');assert(out.includes('13:00 – 13:30</span><b>4 / 8 人'));assert(out.includes('14:00 – 14:30</span><b>5 / 8 人'));assert(out.includes('遅刻 1'));assert(out.includes('>ウェッツェル：組曲<'));
song='組曲';render();assert($('app').innerHTML.includes('13:00 – 13:30</span><b>4 / 6 人'));
song='';layer='木管';render();assert($('app').innerHTML.includes('14:00 – 14:30</span><b>1 / 2 人'));
D.answers['p2/e1'].s='途中参加';render();assert($('app').innerHTML.includes('遅刻かつ早退 1'));
boot({...demo(),demo:false,events:[]});assert($('app').innerHTML.includes('出欠募集中の練習はありません'));console.log('admin planner OK')
`,{...admin,load});
