const fs=require('fs'),vm=require('vm'),assert=require('assert'),crypto=require('crypto');
// Synthetic spreadsheet rows. No external account or network is used.
const sample={練習予定:[[],['合奏 A','2027/1/10','','13:00-17:00','ホール','指揮','A','','有','木管, 金管, 弦, 打楽器','13:00-14:00 序曲\n14:15-15:00 組曲']]};
for(const [i,tab] of ['木管','金管','打楽器・鍵盤','ヴァイオリン','中低弦'].entries()){
 const part=['01_フルート','05_ホルン','09_打楽器','10_ヴァイオリン','12_チェロ'][i];
 sample[tab]=[['','','','','','','A'],['','','','序曲','組曲','交響曲',''],[part,'奏者'+i,'かな'+i,'1st','','○','出席']];
}
const tables={},db={toast:m=>shown.toast=m,id:1,getId:()=>db.id,sheets:[{getName:()=>'シート1',getLastRow:()=>0}],getSheets:()=>db.sheets,insertSheet:n=>{tables[n]=[];const sh=sheet(tables[n]);sh.name=n;return sh},deleteSheet:sh=>{delete tables[sh.name]},getSheetByName:n=>tables[n]?sheet(tables[n]):null};
// 同じ実行中に開き直した表は、開いた時点のタブしか見えない（初期化中だけ再現）
let opened=null;function stale(){if(!book.setup)return db;const names=opened??=Object.keys(tables);return {...db,getSheetByName:n=>names.includes(n)?sheet(tables[n]):null}}
const book=db;
function sheet(a){return {getDataRange(){return this},getDisplayValues:()=>a,getRichTextValues:()=>a.map(r=>r.map(()=>null)),getFormulas:()=>a.map(r=>r.map(()=>'')),setFrozenRows(){},getNotes:()=>a.map(r=>r.map(()=>'')),getLastRow:()=>a.length,getMaxRows:()=>5000,getLastColumn:()=>a[0].length,getRange(i,j,h,w){return {sort(spec){const part=a.slice(i-1,i-1+h).sort((x,y)=>{for(const {column:c,ascending:up} of spec){const k=String(x[c-1]??'').localeCompare(String(y[c-1]??''));if(k)return up?k:-k}return 0});a.splice(i-1,h,...part);return this},getDisplayValues:()=>a.slice(i-1,i-1+h).map(r=>r.slice(j-1,j-1+w)),setValues(v){v.forEach((r,k)=>r.forEach((x,h)=>{const rule=a.rules?.[j+h];if(rule&&rule.allowInvalid===false&&i+k>=rule.from&&x!==''&&!rule.list.includes(x))throw Error(rule.help)}));v.forEach((r,k)=>{a[i+k-1]??=[];r.forEach((x,h)=>a[i+k-1][j+h-1]=x)});return this},setValue(x){this.setValues([[x]])},setBackground(){return this},setFontColor(){},setNumberFormat(){return this},getDataValidation(){const r=a.rules?.[j];return r?{getCriteriaValues:()=>[r.list,r.dropdown]}:null},setDataValidation(v){(a.rules??={})[j]={...v,from:i,rows:h};return this}}}}}
const form=[['氏名（漢字）','氏名（ふりがな）','希望パート','タイムスタンプ','希望'],['追加','ついか','ホルン','1'],['追 加','ついか','ホルン','2']];
let dbID;const shown={},calEvents=[];
const props={GROUP_PASSWORD:'test',SOURCE_SHEET:'https://docs.google.com/spreadsheets/d/abcdefghijklmnop/edit',FORM_SHEET:'abcdefghijklmnop',SONG_1:'序曲',SONG_2:'組曲',SONG_3:'交響曲',COMPOSER_2:' ウェッツェル ',CALENDAR_ID:'demo@group.calendar.google.com',CALENDAR_LINK:'https://calendar.google.com/calendar/u/0?cid=ZGVtbw'};
// 架空のカレンダー。タグ・終日・削除だけを模擬する
function calEvent(title,start,end,o,allDay){const tags={},ev={title,start,end,allDay,location:o?.location,description:o?.description,getTag:k=>tags[k]??null,setTag(k,v){tags[k]=v;return ev},isAllDayEvent:()=>allDay,setTitle(t){ev.title=t},setLocation(t){ev.location=t},setDescription(t){ev.description=t},setTime(a,b){ev.start=a;ev.end=b},setAllDayDate(d){ev.start=d},deleteEvent(){calEvents.splice(calEvents.indexOf(ev),1)}};calEvents.push(ev);return ev}
const notion={results:[],next_cursor:null};
const ctx={assert,console,tables,book:db,form,shown,props,calEvents,calEvent,notion,UrlFetchApp:{fetch:()=>({getResponseCode:()=>200,getContentText:()=>JSON.stringify(notion)})},CalendarApp:{getCalendarById:id=>id==='demo@group.calendar.google.com'?{getEvents:()=>calEvents.slice(),createEvent:(t,a,b,o)=>calEvent(t,a,b,o,false),createAllDayEvent:(t,d,o)=>calEvent(t,d,null,o,true)}:null},HtmlService:{createHtmlOutputFromFile:f=>({file:f,content:'',append(s){this.content+=s;return this},setTitle(t){this.title=t;return this}})},PropertiesService:{getScriptProperties:()=>({getProperty:k=>props[k]||dbID,setProperty:(k,v)=>dbID=v,deleteProperty:()=>dbID=undefined})},LockService:{getScriptLock:()=>({waitLock(){},releaseLock(){}})},SpreadsheetApp:{newDataValidation:()=>{const r={},b={requireValueInList(l,d){r.list=l;r.dropdown=d;return b},setAllowInvalid(x){r.allowInvalid=x;return b},setHelpText(t){r.help=t;return b},build:()=>r};return b},getUi:()=>({showSidebar:h=>shown.sidebar=h,createMenu:name=>{const m={name,items:[],addItem(l,f){m.items.push([l,f]);return m},addSeparator(){m.items.push('-');return m},addSubMenu(x){m.items.push({sub:x.name,items:x.items});return m},addToUi(){shown.menu=m}};return m}}),getActiveSpreadsheet:()=>db,openById:id=>id===1?stale():{getSheetByName:n=>sheet(sample[n]||form),getSheets:()=>[sheet(form)]},flush(){}},Utilities:{sleep(){},getUuid:crypto.randomUUID,formatDate:()=>'2026-12-22',computeDigest:(x,s)=>s,base64EncodeWebSafe:s=>s,DigestAlgorithm:{},Charset:{}},ScriptApp:{getService:()=>({getUrl:()=>'https://example.org'})}};
vm.runInNewContext(fs.readFileSync('src/Code.gs','utf8')+`
// メニューは作業の流れの順。初期化前だけ初期化のサブメニューを出す
const flat=m=>m.items.map(x=>x==='-'?'-':x.sub?{sub:x.sub,items:x.items.map(y=>y[0])}:x[0]);
onOpen();assert.deepEqual(JSON.parse(JSON.stringify(flat(shown.menu))),[{sub:'初期化（最初に1回だけ）',items:['空の管理表で開始','初回移行']},'-','フォーム差分確認','新規承認を反映','-','Notion同期','Googleカレンダー同期','-','曲順検討（運営用）']);
for(const x of shown.menu.items.flatMap(x=>x.items||[x]))if(x!=='-')assert.equal(typeof this[x[1]],'function',x[1]);
assert.throws(()=>rows_('練習'),/管理表が初期化されていません/);assert.throws(()=>merge_([]),/管理表が初期化されていません/);
// 初期化できない表は、理由ごとに分けて止める
const S0=book.sheets;
book.sheets=[S0[0],{getName:()=>'シート2',getLastRow:()=>0}];assert.throws(()=>empty_(),/タブが 2 個あります（「シート1」「シート2」）/);
book.sheets=[{getName:()=>'メモ',getLastRow:()=>3}];assert.throws(()=>empty_(),/タブ「メモ」に入力があります（3 行目まで）/);book.sheets=S0;
book.id='abcdefghijklmnop';assert.throws(()=>init_(),/SOURCE_SHEET（旧出欠表）に指定されています/);
props.SOURCE_SHEET='qrstuvwxyzabcdefg';assert.throws(()=>empty_(),/FORM_SHEET（フォームの回答先）に指定されています/);props.SOURCE_SHEET='https://docs.google.com/spreadsheets/d/abcdefghijklmnop/edit';book.id=1;
assert.equal(Object.keys(tables).length,0);
// 途中で失敗したら、作ったタブと db を消して戻す
const DV=SpreadsheetApp.newDataValidation;SpreadsheetApp.newDataValidation=()=>{throw Error('模擬の失敗')};
assert.throws(()=>empty_(),/作ったタブを消して元に戻しました.*模擬の失敗/);assert.equal(Object.keys(tables).length,0);assert(!prop_().getProperty("db"));
SpreadsheetApp.newDataValidation=DV;
book.setup=true;init_();book.setup=false;
assert.throws(()=>empty_(),/この管理表は初期化済みです/);book.id=2;assert.throws(()=>init_(),/別の管理表で初期化済みです/);book.id=1;
// 段階・処理の列は初期化時にプルダウン（一覧外は入力不可）
assert.deepEqual(Array.from(tables.練習.rules[12].list),['開催未定','詳細未定','詳細確定','中止']);assert.equal(tables.練習.rules[12].allowInvalid,false);assert.equal(tables.練習.rules[12].from,2);
assert.deepEqual(Array.from(tables.受付.rules[8].list),['保留','重複確認','新規承認','確認済','登録済']);assert(!tables.団員.rules);
// 旧版の段階の値（保留・募集・確定）も同じ意味として読む
// 旧版のプルダウンが付いた練習タブ: Notion同期の前に新しい一覧へ切り替え、旧い値を書き換える（一覧外は書き込めない）
{const R=tables.練習.rules[12],P=tables.練習.map(r=>r[11]);const old={...R,list:['保留','募集','確定','中止'],help:'保留・中止: 団員に表示しない／募集: 出欠を集める／確定: 曲枠と曲ごとの出欠を表示'};
tables.練習.rules[12]=old;tables.練習[1][11]='募集';assert.throws(()=>book_().getSheetByName('練習').getRange(2,12,1,1).setValues([['開催未定']]),/保留・中止: 団員に表示しない/);
assert.equal(upgradePhases_(book_().getSheetByName('練習')),true);assert.deepEqual(Array.from(tables.練習.rules[12].list),['開催未定','詳細未定','詳細確定','中止']);assert.equal(tables.練習[1][11],'詳細未定');
assert.equal(upgradePhases_(book_().getSheetByName('練習')),false);
tables.練習.rules[12]=old;tables.練習[1][11]='確定';merge_([]);assert.equal(tables.練習[1][11],'詳細確定');assert.deepEqual(Array.from(tables.練習.rules[12].list),Array.from(R.list));
tables.練習.forEach((r,k)=>{if(k)r[11]=P[k]});}
assert.equal(phase_('保留'),'開催未定');assert.equal(phase_('募集'),'詳細未定');assert.equal(phase_(' 確定 '),'詳細確定');assert.equal(phase_('中止'),'中止');assert.equal(phase_('詳細確定'),'詳細確定');
assert.equal(Object.keys(tables.練習.rules).length,1);
onOpen();assert.deepEqual(JSON.parse(JSON.stringify(flat(shown.menu))),['フォーム差分確認','新規承認を反映','-','Notion同期','Googleカレンダー同期','-','曲順検討（運営用）']);
sync_();sync_();
assert.equal(tables.団員.length,6);assert.equal(tables.練習.length,2);assert.equal(tables.受付.length,3);assert.equal(tables.受付[2][7],'重複確認');
tables.受付[1][7]='新規承認';approve_();approve_();assert.equal(tables.団員.length,7);
tables.団員.at(-1)[8]='2026-12-22';form.push(['追加','ついか','ホルン','3']);sync_();assert.equal(tables.受付.at(-1)[7],'重複確認');assert.equal(tables.団員.length,7);
// パートマスタ: 初期化で標準14パート。旧表の「01_フルート」などはマスタの名前にそろえて移行する
assert.equal(tables.パート.length,15);assert.deepEqual(Array.from(tables.パート[0]),['パート名','セクション','打楽器なしの練習で除外']);
assert.deepEqual(Array.from(tables.パート.rules[2].list),['木管','金管','打楽器','ヴァイオリン','中低弦']);assert.deepEqual(Array.from(tables.パート.rules[3].list),['○']);
assert.deepEqual(tables.団員.slice(1,6).map(r=>r[3]),['フルート','ホルン','打楽器','ヴァイオリン','チェロ']);assert.equal(tables.団員[6][3],'ホルン');
// フォームの「13. 打楽器」「１．ヴァイオリン」は番号を無視して照合し、パートタブの名前で登録する
assert.equal(tables.パート[11][0],'ヴァイオリン');tables.パート[11][0]='1. ヴァイオリン';
tables.受付.push(['r1','9','架空 甲','かくう こう','13. 打楽器','','','新規承認','m-a','',''],['r2','10','架空 乙','かくう おつ','１．ヴァイオリン','','','新規承認','m-b','','']);
approve_();assert.equal(tables.団員.find(r=>r[0]==='m-a')[3],'打楽器');assert.equal(tables.団員.find(r=>r[0]==='m-b')[3],'1. ヴァイオリン');
tables.受付.push(['r3','11','架空 丙','かくう へい','エレキギター','','','新規承認','m-c','','']);assert.throws(()=>approve_(),/パート「エレキギター」がパートタブにありません/);tables.受付.pop();
assert.equal(partKey_('1st Violin'),'1stviolin');assert.equal(partKey_('01_フルート'),'フルート');assert.equal(partKey_(' 2 ヴィオラ'),'ヴィオラ');
const key={id:tables.団員[1][0],pass:'test'},d=loadData(key),id=d.events[0].id;
assert.deepEqual(Array.from(d.composers),['','ウェッツェル','']);
assert.equal(roster('test').find(m=>m.id==='m-b').section,'ヴァイオリン');assert.equal(d.people.find(m=>m.id==='m-a').percOff,true);assert.equal(d.people.find(m=>m.p==='ヴァイオリン').section,'ヴァイオリン');assert.deepEqual(Array.from(d.parts).slice(0,2),['フルート','オーボエ']);
// 打楽器なしの練習: ○の打楽器は外れ、鍵盤は残る。セクション不明は対象外
const noPerc={group:'木管, 金管, 弦, 打楽器',perc:'無',d:'2027-01-01'};
assert(!eligible_({section:'打楽器',percOff:true},noPerc));assert(eligible_({section:'打楽器',percOff:false},noPerc));assert(eligible_({section:'中低弦'},noPerc));assert(!eligible_({section:''},noPerc));assert(!eligible_({section:'ヴァイオリン'},{...noPerc,group:'木管'}));
// パートマスタの誤りは、直す場所を示して止める
tables.パート.push(['ヴァイオリン','ヴァイオリン','']);assert.throws(()=>loadData(key),/同じパートが2つあります（「1. ヴァイオリン」と「ヴァイオリン」）/);tables.パート.pop();
tables.パート[1][1]='弦楽器';assert.throws(()=>loadData(key),/パートタブ「フルート」のセクションを/);tables.パート[1][1]='木管';
const ma=tables.団員.find(r=>r[0]==='m-a');ma[3]='ハープ';assert.throws(()=>loadData(key),/パート「ハープ」（団員ID m-a）がパートタブにありません/);ma[3]='打楽器';
const P=tables.パート;delete tables.パート;assert.throws(()=>loadData(key),/パートタブがありません/);tables.パート=P;assert(loadData(key));
assert.deepEqual(Array.from(d.songs),['序曲','組曲','交響曲']);
assert.throws(()=>loadData('bad'));
const e=d.events[0],batch=[{id,revision:JSON.stringify([e.d,e.time,e.phase,e.slots,d.people[0].roles]),s:'出席',n:'private',c:{},v:d.answers[d.my+'/'+id]?.v||''}];
saveData(key,batch);assert.throws(()=>saveData(key,batch));assert(!JSON.stringify(loadData({...key,id:tables.団員[2][0]})).includes('private'));
assert.throws(()=>roster('bad'));tables.練習[1][11]='詳細確定';assert(loadData(key).events[0].slots.length);assert.equal(loadData(key).answers[d.my+'/'+id].s,'出席');
const current=loadData(key),evt=current.events[0],req={...batch[0],revision:JSON.stringify([evt.d,evt.time,evt.phase,evt.slots,current.people[0].roles]),v:current.answers[d.my+'/'+id].v,c:{'組曲':'代奏'}};
assert.throws(()=>saveData(key,[{...req,c:{'序曲':'代奏'}}]));
assert.equal(saveData(key,[req]).answers[d.my+'/'+id].c['組曲'],'代奏');
const item={id:'notion1',title:'合奏-1',d:'2027-04-10',time:'昼',place:'a',teacher:'b',url:'',perc:'無'};
merge_([item]);assert.equal(tables.練習.length,3);tables.練習.at(-1)[11]='詳細未定';merge_([{...item,place:'c'}]);assert.equal(tables.練習.at(-1)[4],'c');assert.equal(tables.練習.at(-1)[11],'詳細未定');merge_([{...item,time:'13:00-15:00'}]);assert.equal(tables.練習.at(-1)[11],'開催未定');assert.equal(tables.練習.length,3);
tables.練習[1][11]='詳細未定';const name=tables.団員[1][1];tables.団員[1][1]='</script><b>x';
const pd=plannerData_();assert.equal(pd.events.length,1);assert.equal(pd.answers[d.my+'/'+id].s,'出席');assert(!('c' in pd.answers[d.my+'/'+id]));assert(!JSON.stringify(pd).includes('private'));assert(!JSON.stringify(pd).includes('<b>x'));assert(pd.people.every(m=>SECTIONS_.includes(m.section)));
planner_();assert.equal(shown.sidebar.file,'Admin');assert(shown.sidebar.content.startsWith('<script>boot('));assert.equal(shown.sidebar.content.split('</script>').length,2);
tables.団員[1][1]=name;tables.練習[1][11]='詳細確定';assert.equal(plannerData_().events.length,0);tables.練習[1][11]='募集';assert.equal(plannerData_().events.length,1);tables.練習[1][11]='確定';assert(loadData(key).events[0].slots.length);assert.equal(loadData(key).events[0].phase,'詳細確定');tables.練習[1][11]='詳細確定';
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
tables.練習[1][11]='詳細未定';r=calendarSync_();assert.equal(r.update,1);assert(ev.title.endsWith('（詳細未定）'));assert(!ev.description.includes('序曲'));tables.練習[1][11]='詳細確定';calendarSync_();
tables.練習[2][11]='詳細未定';tables.練習[2][3]='昼';r=calendarSync_();assert.equal(r.add,1);assert(find(B)[0].allDay);
tables.練習[2][3]='10:00-12:00';r=calendarSync_();assert.deepEqual([r.add,r.remove],[1,1]);assert(!find(B)[0].allDay);
tables.練習[2][11]='開催未定';r=calendarSync_();assert.equal(r.remove,1);assert.equal(find(B).length,0);
calEvent('重複',new Date(),new Date(),{},false).setTag('particuera',A);r=calendarSync_();assert.equal(r.remove,1);assert.equal(find(A).length,1);
const day0=tables.練習[1][1];tables.練習[1][1]='2027/1/10';r=calendarSync_();assert.deepEqual(Array.from(r.skipped),[A]);assert.equal(find(A).length,1);tables.練習[1][1]=day0;
assert(calEvents.some(x=>x.title==='手動の予定'));
props.CALENDAR_ID='';assert.throws(()=>calendarSync_());props.CALENDAR_ID='other@group.calendar.google.com';assert.throws(()=>calendarSync_());
// Notion同期: ロールアップが空なら件数を表示し、値があれば取り込む（架空のページ）
Object.assign(props,{NOTION_ENABLED:'YES',NOTION_TOKEN:'x',NOTION_SOURCE_ID:'0123456789abcdef0123456789abcdef'});
const roll=a=>({type:'rollup',rollup:{type:'array',function:'show_original',array:a}}),page=(id,place,d='2027-05-01',t='13:00-17:00')=>({id,properties:{Name:{type:'title',title:[{plain_text:'合奏 N'}]},日付:{type:'date',date:{start:d}},時間:{type:'rich_text',rich_text:[{plain_text:t}]},会場名:roll(place),アクセス:{type:'url',url:''},指揮者:roll([{type:'title',title:[{plain_text:'指揮D'}]}]),打楽器:{type:'checkbox',checkbox:true}}});
notion.results=[page('n-1',[]),page('n-2',[{type:'title',title:[{plain_text:'市民ホール'}]}])];
let ns=syncNotion_();assert.equal(ns.emptyRollup['会場名'],1);assert(!ns.emptyRollup['指揮者']);assert(shown.toast.includes('「会場名」1件'));assert(shown.toast.includes('接続を追加'));
const n2=tables.練習.find(r=>r[12]==='n-2');assert.equal(n2[4],'市民ホール');assert.equal(n2[5],'指揮D');assert.equal(n2[7],'有');
notion.results=[page('n-1',[{type:'rich_text',rich_text:[{plain_text:'小ホール'}]}])];ns=syncNotion_();assert.equal(Object.keys(ns.emptyRollup).length,0);assert(!shown.toast.includes('空'));assert.equal(tables.練習.find(r=>r[12]==='n-1')[4],'小ホール');
// 同期後の練習タブは日付の昇順（同じ日は時間順）。見出し行は動かさず、IDは行と一緒に動く
const idOf=tables.練習.find(r=>r[12]==='n-1')[0];
notion.results=[page('n-1',[],'2027-05-01'),page('n-3',[],'2026-12-30'),page('n-4',[],'2027-03-03','18:00-21:00'),page('n-5',[],'2027-03-03','09:00-12:00')];syncNotion_();
const ds=tables.練習.slice(1).map(r=>r[1]+' '+r[3]);assert.deepEqual(ds,[...ds].sort());assert.equal(tables.練習[0][1],'日付');
assert.deepEqual(tables.練習.filter(r=>r[1]==='2027-03-03').map(r=>r[12]),['n-5','n-4']);assert.equal(tables.練習.find(r=>r[12]==='n-1')[0],idOf);
// 段階が「詳細未定」の練習は、旧い値「募集」と同じく団員画面に渡す
{const k=tables.練習.slice(1).map(r=>r[11]);for(const v of ['詳細未定','募集']){tables.練習.slice(1).forEach(r=>r[11]=v);const ev=loadData(key).events;assert.equal(ev.length,tables.練習.length-1);assert(ev.every(e=>e.phase==='詳細未定'))}tables.練習.slice(1).forEach((r,i)=>r[11]=k[i]);}
tables.団員[1][8]='2026-12-22';assert.throws(()=>loadData(key));console.log('migration, access, conflict, review OK',tables.履歴.length);
`,ctx);
// google.script.run から呼べる関数（末尾 _ なし）が意図せず増えていないか
const gs=fs.readFileSync('src/Code.gs','utf8');
assert.deepEqual([...gs.matchAll(/^function ([A-Za-z0-9]+)\(/gm)].map(m=>m[1]).sort(),['doGet','loadData','onOpen','roster','saveData']);
const html=fs.readFileSync('src/Index.html','utf8'),nav=html.match(/<nav[^]*?<\/nav>/)[0];
// 目のマークはログインボタンの横幅指定（#app form button）より優先して入力枠の右端に置く
assert(!html.includes('location.reload'));
// キャッチコピーはヘッダーのロゴの下、「練習出欠」の上
assert(/<img\s+id="logo"[^>]*><p class="tagline">すべての奏者に出番の合図を。<\/p><small id="brand"><\/small>\s*<h1>練習出欠<\/h1>/.test(html));
assert(/#app \.pw #eye\s*\{\s*position:\s*absolute;\s*right:\s*2px/.test(html));
assert.deepEqual([...nav.matchAll(/>([^<>]+)<\/button>/g)].map(m=>m[1]),['練習予定','全体の出欠','自分の出欠']);
// ロゴはヘッダーに埋め込み、外部ファイルや外部URLを参照しない（node scripts/embed-logo.cjs で生成）
for(const page of [html,fs.readFileSync('src/Admin.html','utf8')]){
 assert(/<header>[^]*?<img\s+id="logo"\s+alt="PartiCuera"\s+src="data:image\/png;base64,[A-Za-z0-9+/=]{1000,}"/.test(page));
 assert(/<link\s+rel="icon"\s+href="data:image\/png;base64,/.test(page));assert(!page.includes('__LOGO')&&!page.includes('__ICON'));
 // 読み込む外部ファイル（画像・スクリプト・スタイル）はない。リンクはフッターのリポジトリだけ
 assert(![...page.matchAll(/\ssrc="([^"]*)"|<link[^>]*\shref="([^"]*)"/g)].some(m=>/^(?:https?:)?\/\//.test(m[1]||m[2])));
 assert.deepEqual([...page.matchAll(/\shref="(https?:[^"]*)"/g)].map(m=>m[1]),['https://github.com/kieastyr/particuera']);
 assert(/<footer[^>]*>[^]*Powered by <a\s+href="https:\/\/github\.com\/kieastyr\/particuera"\s+target="_blank"\s+rel="noopener noreferrer">PartiCuera<\/a>[^]*オーケストラの予定を一枚の総譜に。[^]*© 2026 Kai Kudo/.test(page));
}
const elements={},ui={confirm:()=>true,console,assert,window:{scrollTo(){}},document:{getElementById:id=>elements[id]??={},querySelectorAll:()=>[]}};
vm.runInNewContext(html.split('<script>')[1].split('</script>')[0]+`
// パスワード欄の目のマーク: 送信せずに表示・非表示を切り替える
assert($('app').innerHTML.includes('<button type="button" id="eye" aria-label="パスワードを表示" aria-pressed="false" onclick="peek()">'));
{const at={};$('eye').setAttribute=(k,v)=>at[k]=v;$('pw').focus=()=>{};$('pw').type='password';
peek();assert.equal($('pw').type,'text');assert.equal(at['aria-pressed'],'true');assert.equal(at['aria-label'],'パスワードを隠す');assert(!$('eye').innerHTML.includes('M4 4l16 16'));
peek();assert.equal($('pw').type,'password');assert.equal(at['aria-pressed'],'false');assert($('eye').innerHTML.includes('M4 4l16 16'));}
assert.equal(loginError({message:'Error: 共通パスワードを確認してください'}),'共通パスワードを確認してください');assert.equal(loginError(undefined),'共通パスワードを確認してください');
assert.equal(loginError({message:'Exception: パートタブがありません'}),'読み込めませんでした: パートタブがありません（運営にお知らせください）');
$('pw').value='cue';enter();$('member').value='p0';start();
const plan=$('app').innerHTML;assert.equal(view,'plan');assert($('foot').hidden);assert.equal((plan.match(/<details class="plan">/g)||[]).length,6);assert(!/class="plan" open/.test(plan));assert(plan.includes('2027年1月'));assert(plan.includes('ゼッテルティーニ：序曲'));assert(plan.includes('体験版では無効'));
D.calendar='https://calendar.google.com/calendar/u/0?cid=x';assert(calendar().includes('href="https://calendar.google.com/calendar/u/0?cid=x"'));assert(calendar().startsWith('<div class="planhead"><h2>練習予定</h2><a class="cal"'));assert(calendar().includes('<svg'));
assert($('who').innerHTML.includes('<button class="logout" onclick="logout()">ログアウト</button>'));D.calendar='';
switchTo('mine');assert(!$('foot').hidden);assert.equal((document.getElementById('app').innerHTML.match(/<article/g)||[]).length,3);
assert.equal(nameP('1. ヴァイオリン'),'ヴァイオリン');assert.equal(nameP('１３．打楽器'),'打楽器');assert.equal(nameP('1st Violin'),'1st Violin');pick('');assert($('app').innerHTML.includes('>青山 澪</option>'));assert(!$('app').innerHTML.includes('コントラバス　青山'));
// 同じ氏名が複数いるときだけ、パートを添えて見分ける
{const keep=names;names=[{id:'x1',n:'同名 太郎',p:'フルート',section:'木管'},{id:'x2',n:'同名 太郎',p:'1. ヴァイオリン',section:'ヴァイオリン'},{id:'x3',n:'単独 花子',p:'ホルン',section:'金管'}];pick('');const h=$('app').innerHTML;
assert(h.includes('>同名 太郎（フルート）</option>'));assert(h.includes('>同名 太郎（ヴァイオリン）</option>'));assert(h.includes('>単独 花子</option>'));names=keep;}
pick('木管');assert(!$('app').innerHTML.includes('青山'));assert($('app').innerHTML.includes('波多野'));
change(1,'途中参加');assert($('edit1').innerHTML.includes('>遅刻かつ早退<'));assert(!$('edit1').innerHTML.includes('>途中参加<'));dirty.clear();
const mineView=personal();assert(mineView.includes('練習全体と同じ（未回答）'));assert(!mineView.includes('全体に従う'));assert(mineView.includes('リューヴィット：交響曲'));
change(1,'遅刻');edit(1).a='14:00';save();switchTo('all');selected='e1';assert(!overview().includes('30分'));assert(!overview().includes('曲順検討'));assert(overview().includes('対象'));layer='木管';assert(!overview().includes('青山'));switchTo('plan');assert(calendar().includes('木管分奏'));switchTo('mine');bulk();save();assert(personal().includes('未回答 0'));assert.equal(result(mine(D.events[1]),'交響曲',['交響曲','13:15','14:30']),'一部参加');assert(personal().includes('降り番'));override(4,0,'欠席');assert.equal(edit(4).c['序曲'],'欠席');override(4,0,'');assert(!edit(4).c['序曲']);
override(4,1,'代奏');save();selected='e4';layer='';song='組曲';switchTo('all');assert(overview().includes('代奏 1人'));assert(overview().includes('>ウェッツェル：組曲<'));assert.equal(result(ans(me,D.events[4]),song,null),'代奏');switchTo('mine');override(4,1,'降り番');save();assert(!ans(me,D.events[4]).c[song]);assert(allOff(me,{phase:'詳細確定',slots:[['組曲']]},blank()));assert(!off({roles:['','','']},'組曲'));// ログアウトは再読み込みせず、状態を消してログイン画面に戻る。未保存の変更があれば確認する
change(1,'欠席');globalThis.confirm=()=>false;logout();assert(D);globalThis.confirm=()=>true;logout();
assert.equal(D,undefined);assert.equal(key,undefined);assert($('tabs').hidden);assert($('foot').hidden);assert.equal($('who').innerHTML,'');assert($('app').innerHTML.includes('団員ログイン'));assert(!$('app').innerHTML.includes('出番の合図'));assert.equal(dirty.size,0);
$('pw').value='cue';enter();$('member').value='p1';start();assert.equal(me.id,'p1');assert.equal(view,'plan');
console.log('UI logic OK')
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
boot({...demo(),demo:false,events:[]});assert($('app').innerHTML.includes('詳細未定の練習はありません'));console.log('admin planner OK')
`,{...admin,load});
