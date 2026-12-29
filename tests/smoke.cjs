const fs=require('fs'),vm=require('vm'),assert=require('assert'),crypto=require('crypto');
// Synthetic spreadsheet rows. No external account or network is used.
// 引き継ぎ元になる、今の版の形式の管理表
const songHead=['序曲','組曲','交響曲'],sample={
 エントリー:[['エントリーID','元行','氏名','かな','パート','申請内容','候補ID','処理','団員ID','回答日時','乗り番・持ち替え希望']],
 団員:[['ID','氏名','かな','パート',...songHead,'参加開始日','辞退日(当日から除外)','順序強制','予備2'],...['フルート','ホルン','打楽器','ヴァイオリン','チェロ'].map((p,i)=>['s'+i,'奏者'+i,'かな'+i,p,'1st','','○','','','',''])],
 パート:[['パート名','セクション','乗り番の入力'],...[['フルート','木管'],['オーボエ','木管'],['クラリネット','木管'],['ファゴット','木管'],['ホルン','金管'],['トランペット','金管'],['トロンボーン','金管'],['チューバ','金管'],['打楽器','打楽器'],['鍵盤','打楽器'],['ヴァイオリン','ヴァイオリン','Vn（1st or 2nd）'],['ヴィオラ','中低弦','中低弦（○）'],['チェロ','中低弦','中低弦（○）'],['コントラバス','中低弦','中低弦（○）']].map(([n,s,y='管打（自由入力）'])=>[n,s,y])],
 練習:[['ID','日付','名称','時間','会場','練習形態','対象','詳細','アクセス','締切日','段階','Notion ID','同期状態'],['ev1','2027-01-10','合奏 A','13:00-17:00','ホール','指揮','木管, 金管, 弦, 打楽器','13:00-14:00 序曲\n14:15-15:00 組曲','','','詳細未定','','']],
 履歴:[['団員ID','練習ID','回答','到着','退出','運営保管欄','曲別JSON','更新日時','版','期限後'],...[0,1,2,3,4].map(i=>['s'+i,'ev1','出席','','','','{}','移行','v'+i,''])],
 時間割詳細:[['練習ID','曲名','開始','終了'],['ev1','序曲','13:00','14:00'],['ev1','組曲','14:15','15:00']]};
const tables={},db={toast:m=>shown.toast=m,id:1,getId:()=>db.id,sheets:[{getName:()=>'シート1',getLastRow:()=>0}],getSheets:()=>db.sheets,insertSheet:(n,at)=>{tables[n]=[];tables[n].at0=at;const sh=sheet(tables[n]);sh.name=n;return sh},deleteSheet:sh=>{delete tables[sh.name]},getSheetByName:n=>tables[n]?sheet(tables[n]):null};
// 同じ実行中に開き直した表は、開いた時点のタブしか見えない（初期化中だけ再現）
let opened=null;function stale(){if(!book.setup)return db;const names=opened??=Object.keys(tables);return {...db,getSheetByName:n=>names.includes(n)?sheet(tables[n]):null}}
const book=db;
function sheet(a){return {deleteRow(i){assert(i>1&&i<=a.length);a.splice(i-1,1)},hideSheet(){a.hidden=true},getBandings:()=>a.bands||[],getConditionalFormatRules:()=>a.formats||[],setConditionalFormatRules(x){a.formats=x},getDataRange(){return this},getDisplayValues:()=>a,getRichTextValues:()=>a.map(r=>r.map(()=>null)),getFormulas:()=>a.map(r=>r.map(()=>'')),setFrozenRows(){},getNotes:()=>a.map(r=>r.map(()=>'')),getLastRow:()=>a.length,getMaxRows:()=>5000,insertRowsAfter(i,n){a.splice(i,0,...Array.from({length:n},()=>a[0].map(()=>'')))},insertRowsBefore(i,n){this.insertRowsAfter(i-1,n)},getLastColumn:()=>a[0].length,getMaxColumns:()=>Math.max(...a.map(r=>r.length)),insertColumnAfter(c){a.inserted=c+1},deleteColumn(c){assert.equal(c,a.inserted);a.forEach(r=>r.splice(c-1,1))},getRange(i,j,h,w){return {sort(spec){const part=a.slice(i-1,i-1+h).sort((x,y)=>{for(const {column:c,ascending:up} of spec){const k=String(x[c-1]??'').localeCompare(String(y[c-1]??''));if(k)return up?k:-k}return 0});a.splice(i-1,h,...part);return this},getDisplayValues:()=>a.slice(i-1,i-1+h).map(r=>r.slice(j-1,j-1+w)),setValues(v){v.forEach((r,k)=>r.forEach((x,h)=>{const rule=a.rules?.[j+h];if(rule&&rule.allowInvalid===false&&i+k>=rule.from&&x!==''&&!rule.list.includes(x))throw Error(rule.help)}));v.forEach((r,k)=>{a[i+k-1]??=[];r.forEach((x,h)=>a[i+k-1][j+h-1]=x)});return this},setValue(x){return this.setValues([[x]])},setBackground(){return this},applyRowBanding(t,head,foot){if(a.bands?.length)throw Error('既に交互の背景色があります');const b={t,head,foot,from:i,rows:h,cols:w,setFirstRowColor(c){b.first=c;return b},setSecondRowColor(c){b.second=c;return b}};a.bands=[b];return b},setFontColor(){},setNumberFormat(){return this},getDataValidation(){const r=a.rules?.[j];return r?{getCriteriaValues:()=>[r.list,r.dropdown]}:null},clearDataValidations(){delete a.rules?.[j];return this},setDataValidation(v){(a.rules??={})[j]={...v,from:i,rows:h};return this}}}}}
const form=[['氏名（漢字）','氏名（ふりがな）','希望パート','タイムスタンプ','希望'],['追加','ついか','ホルン','1'],['追 加','ついか','ホルン','2']];
let dbID,trigSeq=0;const triggers=[];const shown={},calEvents=[];
const props={GROUP_PASSWORD:'test',SOURCE_SHEET:'https://docs.google.com/spreadsheets/d/abcdefghijklmnop/edit',FORM_SHEET:'abcdefghijklmnop',SONG_1:'序曲',SONG_2:'組曲',SONG_3:'交響曲',COMPOSER_2:' ウェッツェル ',CALENDAR_ID:'demo@group.calendar.google.com',CALENDAR_LINK:'https://calendar.google.com/calendar/u/0?cid=ZGVtbw'};
// 架空のカレンダー。タグ・終日・削除だけを模擬する
function calEvent(title,start,end,o,allDay){const tags={},ev={title,start,end,allDay,location:o?.location,description:o?.description,getTag:k=>tags[k]??null,setTag(k,v){tags[k]=v;return ev},isAllDayEvent:()=>allDay,setTitle(t){ev.title=t},setLocation(t){ev.location=t},setDescription(t){ev.description=t},setTime(a,b){ev.start=a;ev.end=b},setAllDayDate(d){ev.start=d},deleteEvent(){calEvents.splice(calEvents.indexOf(ev),1)}};calEvents.push(ev);return ev}
const notion={results:[],next_cursor:null};
const ctx={assert,console,tables,triggers,book:db,form,shown,props,calEvents,calEvent,notion,UrlFetchApp:{fetch:()=>({getResponseCode:()=>200,getContentText:()=>JSON.stringify(notion)})},CalendarApp:{createCalendar:(n,o)=>{if(shown.calFail)throw Error('上限です');shown.newCal=[n,o.timeZone];return {getId:()=>'new@group.calendar.google.com'}},getCalendarById:id=>id==='demo@group.calendar.google.com'?{getEvents:()=>calEvents.slice(),createEvent:(t,a,b,o)=>calEvent(t,a,b,o,false),createAllDayEvent:(t,d,o)=>calEvent(t,d,null,o,true)}:null},HtmlService:{createHtmlOutputFromFile:f=>({file:f,content:'',append(s){this.content+=s;return this},setTitle(t){this.title=t;return this},addMetaTag(){return this},setXFrameOptionsMode(){return this}}),createHtmlOutput:c=>({content:c,setTitle(){return this},addMetaTag(){return this},setXFrameOptionsMode(){return this}}),XFrameOptionsMode:{ALLOWALL:1}},PropertiesService:{getScriptProperties:()=>({getProperty:k=>k==='db'?dbID:(props[k]||null),setProperty:(k,v)=>dbID=v,setProperties:o=>{assert(!('db' in o));Object.assign(props,o)},deleteProperty:k=>{if(k==='db')dbID=undefined;else delete props[k]}})},CacheService:{getScriptCache:()=>({put:(k,v,t)=>{shown.cache={...shown.cache,[k]:v};shown.ttl=t},get:k=>shown.cache?.[k]??null})},LockService:{getScriptLock:()=>({tryLock:()=>!shown.locked,waitLock(){},releaseLock(){}})},SpreadsheetApp:{BandingTheme:{LIGHT_GREY:'grey'},newConditionalFormatRule:()=>{const r={},b={whenFormulaSatisfied(f){r.formula=f;return b},setBackground(c){r.bg=c;return b},setFontColor(c){r.color=c;return b},setRanges(x){r.ranges=x;return b},build:()=>r};return b},newDataValidation:()=>{const r={},b={requireValueInList(l,d){r.list=l;r.dropdown=d;return b},requireFormulaSatisfied(f){const m=new RegExp(f.match(/"(.*)"/)[1]);r.formula=f;r.list={includes:x=>m.test(x)};return b},setAllowInvalid(x){r.allowInvalid=x;return b},setHelpText(t){r.help=t;return b},build:()=>r};return b},getUi:()=>({ButtonSet:{OK_CANCEL:'oc'},Button:{OK:'ok',CANCEL:'cancel'},alert:(t,m)=>{shown.alert=m;return shown.answer||'ok'},showSidebar:h=>shown.sidebar=h,createMenu:name=>{const m={name,items:[],addItem(l,f){m.items.push([l,f]);return m},addSeparator(){m.items.push('-');return m},addSubMenu(x){m.items.push({sub:x.name,items:x.items});return m},addToUi(){shown.menu=m}};return m}}),getActiveSpreadsheet:()=>db,openById:id=>id===1?stale():{getSheetByName:n=>sample[n]?sheet(sample[n]):n==='フォームの回答 1'?sheet(form):null,getSheets:()=>[Object.assign(sheet(form),{getName:()=>'フォームの回答 1'})]},flush(){}},Utilities:{sleep(){},getUuid:crypto.randomUUID,formatDate:(d,tz,f)=>tz==='Asia/Tokyo'&&f.endsWith('HH:mm:ss')?'2026-12-22 21:05:09':'2026-12-22',computeDigest:(x,s)=>s,base64EncodeWebSafe:s=>Buffer.from(String(s)).toString('base64').replace(/\+/g,'-').replace(/\//g,'_'),DigestAlgorithm:{},Charset:{}},ScriptApp:{getService:()=>({getUrl:()=>'https://example.org'}),getProjectTriggers:()=>triggers.slice(),deleteTrigger:t=>triggers.splice(triggers.indexOf(t),1),newTrigger:h=>({forSpreadsheet:src=>({onFormSubmit:()=>({create:()=>{const t={h,src,id:'uid'+(++trigSeq),getHandlerFunction:()=>h,getUniqueId:()=>t.id};triggers.push(t);return t}})})})}};
vm.runInNewContext(fs.readFileSync('src/Code.gs','utf8')+`
// メニューは作業の流れの順。初期化前だけ初期化のサブメニューを出す
const flat=m=>m.items.map(x=>x==='-'?'-':x.sub?{sub:x.sub,items:x.items.map(y=>y[0])}:x[0]);
onOpen();assert.deepEqual(JSON.parse(JSON.stringify(flat(shown.menu))),['初期設定']);
{const real=PropertiesService.getScriptProperties;PropertiesService.getScriptProperties=()=>{throw Error('x')};onOpen();PropertiesService.getScriptProperties=real;assert.equal(flat(shown.menu).join(),'初期設定,運営パネル,曲順検討');}
for(const x of shown.menu.items.flatMap(x=>x.items||[x]))if(x!=='-')assert.equal(typeof this[x[1]],'function',x[1]);
assert.throws(()=>rows_('練習'),/スプレッドシートの初期設定が済んでいません/);assert.throws(()=>merge_([]),/スプレッドシートの初期設定が済んでいません/);
// 初期化できない表は、理由ごとに分けて止める
const S0=book.sheets;
book.sheets=[S0[0],{getName:()=>'練習'},{getName:()=>'団員'}];assert.throws(()=>setup_(true),/同じ名前のタブがあります（「練習」「団員」）/);assert(settingsState_().block.includes('同じ名前のタブ'));
// ほかのタブは、いくつあっても入力があってもよい
book.sheets=[S0[0],{getName:()=>'メモ',getLastRow:()=>3},{getName:()=>'練習予定'}];blank_(book,'','');assert.equal(settingsState_().block,'');book.sheets=S0;
// 前に使った表の「設定の控え」だけが残っていても止めない。別の用途の同名タブなら止める
tables.設定の控え=[['項目','値'],['TITLE','前の団体']];blank_(book,'','');assert.equal(settingsState_().block,'');tables.設定の控え=[['自分のメモ']];assert.throws(()=>blank_(book,'',''),/「設定の控え」/);delete tables.設定の控え;
book.id='abcdefghijklmnop';assert.throws(()=>setup_(false),/SOURCE_SHEET（前のスプレッドシート）に指定されています/);
props.SOURCE_SHEET='qrstuvwxyzabcdefg';assert.throws(()=>setup_(true),/FORM_SHEET（フォームの回答先）に指定されています/);props.SOURCE_SHEET='https://docs.google.com/spreadsheets/d/abcdefghijklmnop/edit';book.id=1;
assert.equal(Object.keys(tables).length,0);
// 途中で失敗したら、作ったタブと db を消して戻す
const DV=SpreadsheetApp.newDataValidation;SpreadsheetApp.newDataValidation=()=>{throw Error('模擬の失敗')};
assert.throws(()=>setup_(true),/作ったタブを消して元に戻しました.*模擬の失敗/);assert.equal(Object.keys(tables).length,0);assert(!prop_().getProperty("db"));
SpreadsheetApp.newDataValidation=DV;
book.setup=true;setup_(false);book.setup=false;
assert.throws(()=>setup_(true),/このスプレッドシートは初期化済みです/);book.id=2;assert.throws(()=>setup_(false),/別のスプレッドシートで初期化済みです/);book.id=1;
// 段階・処理の列は初期化時にプルダウン（一覧外は入力不可）
assert.deepEqual(Array.from(tables.練習.rules[11].list),['開催未定','詳細未定','詳細確定','中止']);assert.equal(tables.練習.rules[11].allowInvalid,false);assert.equal(tables.練習.rules[11].from,2);
assert.deepEqual(Array.from(tables.エントリー.rules[8].list),['未確認','要確認（重複の疑い）','登録する','登録しない','登録済（自動）']);assert.equal(tables.団員[0][9],'順序強制');{const R=tables.団員.rules[10];assert.equal(R.allowInvalid,false);assert.deepEqual(['1','12','-1','1.5','１','○','a','1 2','2026/1/1'].filter(x=>R.list.includes(x)),['1','12','-1','1.5','１']);}
// エントリーは一番左。処理が済んだ行（登録済（自動）・登録しない）は灰色
assert.deepEqual(Object.keys(tables).slice(0,6).map(k=>tables[k].at0),[0,1,2,3,4,5]);
// 設定の控えは隠しタブ。共通パスワードと Notion の接続情報は入れない
assert.deepEqual(Object.keys(tables)[6],'設定の控え');assert.equal(tables.設定の控え.hidden,true);assert(!JSON.stringify(tables.設定の控え).includes(props.GROUP_PASSWORD));assert(!KEEP_KEYS_.some(k=>/PASSWORD|NOTION|TOKEN/.test(k)));assert.equal(tables.設定の控え.find(r=>r[0]==='COMPOSER_2')[1].trim(),'ウェッツェル');
assert.equal(Object.keys(tables)[0],'エントリー');
assert.equal(tables.エントリー.formats.length,1);assert.equal(tables.エントリー.formats[0].formula,'=OR($H2="登録済（自動）",$H2="登録しない")');assert.equal(tables.エントリー.formats[0].bg,'#f3eeed');
// 旧版の段階の値（保留・募集・確定）も同じ意味として読む
// 旧版のプルダウンが付いた練習タブ: Notion同期の前に新しい一覧へ切り替え、旧い値を書き換える（一覧外は書き込めない）
{const R=tables.練習.rules[11],P=tables.練習.map(r=>r[10]);const old={...R,list:['保留','募集','確定','中止'],help:'保留・中止: 団員に表示しない／募集: 出欠を集める／確定: 曲枠と曲ごとの出欠を表示'};
tables.練習.rules[11]=old;tables.練習[1][10]='募集';assert.throws(()=>book_().getSheetByName('練習').getRange(2,11,1,1).setValues([['開催未定']]),/保留・中止: 団員に表示しない/);
assert.equal(upgradePhases_(book_().getSheetByName('練習')),true);assert.deepEqual(Array.from(tables.練習.rules[11].list),['開催未定','詳細未定','詳細確定','中止']);assert.equal(tables.練習[1][10],'詳細未定');
assert.equal(upgradePhases_(book_().getSheetByName('練習')),false);
tables.練習.rules[11]=old;tables.練習[1][10]='確定';merge_([]);assert.equal(tables.練習[1][10],'詳細確定');assert.deepEqual(Array.from(tables.練習.rules[11].list),Array.from(R.list));
tables.練習.forEach((r,k)=>{if(k)r[10]=P[k]});}
assert.equal(phase_('保留'),'開催未定');assert.equal(phase_('募集'),'詳細未定');assert.equal(phase_(' 確定 '),'詳細確定');assert.equal(phase_('中止'),'中止');assert.equal(phase_('詳細確定'),'詳細確定');
assert.equal(Object.keys(tables.練習.rules).length,1);
onOpen();assert.equal(flat(shown.menu).join(),'運営パネル,曲順検討');
for(const x of shown.menu.items.flatMap(x=>x.items||[x]))if(x!=='-')assert.equal(typeof this[x[1]],'function',x[1]);
sync_();sync_();
assert.deepEqual(Object.keys(tables),[...TABS_,KEEP_]);assert.equal(tables.団員.length,6);assert.equal(tables.練習.length,2);assert.equal(tables.エントリー.length,3);assert.equal(tables.エントリー[2][7],'要確認（重複の疑い）');
tables.エントリー[1][7]='登録する';approve_();approve_();assert.equal(tables.団員.length,7);
// フォーム送信時の自動取り込み: 設定は1つだけ。登録済みトリガーのIDがある呼び出しだけ取り込む
assert.equal(formTriggerOff_(),0);assert.equal(formTrigger_(),0);assert.equal(formTrigger_(),0);assert.equal(triggers.length,1);assert.equal(triggers[0].h,'onFormResponse');assert.equal(triggers[0].src,'abcdefghijklmnop');
{const n=tables.エントリー.length;form.push(['自動','じどう','チェロ','5']);
for(const e of [undefined,{},{triggerUid:''},{triggerUid:'uid999'},{triggerUid:1},triggers[0].id])onFormResponse(e);assert.equal(tables.エントリー.length,n);
onFormResponse({triggerUid:triggers[0].id});assert.equal(tables.エントリー.length,n+1);assert.equal(tables.エントリー.at(-1)[2],'自動');onFormResponse({triggerUid:triggers[0].id});assert.equal(tables.エントリー.length,n+1);
assert.equal(formTriggerOff_(),1);assert.equal(triggers.length,0);form.pop();
props.FORM_SHEET='';assert.throws(()=>formTrigger_(),/FORM_SHEET を確認してください/);assert.equal(triggers.length,0);props.FORM_SHEET='abcdefghijklmnop';
tables.エントリー.splice(n);}
tables.団員.find(r=>r[1]==='追加')[8]='2026-12-22';form.push(['追加','ついか','ホルン','3']);sync_();assert.equal(tables.エントリー.at(-1)[7],'要確認（重複の疑い）');assert.equal(tables.団員.length,7);
// パートマスタ: 標準14パート。引き継ぎでは前の管理表のものをそのまま写す
assert.equal(tables.パート.length,15);assert.deepEqual(Array.from(tables.パート[0]),['パート名','セクション','乗り番の入力']);
assert(!tables.パート.rules[2]);assert(tables.パート.rules[3]);
assert.deepEqual(tables.団員.slice(1).map(r=>r[3]),['フルート','ホルン','ホルン','打楽器','ヴァイオリン','チェロ']);assert.equal(tables.団員[3][1],'追加');
// フォームの「13. 打楽器」「１．ヴァイオリン」は番号を無視して照合し、パートタブの名前で登録する
assert.equal(tables.パート[11][0],'ヴァイオリン');tables.パート[11][0]='1. ヴァイオリン';
tables.エントリー.push(['r1','9','架空 甲','かくう こう','13. 打楽器','','','登録する','m-a','',''],['r2','10','架空 乙','かくう おつ','１．ヴァイオリン','','','登録する','m-b','','']);
approve_();assert.equal(tables.団員.find(r=>r[0]==='m-a')[3],'打楽器');assert.equal(tables.団員.find(r=>r[0]==='m-b')[3],'1. ヴァイオリン');
tables.エントリー.push(['r3','11','架空 丙','かくう へい','エレキギター','','','登録する','m-c','','']);assert.throws(()=>approve_(),/パート「エレキギター」がパートタブにありません/);tables.エントリー.pop();
// エントリーを団員に反映: 結果を表示する。I列が空ならIDを作る。誤りが1行でもあれば何も書き込まない
{const n=tables.団員.length,before=tables.団員.slice();let r=approve_();assert.deepEqual([r.added,r.known],[0,0]);assert(shown.toast.includes('「登録する」の行はありませんでした'));
tables.エントリー.push(['r4','12','架空 丁','かくう てい','ホルン','','','登録する','','','']);r=approve_();assert.equal(r.added,1);assert.deepEqual(Array.from(r.rows),[3]);assert(shown.toast.includes('1 人を追加しました（3 行目）'));
const q4=tables.エントリー.at(-1);assert(q4[8]);assert.equal(q4[7],'登録済（自動）');assert.equal(tables.団員[2][0],q4[8]);assert.equal(tables.団員[2][1],'架空 丁');
tables.エントリー.push(['r5','13','架空 戊','かくう ぼ','フルート','','','登録する','m-e','',''],['r6','14','架空 己','かくう き','ハープ','','','登録する','m-f','','']);
assert.throws(()=>approve_(),/パート「ハープ」がパートタブにありません.*どの行も登録していません/);assert.equal(tables.団員.length,n+1);assert.equal(tables.エントリー.at(-2)[7],'登録する');
tables.エントリー.at(-1)[2]='架空 戊';tables.エントリー.at(-1)[3]='';tables.エントリー.at(-1)[4]='チェロ';shown.answer='cancel';assert(approve_().canceled);shown.answer='ok';assert(shown.alert.includes('今回いっしょに登録する人: 架空 戊（フルート）'));assert.equal(tables.団員.length,n+1);assert.equal(tables.エントリー.at(-1)[7],'登録する');
tables.エントリー.pop();r=approve_();assert.equal(r.added,1);assert.equal(tables.団員[1][0],'m-e');
tables.エントリー.push(['r7','15','架空 戊','かくう ぼ','フルート','','','登録する','m-e','','']);r=approve_();assert.deepEqual([r.added,r.known],[0,1]);assert(shown.toast.includes('既に団員にいる 1 人'));
// 「登録済（自動）」なのに団員にいない行（手で選んだ誤操作）は登録せずに知らせる
tables.エントリー.push(['r8','16','架空 庚','かくう こう2','ホルン','','','登録済（自動）','m-g','','']);r=approve_();assert.deepEqual(Array.from(r.stray),[tables.エントリー.length]);assert.equal(r.added,0);
assert(shown.toast.includes('「登録済（自動）」ですが団員タブにいません'));assert(!tables.団員.some(x=>x[0]==='m-g'));
tables.エントリー.at(-1)[7]='登録する';r=approve_();assert.equal(r.added,1);assert.equal(r.stray.length,0);
tables.エントリー.splice(-4);tables.団員.splice(0,tables.団員.length,...before);}
// 退団・休団・復帰: 登録済の人を「登録しない」にすると辞退日に実行日、「登録する」に戻すと空になる。行とIDは残す
{const T=tables.団員,E=tables.エントリー,keepT=T.map(r=>r.slice()),keepE=E.map(r=>r.slice()),day=today_();
E.push(['w1','20','架空 退','かくう たい','ホルン','','','登録する','m-w','','']);approve_();const m=()=>T.find(r=>r[0]==='m-w'),n=T.length,q=E.at(-1),gone=()=>T.filter(x=>x[8]===day).length,g=gone();m()[4]='1st';
assert(roster('test').some(p=>p.id==='m-w'));q[7]='登録しない';
shown.alert='';shown.answer='cancel';let r=approve_();assert(r.canceled);assert.equal(m()[8],'');assert(shown.alert.includes('架空 退（ホルン）'));
// 退団と新規登録が同時でも、行がずれずに正しい人へ入る
shown.answer='ok';E.push(['w2','21','架空 新','あ','フルート','','','登録する','m-n','','']);r=approve_();assert.deepEqual([r.added,Array.from(r.left).join()],[1,'架空 退']);
assert.equal(m()[8],day);assert.equal(m()[4],'1st');assert.equal(T.length,n+1);assert.equal(gone(),g+1);assert.equal(q[7],'登録しない');assert(!roster('test').some(p=>p.id==='m-w'));assert(shown.toast.includes('退団・休団: 架空 退（1 人'));
// もう一度実行しても確認は出ず、手で直した辞退日も変わらない
m()[8]='2026-01-05';shown.alert='';r=approve_();assert.equal(shown.alert,'');assert.equal(r.left.length,0);assert.equal(m()[8],'2026-01-05');
// 退団中の人がフォームを再送信したら、復帰の手順を知らせる
E.push(['w3','22','架空 退','かくう たい','ホルン','','','登録する','m-x','','']);shown.answer='cancel';assert(approve_().canceled);assert(shown.alert.includes('退団・休団の日が入っている団員: 架空 退（ホルン）'));E.at(-1)[7]='登録しない';shown.alert='';shown.answer='ok';approve_();assert.equal(shown.alert,'');E.pop();
q[7]='登録する';r=approve_();assert.deepEqual([r.added,r.known,Array.from(r.back).join()],[0,0,'架空 退']);assert.equal(m()[8],'');assert.equal(q[7],'登録済（自動）');assert(roster('test').some(p=>p.id==='m-w'));
// 同姓同名の別人: 確認して登録でき、以後はIDで別々に扱う。同じ人の再回答を「登録しない」にしても本人は退団にならない
E.push(['w4','23','架空 退','かくう たい','フルート','','','登録する','m-y','','']);shown.alert='';r=approve_();assert.equal(r.added,1);assert(shown.alert.includes('既にいる団員: 架空 退（ホルン）'));assert.equal(T.filter(x=>x[1]==='架空 退').length,2);
shown.alert='';approve_();assert.equal(shown.alert,'');
E.push(['w5','24','架空 退','かくう たい','ホルン','','','登録しない','m-z','','']);assert.equal(approve_().left.length,0);E.pop();
E.at(-1)[7]='登録しない';approve_();assert.equal(T.find(x=>x[0]==='m-y')[8],day);assert.equal(m()[8],'');
// 登録済の人の氏名・かな・パートをエントリーで直し、「登録する」に戻すと団員に反映する。ID・乗り番・参加開始日は残る
q[4]='13. 打楽器';q[2]='架空 改';approve_();assert.equal(m()[3],'ホルン');q[7]='登録する';
shown.answer='cancel';assert(approve_().canceled);assert.equal(m()[3],'ホルン');assert.equal(q[7],'登録する');shown.answer='ok';
{const start=m()[7];r=approve_();assert.deepEqual([r.added,r.known,Array.from(r.changed).join()],[0,0,'架空 改']);assert(shown.alert.includes('氏名: 架空 退 → 架空 改'));assert(shown.alert.includes('パート: ホルン → 打楽器'));
assert.deepEqual([...m()].slice(0,5),['m-w','架空 改','かくう たい','打楽器','1st']);assert.equal(m()[7],start);assert.equal(q[7],'登録済（自動）');assert(shown.toast.includes('内容を更新: 架空 改（1 人）'));}
// 変更がなければ確認しない。かなが空なら団員のかなを残す。無いパートなら何も書かない
q[7]='登録する';q[3]='';shown.alert='';r=approve_();assert.equal(shown.alert,'');assert.equal(r.known,1);assert.equal(m()[2],'かくう たい');
q[7]='登録する';q[4]='ハープ';assert.throws(()=>approve_(),/パート「ハープ」がパートタブにありません/);assert.equal(m()[3],'打楽器');
// 復帰と内容の更新は同時にできる
q[4]='ホルン';m()[8]=day;r=approve_();assert.deepEqual([r.known,r.back.length,r.changed.length],[0,1,1]);assert.equal(m()[8],'');assert.equal(m()[3],'ホルン');
// 同じ団員IDの「登録済（自動）」が残っていれば、コピーした行を「登録しない」にしても退団にしない
E.push([...q]);E.at(-1)[7]='登録しない';assert.equal(approve_().left.length,0);assert.equal(m()[8],'');E.pop();
// 確認している間に同じ氏名の人が増えたら、登録せずに止める
E.push(['w6','25','架空 間','あいだ','ホルン','','','登録する','m-p','','']);E.push(['w7','26','架空 間','あいだ','チェロ','','','登録する','m-q','','']);
{const ui=SpreadsheetApp.getUi,k=T.length;SpreadsheetApp.getUi=()=>({...ui(),alert:()=>{T.push(['m-r','架空 間','あいだ','フルート','','','','','','','']);return 'ok'}});
assert.throws(()=>approve_(),/確認している間に、エントリーか団員が変わりました/);SpreadsheetApp.getUi=ui;assert.equal(T.length,k+1);T.pop();}
// 同じ団員IDの行を2つ登録しない
E.at(-1)[8]='m-p';assert.throws(()=>approve_(),/団員ID（I列）が、ほかの「登録する」の行と同じです/);assert(!T.some(x=>x[0]==='m-p'));E.splice(-2);
// 手で入れた日付は「/」や1桁の月日でも読む
const [y,mo,d]=day.split('-').map(Number);m()[8]=y+'/'+mo+'/'+d;assert(!roster('test').some(p=>p.id==='m-w'));assert.equal(day_('2027/1/5'),'2027-01-05');
T.splice(0,T.length,...keepT);E.splice(0,E.length,...keepE);}
// 団員に反映するときの並び: パートタブの順、同じパートはかな順（濁点・小書き・カタカナ・空白を区別しない、空は最後）
{const T=tables.団員,E=tables.エントリー,keepT=T.slice(),keepE=E.slice();
const run=(old,add)=>{T.splice(1,T.length,...old.map(([n,k,p,l])=>[n&&'id-'+n,n,k,p,'○','','','','',l||'','']));E.splice(1,E.length,...add.map(([n,k,p],i)=>['z'+i,'',n,k,p,'','','登録する','id-'+n,'','']));const r=approve_();return {names:T.slice(1).map(x=>x[1]).join(''),rows:Array.from(r.rows)}};
const fl='フルート',ob='オーボエ',vc='チェロ',L='○';
// 空の団員タブ: 全員が順に並ぶ
let r=run([],[['子','わだ',vc],['丑','',fl],['寅','ガトウ',fl],['卯','かとう じ',fl],['辰','きっか',fl],['巳','きつき',fl],['午','いとう',ob],['未','かわい',fl]]);assert.equal(r.names,'寅卯未辰巳丑午子');assert.deepEqual(r.rows,[2,3,4,5,6,7,8,9]);
assert(shown.toast.includes('8 人を追加しました（2〜9 行目）'));
// 既にいる人も含めて並べ替える。行の中身は一緒に動き、順位用の列は残らない
r=run([['丙','いとう',vc],['乙','たなか',fl],['首','やまだ',fl],['甲','あおき',fl]],[['子','さとう',fl],['卯','えだ',ob],['辰','あさの',vc]]);assert.equal(r.names,'甲子乙首卯辰丙');assert.deepEqual(r.rows,[3,6,7]);assert(shown.toast.includes('名簿を並べ替えました'));
assert.deepEqual(T.find(x=>x[1]==='乙').slice(0,5),['id-乙','乙','たなか',fl,'○']);assert(T.every(x=>x.length===11));
// 登録する人がいなくても並べ替える。並びが正しければ何もしない
r=run([['乙','たなか',fl],['甲','あおき',fl]],[]);assert.equal(r.names,'甲乙');assert.deepEqual(r.rows,[]);approve_();assert(!shown.toast.includes('並べ替え'));
// 空行は最後、パートが不明の人はその前
r=run([['謎','あ','不明'],['','',''],['丙','いとう',vc]],[['子','さとう',vc]]);assert.equal(r.names,'丙子謎');assert.deepEqual(r.rows,[3]);assert.equal(T[4][0],'');
// 順序強制: パートの中で、数字の小さい順（文字としての順ではない）、空欄はその後ろにかな順。同じ数字はかな順
const num=[['甲','あおき',fl],['十','いとう',fl,'10'],['二','やまだ',fl,'２'],['同','たなか',fl,'2'],['零','わだ',fl,'0'],['丙','いとう',vc],['長','わだ',vc,'1']];
r=run(num,[['子','あい',fl]]);assert.equal(r.names,'零同二十子甲長丙');assert.equal(T[1][9],'0');assert(!shown.toast.includes('数字でない'));
r=run([['甲','あおき',fl],['乙','たなか',fl,'前'],['丁','わだ',fl,'3']],[]);assert.equal(r.names,'丁甲乙');assert(shown.toast.includes('順序強制が数字でないため、空欄と同じに並べました: 乙'));
// 交互の背景色: 初期化で付く。無ければ反映時に付け、既にあれば触らない。付けられなくても反映は止まらない
assert.deepEqual([T.bands.length,T.bands[0].from,T.bands[0].cols,T.bands[0].head,T.bands[0].second],[1,2,11,false,'#f8eeec']);
T.bands[0].second='#123456';approve_();assert.equal(T.bands[0].second,'#123456');T.bands=[];approve_();assert.equal(T.bands[0].second,'#f8eeec');
{const B=SpreadsheetApp.BandingTheme,w=console.warn;let n=0;T.bands=[];console.warn=()=>n++;delete SpreadsheetApp.BandingTheme;r=run([['乙','たなか',fl],['甲','あおき',fl]],[]);assert.equal(r.names,'甲乙');assert.equal(n,1);SpreadsheetApp.BandingTheme=B;console.warn=w;}
// 旧版の列: 空の「予備1」と「パトリ」は「順序強制」に切り替え、○ は 1 にする。予備1に入力があれば変えずに知らせ、数字としても読まない
T[0][9]='予備1';delete T.rules;run([['甲','あおき',fl]],[]);assert.equal(T[0][9],'順序強制');assert(T.rules[10].formula);
T[0][9]='パトリ';T.rules={10:{list:['○'],allowInvalid:false,from:2}};r=run([['甲','あおき',fl],['首','やまだ',fl,L],['副','たなか',fl,L]],[]);assert.equal(T[0][9],'順序強制');assert.equal(r.names,'副首甲');assert.deepEqual(T.slice(1).map(x=>x[9]),['1','1','']);
T[0][9]='予備1';r=run([['甲','あおき',fl],['首','やまだ',fl,'1']],[]);assert.equal(T[0][9],'予備1');assert.equal(r.names,'甲首');assert(shown.toast.includes('順序強制は使えません'));T[0][9]='順序強制';
T.splice(0,T.length,...keepT);E.splice(0,E.length,...keepE);}

assert.equal(partKey_('1st Violin'),'1stviolin');assert.equal(partKey_('01_フルート'),'フルート');assert.equal(partKey_(' 2 ヴィオラ'),'ヴィオラ');
const key={id:tables.団員[1][0],pass:'test'},d=loadData(key),id=d.events[0].id;
assert.deepEqual(Array.from(d.composers),['','ウェッツェル','']);
assert.equal(roster('test').find(m=>m.id==='m-b').section,'ヴァイオリン');assert.equal(d.people.find(m=>m.p==='ヴァイオリン').section,'ヴァイオリン');assert.deepEqual(Array.from(d.parts).slice(0,2),['フルート','オーボエ']);
// 打楽器なしの練習: ○の打楽器は外れ、鍵盤は残る。セクション不明は対象外
const noPerc={group:'木管, 金管, 弦',d:'2027-01-01'};
assert(!eligible_({section:'打楽器'},noPerc));assert(eligible_({section:'打楽器'},{...noPerc,group:'打楽器'}));assert(eligible_({section:'中低弦'},noPerc));assert(!eligible_({section:''},noPerc));assert(!eligible_({section:'ヴァイオリン'},{...noPerc,group:'木管'}));
for(const [g,v,l] of [['弦',true,true],['中低弦',false,true],['ヴァイオリン',true,false],['木管, 中低弦',false,true],['中低弦, 弦',true,true],['',false,false]]){assert.equal(called_(g,'ヴァイオリン'),v,g);assert.equal(called_(g,'中低弦'),l,g)}
// パートマスタの誤りは、直す場所を示して止める
tables.パート.push(['ヴァイオリン','ヴァイオリン','']);assert.throws(()=>loadData(key),/同じパートが2つあります（「1. ヴァイオリン」と「ヴァイオリン」）/);tables.パート.pop();
for(const v of ['','木管, 金管','木管、','a,b']){tables.パート[1][1]=v;assert.throws(()=>loadData(key),/パートタブ「フルート」のセクションを/,v)}tables.パート[1][1]='木管';
// セクションは自由に決められる。画面の選択肢はパートタブの順で、団員がいるものだけ。対象は名前全体で照合する
{const P=tables.パート,was=P.map(x=>[...x]),T=tables.練習[1],g=T[6],at=T[1],row=n=>P.find(x=>x[0]===n),stray=()=>JSON.parse(JSON.stringify(strayTargets_()));row('打楽器')[1]='打楽器';row('鍵盤')[1]='打楽器・鍵盤';row('フルート')[1]='フルート属';
const x=loadData(key);assert.equal(x.sections[0],'フルート属');assert(!x.sections.includes('打楽器・鍵盤'));assert.deepEqual([...x.sections],[...plannerData_().sections]);assert.equal(sections_(parts_()).includes('打楽器・鍵盤'),true);
assert(!called_('打楽器・鍵盤','打楽器'));assert(!called_('打楽器','打楽器・鍵盤'));assert(called_('木管、打楽器・鍵盤\\n金管','打楽器・鍵盤'));assert(called_('木管，金管','金管'));
T[1]='2999-01-01';T[10]='詳細未定';T[6]='フルート属, 弦';assert.deepEqual(stray(),[]);T[6]='木官, 金管';assert.deepEqual(stray(),[{title:T[2],empty:false,names:['木官']}]);T[6]='';assert.equal(stray()[0].empty,true);T[10]='開催未定';assert.deepEqual(stray(),[]);T[10]='詳細未定';T[1]='2001-01-01';assert.deepEqual(stray(),[]);
T[6]=g;T[1]=at;P.splice(0,Infinity,...was)}
const ma=tables.団員.find(r=>r[0]==='m-a');ma[3]='ハープ';assert.throws(()=>loadData(key),/パート「ハープ」（団員ID m-a）がパートタブにありません/);ma[3]='打楽器';
const P=tables.パート;delete tables.パート;assert.throws(()=>loadData(key),/パートタブがありません/);tables.パート=P;assert(loadData(key));
assert.deepEqual(Array.from(d.songs),['序曲','組曲','交響曲']);
assert.throws(()=>loadData('bad'));
const e=d.events[0],batch=[{id,revision:JSON.stringify([e.d,e.time,e.phase,e.slots,d.people[0].roles]),s:'出席',n:'private',c:{},v:d.answers[d.my+'/'+id]?.v||''}];
saveData(key,batch);assert.equal(tables.履歴.at(-1)[7],'2026-12-22 21:05:09');/* 保存日時は日本時間 */assert.throws(()=>saveData(key,batch));assert(!JSON.stringify(loadData({...key,id:tables.団員[2][0]})).includes('private'));
assert.throws(()=>roster('bad'));tables.練習[1][10]='詳細確定';assert(loadData(key).events[0].slots.length);assert.equal(loadData(key).answers[d.my+'/'+id].s,'出席');
const current=loadData(key),evt=current.events[0],req={...batch[0],revision:JSON.stringify([evt.d,evt.time,evt.phase,evt.slots,current.people[0].roles]),v:current.answers[d.my+'/'+id].v,c:{'組曲':'代奏'}};
assert.throws(()=>saveData(key,[{...req,c:{'序曲':'代奏'}}]));
assert.equal(saveData(key,[req]).answers[d.my+'/'+id].c['組曲'],'代奏');
// 保存の戻り値は、履歴を読み直した結果と同じ
{const now=loadData(key),ev2=now.events[0],r2={...req,s:'出席',c:{},revision:JSON.stringify([ev2.d,ev2.time,ev2.phase,ev2.slots,now.people[0].roles]),v:now.answers[d.my+'/'+id].v};
assert.deepEqual(JSON.parse(JSON.stringify(saveData(key,[r2]))),JSON.parse(JSON.stringify(loadData(key))));assert.deepEqual(loadData(key).answers[d.my+'/'+id].c,{});}
// 練習の「時間」が読み取れるときは、その間の到着・退出時刻だけを受け付ける。読み取れなければ制限しない
assert.deepEqual(Array.from(span_('9:30 〜 12:00')),['09:30','12:00']);for(const t of ['昼','','13:00-','17:00-13:00','25:00-26:00',undefined])assert.equal(span_(t),null);
{const T=tables.練習[1],H=tables.履歴,len=H.length,old=T[3];const send=(s,a,b)=>{const n=loadData(key),e=n.events.find(x=>x.id===id);return saveData(key,[{...req,s,a,b,c:{},v:n.answers[d.my+'/'+id].v,revision:JSON.stringify([e.d,e.time,e.phase,e.slots,n.people[0].roles])}]).answers[d.my+'/'+id]};
T[3]='13:00-17:00';for(const [s,a,b] of [['遅刻','12:55',''],['遅刻','13:00',''],['早退','','17:00'],['途中参加','14:00','18:00']])assert.throws(()=>send(s,a,b),/練習時間（13:00〜17:00）の中/);assert.equal(H.length,len);
assert.equal(send('遅刻','13:05','').a,'13:05');assert.equal(send('早退','','16:55').b,'16:55');assert.equal(send('遅刻','','').a,'');
T[3]='昼';assert.equal(send('遅刻','20:00','').a,'20:00');T[3]=old;H.length=len;}
// 最新の行だけを読む: 古い行の曲別JSONが壊れていても読み込める。下の行が最新
{const H=tables.履歴,keep=H.slice();H.splice(1,0,[d.my,id,'欠席','','','','{壊れた','','old','']);assert.equal(loadData(key).answers[d.my+'/'+id].s,'出席');
H.push([d.my,id,'遅刻','14:00','','','{}','','new','']);assert.equal(loadData(key).answers[d.my+'/'+id].s,'遅刻');assert.equal(loadData(key).answers[d.my+'/'+id].v,'new');
H.push([d.my,'no-such-event','出席','','','','{壊れた','','x','']);assert(loadData(key));H.length=0;H.push(...keep);}
const item={id:'notion1',title:'合奏-1',d:'2027-04-10',time:'昼',place:'a',teacher:'b',url:''};
merge_([item]);assert.equal(tables.練習.length,3);tables.練習.at(-1)[10]='詳細未定';merge_([{...item,place:'c'}]);assert.equal(tables.練習.at(-1)[4],'c');assert.equal(tables.練習.at(-1)[10],'詳細未定');merge_([{...item,time:'13:00-15:00'}]);assert.equal(tables.練習.at(-1)[10],'開催未定');assert.equal(tables.練習.length,3);
tables.練習[1][10]='詳細未定';const name=tables.団員[1][1];tables.団員[1][1]='</script><b>x';
const pd=plannerData_();assert.equal(pd.events.length,1);assert.equal(pd.answers[d.my+'/'+id].s,'出席');assert(!('c' in pd.answers[d.my+'/'+id]));assert(!JSON.stringify(pd).includes('private'));assert(!JSON.stringify(pd).includes('<b>x'));assert(pd.people.every(m=>pd.sections.includes(m.section)));
planner_();assert.equal(shown.sidebar.file,'Admin');assert(shown.sidebar.content.startsWith('<script>boot('));assert.equal(shown.sidebar.content.split('</script>').length,2);
tables.団員[1][1]=name;tables.練習[1][10]='詳細確定';assert.equal(plannerData_().events.length,0);tables.練習[1][10]='募集';assert.equal(plannerData_().events.length,1);tables.練習[1][10]='確定';assert(loadData(key).events[0].slots.length);assert.equal(loadData(key).events[0].phase,'詳細確定');tables.練習[1][10]='詳細確定';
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
// 曲枠の曲の時刻の誤りは、該当の練習IDを示して止める。曲名と一致しない行は自由記入として見せるだけで、時刻も問わない
const A0=tables.練習[1][0];tables.時間割詳細.push([A0,'休憩','','25:00']);assert(loadData(key).events.find(e=>e.id===A0).slots.some(r=>r[0]==='休憩'));tables.時間割詳細.pop();
tables.時間割詳細.push([A0,'序曲','14:00','13:00']);assert.throws(()=>loadData(key),/時間割の時刻（練習ID .+、序曲、14:00〜13:00）/);tables.時間割詳細.pop();assert(loadData(key));
// Googleカレンダー同期（差分更新）
assert.equal(loadData(key).calendar,props.CALENDAR_LINK);{const id=props.CALENDAR_ID;delete props.CALENDAR_ID;assert.equal(loadData(key).calendar,'');props.CALENDAR_ID=id;}props.CALENDAR_LINK='javascript:alert(1)';assert.equal(loadData(key).calendar,'');
calEvent('手動の予定',new Date(),new Date(),{},false);
const A=tables.練習[1][0],B=tables.練習[2][0],find=k=>calEvents.filter(x=>x.getTag('particuera')===k);
let r=calendarSync_();assert.equal(r.add,1);assert.equal(find(B).length,0);
const ev=find(A)[0];assert(!ev.allDay);assert.equal(ev.start.toISOString(),'2027-01-10T04:00:00.000Z');assert.equal(ev.end.toISOString(),'2027-01-10T08:00:00.000Z');
assert(ev.description.includes('13:00–14:00　序曲'));assert(ev.description.includes('14:15–15:00　ウェッツェル：組曲'));assert(!ev.description.includes('private'));
r=calendarSync_();assert.deepEqual([r.add,r.update,r.remove,r.keep],[0,0,0,1]);
tables.練習[1][4]='別ホール';r=calendarSync_();assert.equal(r.update,1);assert.equal(ev.location,'別ホール');assert.equal(find(A).length,1);
tables.練習[1][10]='詳細未定';r=calendarSync_();assert.equal(r.update,1);assert(ev.title.endsWith('（詳細未定）'));assert(!ev.description.includes('序曲'));tables.練習[1][10]='詳細確定';calendarSync_();
tables.練習[2][10]='詳細未定';tables.練習[2][3]='昼';r=calendarSync_();assert.equal(r.add,1);assert(find(B)[0].allDay);
tables.練習[2][3]='10:00-12:00';r=calendarSync_();assert.deepEqual([r.add,r.remove],[1,1]);assert(!find(B)[0].allDay);
tables.練習[2][10]='開催未定';r=calendarSync_();assert.equal(r.remove,1);assert.equal(find(B).length,0);
calEvent('重複',new Date(),new Date(),{},false).setTag('particuera',A);r=calendarSync_();assert.equal(r.remove,1);assert.equal(find(A).length,1);
const day0=tables.練習[1][1];tables.練習[1][1]='2027/1/10';r=calendarSync_();assert.deepEqual(Array.from(r.skipped),[]);assert.equal(find(A).length,1);tables.練習[1][1]='1/10';r=calendarSync_();assert.deepEqual(Array.from(r.skipped),[A]);assert.equal(find(A).length,1);tables.練習[1][1]=day0;
assert(calEvents.some(x=>x.title==='手動の予定'));
props.CALENDAR_ID='';assert.throws(()=>calendarSync_());props.CALENDAR_ID='other@group.calendar.google.com';assert.throws(()=>calendarSync_());
// Notion同期: ロールアップが空なら件数を表示し、値があれば取り込む（架空のページ）
Object.assign(props,{NOTION_ENABLED:'YES',NOTION_TOKEN:'x',NOTION_SOURCE_ID:'0123456789abcdef0123456789abcdef'});
const roll=a=>({type:'rollup',rollup:{type:'array',function:'show_original',array:a}}),page=(id,place,d='2027-05-01',t='13:00-17:00')=>({id,properties:{Name:{type:'title',title:[{plain_text:'合奏 N'}]},日付:{type:'date',date:{start:d}},時間:{type:'rich_text',rich_text:[{plain_text:t}]},会場名:roll(place),アクセス:{type:'url',url:''},指揮者:roll([{type:'title',title:[{plain_text:'指揮D'}]}]),打楽器:{type:'checkbox',checkbox:true}}});
notion.results=[page('n-1',[]),page('n-2',[{type:'title',title:[{plain_text:'市民ホール'}]}])];
let ns=syncNotion_();assert.equal(ns.emptyRollup['会場名'],1);assert(!ns.emptyRollup['指揮者']);assert(shown.toast.includes('「会場名」1件'));assert(shown.toast.includes('接続を追加'));
const n2=tables.練習.find(r=>r[11]==='n-2');assert.equal(n2[4],'市民ホール');assert.equal(n2[5],'指揮D');assert.equal(n2.length,13);
notion.results=[page('n-1',[{type:'rich_text',rich_text:[{plain_text:'小ホール'}]}])];ns=syncNotion_();assert.equal(Object.keys(ns.emptyRollup).length,0);assert(!shown.toast.includes('空'));assert.equal(tables.練習.find(r=>r[11]==='n-1')[4],'小ホール');
// 列を選んであればその列を使う。使わない列は、練習タブの今の値を残す
{Object.assign(props,{NOTION_COL_TITLE:'Name',NOTION_COL_DATE:'日付',NOTION_COL_TIME:'時間'});const row=()=>tables.練習.find(r=>r[11]==='n-1');row()[4]='手入力の会場';syncNotion_();assert.equal(row()[4],'手入力の会場');assert.equal(row()[5],'指揮D');assert.equal(row()[3],'13:00-17:00');
delete props.NOTION_COL_TIME;row()[3]='10:00-12:00';row()[10]='詳細未定';syncNotion_();assert.equal(row()[3],'10:00-12:00');assert.equal(row()[10],'詳細未定');
props.NOTION_COL_TIME='ない列';assert.throws(()=>syncNotion_(),/「ない列」列: 列がありません/);for(const k of Object.keys(props))if(k.startsWith('NOTION_COL_'))delete props[k];syncNotion_();assert.equal(row()[4],'小ホール');}
// 使わなくなった列（打楽器）が残っている表は、読み違える前に止める。何も書き込まない
for(const [n,c,h] of [['練習',7,'打楽器'],['パート',2,'打楽器なしの練習で除外']]){const T=tables[n],keep=T.map(r=>[...r]);T.forEach((r,i)=>r.splice(c,0,i?'':h));const was=JSON.stringify(tables);
for(const f of [()=>syncNotion_(),()=>loadData(key),()=>plannerData_(),()=>upgrade_(),()=>calendarItems_(),...(n==='練習'?[()=>panelState_(),()=>merge_([])]:[()=>parts_(),()=>upgradeParts_()])])if(n==='練習'||!String(f).includes('calendarItems_'))assert.throws(f,/使わなくなりました/,n+f);
assert.equal(JSON.stringify(tables),was);T.length=0;T.push(...keep)}
// 名称がなければ番号を付け、次の取り込みでも変えない。会場と同じ列をアクセスにも使うと、リンクだけを読む
{const keep=tables.練習.map(r=>[...r]),kr=notion.results,linked=[{type:'rich_text',rich_text:[{plain_text:'小ホール',href:'https://example.com/map'}]}],plainPlace=[{type:'rich_text',rich_text:[{plain_text:'公民館'}]}],row=id=>tables.練習.find(r=>r[11]===id);
Object.assign(props,{NOTION_COL_DATE:'日付',NOTION_COL_PLACE:'会場名',NOTION_COL_URL:'会場名',NOTION_COL_TEACHER:'指揮者'});
const bun=page('a-2',plainPlace,'2027-06-01');bun.properties.指揮者=roll([{type:'title',title:[{plain_text:'弦分奏'}]}]);notion.results=[page('a-3',[],'2027-07-01'),bun,page('a-1',linked,'2027-05-20')];
let e=syncNotion_();assert.equal(e.emptyRollup.会場名,1);assert.deepEqual(['a-1','a-2','a-3'].map(i=>row(i)[2]),['練習-01','練習-02','練習-03']);assert.deepEqual([row('a-1')[4],row('a-1')[8],row('a-2')[4],row('a-2')[8]],['小ホール','https://example.com/map','公民館','']);for(const i of ['a-1','a-2'])assert.equal(row(i)[6],'木管, 金管, 打楽器, ヴァイオリン, 中低弦');assert(shown.toast.includes('新しい練習が 3 件'));assert.equal(panelState_().fresh,tables.練習.filter(r=>r[12]==='新規・対象確認'&&r[10]==='開催未定').length);assert(panelState_().fresh>=3);
row('a-2')[2]='手で直した名称';notion.results.push(page('a-4',[],'2027-05-01'));notion.results[0]=page('a-3',[],'2027-04-01');row('a-2')[6]='ヴァイオリン, 中低弦';{const P=tables.パート.map(x=>[...x]);tables.パート.splice(1,Infinity,['フルート','木管',''],['ホルン','金管',''],['クラリネット','木管','']);syncNotion_();tables.パート.splice(0,Infinity,...P)}assert.equal(row('a-4')[6],'木管, 金管');assert.equal(row('a-2')[6],'ヴァイオリン, 中低弦');assert(shown.toast.includes('新しい練習が 1 件'));syncNotion_();assert(!shown.toast.includes('新しい練習'));assert.deepEqual(['a-1','a-2','a-3','a-4'].map(i=>row(i)[2]),['練習-01','手で直した名称','練習-03','練習-04']);
props.NOTION_COL_TITLE='Name';notion.results[0].properties.Name.title=[];syncNotion_();assert.equal(row('a-3')[2],'練習-03');assert.equal(row('a-1')[2],'合奏 N');
for(const k of Object.keys(props))if(k.startsWith('NOTION_COL_'))delete props[k];notion.results=kr;tables.練習.length=0;tables.練習.push(...keep)}
// 同期後の練習タブは日付の昇順（同じ日は時間順）。見出し行は動かさず、IDは行と一緒に動く
const idOf=tables.練習.find(r=>r[11]==='n-1')[0];
notion.results=[page('n-1',[],'2027-05-01'),page('n-3',[],'2026-12-30'),page('n-4',[],'2027-03-03','18:00-21:00'),page('n-5',[],'2027-03-03','09:00-12:00')];syncNotion_();
const ds=tables.練習.slice(1).map(r=>r[1]+' '+r[3]);assert.deepEqual(ds,[...ds].sort());assert.equal(tables.練習[0][1],'日付');
assert.deepEqual(tables.練習.filter(r=>r[1]==='2027-03-03').map(r=>r[11]),['n-5','n-4']);assert.equal(tables.練習.find(r=>r[11]==='n-1')[0],idOf);
// 段階が「詳細未定」の練習は、旧い値「募集」と同じく団員画面に渡す
{const k=tables.練習.slice(1).map(r=>r[10]);for(const v of ['詳細未定','募集']){tables.練習.slice(1).forEach(r=>r[10]=v);const ev=loadData(key).events;assert.equal(ev.length,tables.練習.length-1);assert(ev.every(e=>e.phase==='詳細未定'))}tables.練習.slice(1).forEach((r,i)=>r[10]=k[i]);}
tables.団員[1][8]='2026-12-22';assert.throws(()=>loadData(key));console.log('migration, access, conflict, review OK',tables.履歴.length);
`,ctx);
// google.script.run から呼べる関数（末尾 _ なし）が意図せず増えていないか
const gs=fs.readFileSync('src/Code.gs','utf8');
assert.deepEqual([...gs.matchAll(/^function ([A-Za-z0-9]+)\(/gm)].map(m=>m[1]).sort(),['admin','doGet','loadData','onEdit','onFormResponse','onOpen','roster','saveData']);
const html=fs.readFileSync('src/Index.html','utf8'),nav=html.match(/<nav[^]*?<\/nav>/)[0];
// 目のマークはログインボタンの横幅指定（#app form button）より優先して入力枠の右端に置く
assert(!html.includes('location.reload'));
// 体験版だけの案内は、本番（trial が偽）のログイン画面には出ない
{const f=html.match(/function login\(\) \{[^]*?\n        \}/)[0],el={app:{}};vm.runInNewContext(f+';login()',{trial:false,$:k=>el[k],eye:()=>''});assert(el.app.innerHTML.startsWith('<article><h2>団員ログイン</h2>'));assert(!/cue|体験|value=/.test(el.app.innerHTML));}
// キャッチコピーはヘッダーのロゴの下、「練習出欠」の上
assert(/<img\s+id="logo"[^>]*><p class="tagline">すべての奏者に出番の合図を。<\/p><small id="brand"><\/small>\s*<h1>練習出欠<\/h1>/.test(html));
assert(/#app \.pw #eye\s*\{\s*position:\s*absolute;\s*right:\s*2px/.test(html));
assert.deepEqual([...nav.matchAll(/>([^<>]+)(?:<span id="left" hidden><\/span>)?<\/button>/g)].map(m=>m[1]),['練習予定','全体の出欠','自分の出欠']);
// ロゴはヘッダーに埋め込み、外部ファイルや外部URLを参照しない（node scripts/embed-logo.cjs で生成）
for(const page of [html,fs.readFileSync('src/Admin.html','utf8')]){
 assert(/<header>[^]*?<img\s+id="logo"\s+alt="PartiCuera"\s+src="data:image\/png;base64,[A-Za-z0-9+/=]{1000,}"/.test(page));
 assert(/<link\s+rel="icon"\s+href="data:image\/png;base64,/.test(page));assert(!page.includes('__LOGO')&&!page.includes('__ICON'));
 // 読み込む外部ファイル（画像・スクリプト・スタイル）はない。リンクはフッターのリポジトリだけ
 assert(![...page.matchAll(/\ssrc="([^"]*)"|<link[^>]*\shref="([^"]*)"/g)].some(m=>/^(?:https?:)?\/\//.test(m[1]||m[2])));
 assert.deepEqual([...page.matchAll(/\shref="(https?:[^"]*)"/g)].map(m=>m[1]),['https://github.com/kieastyr/particuera']);
 assert(/<footer[^>]*>[^]*Powered by <a\s+href="https:\/\/github\.com\/kieastyr\/particuera"\s+target="_blank"\s+rel="noopener noreferrer">PartiCuera<\/a>[^]*オーケストラの予定を一枚の総譜に。[^]*© 2026 Kai Kudo/.test(page));
}
// 配色表: 選択肢と同じテーマがそろい、案内ページ用の色も一致する。どのテーマでも白い文字と補助の文字が読める
{const css=fs.readFileSync('modules/shared/theme.css','utf8'),T=vm.runInNewContext(fs.readFileSync('modules/shared/rules.js','utf8')+';THEMES_'),lin=c=>(c/=255)<=.04045?c/12.92:((c+.055)/1.055)**2.4,lum=h=>[.2126,.7152,.0722].reduce((n,w,i)=>n+w*lin(parseInt(h.slice(1+i*2,3+i*2),16)),0),cr=(a,b)=>{const [x,y]=[lum(a),lum(b)].sort((p,q)=>q-p);return (x+.05)/(y+.05)};
const sets=Object.fromEntries([...css.matchAll(/\[data-theme=(\w+)\] \{([^}]*)\}/g)].map(m=>[m[1],Object.fromEntries([...m[2].matchAll(/--([\w-]+): ([^;\n]+)/g)].map(x=>[x[1],x[2]]))]));assert.deepEqual(Object.keys(sets),Object.keys(T));
for(const [k,v] of Object.entries(sets)){assert.deepEqual(Object.keys(v),Object.keys(sets.red),k);assert.deepEqual([v.main,v.deep],[T[k][1],T[k][2]],k);for(const [a,b] of [['#ffffff',v.main],['#ffffff',v.deep],[v.muted,v.bg],[v.link,v.bg],[v.tag,v.soft],[v.nav,v.navbg],[v.text,v.bg]])assert(cr(a,b)>=4.5,k+a+b)}
for(const [,c] of css.matchAll(/\.plan:nth[^{]*\{\s*--main: (#\w{6})/g))assert(cr('#ffffff',c)>=4.5,c);
for(const f of ['member','admin'])for(const m of fs.readFileSync('modules/'+f+'/style.css','utf8').matchAll(/var\(--([\w-]+)\)/g))assert(m[1] in sets.red,m[1]);}
const elements={},touchOn={},ui={confirm:()=>true,console,assert,window:{scrollTo(){}},document:{getElementById:id=>elements[id]??={focus(){},style:{}},querySelectorAll:()=>[],addEventListener:(t,f)=>touchOn[t]=f},touchOn};
vm.runInNewContext(html.split('<script>')[1].split('</script>')[0]+`
// パスワード欄の目のマーク: 送信せずに表示・非表示を切り替える
assert($('app').innerHTML.includes('<button type="button" id="eye" aria-label="パスワードを表示" aria-pressed="false" onclick="peek()">'));
{const at={};$('eye').setAttribute=(k,v)=>at[k]=v;$('pw').focus=()=>{};$('pw').type='password';
peek();assert.equal($('pw').type,'text');assert.equal(at['aria-pressed'],'true');assert.equal(at['aria-label'],'パスワードを隠す');assert(!$('eye').innerHTML.includes('M4 4l16 16'));
peek();assert.equal($('pw').type,'password');assert.equal(at['aria-pressed'],'false');assert($('eye').innerHTML.includes('M4 4l16 16'));}
assert.equal(loginError({message:'Error: 共通パスワードを確認してください'}),'共通パスワードを確認してください');assert.equal(loginError(undefined),'共通パスワードを確認してください');
assert.equal(loginError({message:'Exception: パートタブがありません'}),'読み込めませんでした: パートタブがありません（運営にお知らせください）');
// 体験版の入口: すぐ始めるボタンと、本番と同じログイン欄
assert($('app').innerHTML.includes('onclick="tryout()">体験を始める</button>'));assert($('app').innerHTML.includes('value="cue"'));tryout();assert.equal(me.id,'p0');assert.equal(view,'plan');logout();
// 架空データ: 開くたびに同じ。見せたい例がそろい、回答は規則に合っている
// 練習日は開いた日から決まる。どの曜日・月末・年末・うるう日に開いても、過去3件・今後6件で日付順に並ぶ
for(const t of ['2026-12-20','2026-12-21','2026-12-22','2026-12-23','2026-12-24','2026-12-25','2026-12-26','2026-12-31','2027-02-28','2028-02-29','2030-07-01']){const x=demo(t),ds=x.events.map(e=>e.d);
assert.equal(x.today,t);assert(ds.every(d=>/^\\d{4}-\\d\\d-\\d\\d$/.test(d)&&d!==t),t);assert.equal(ds.filter(d=>d<t).length,3,t);assert.equal(ds.length,9);assert.deepEqual(ds,ds.slice().sort());
const e1=x.events.find(e=>e.id==='e1');assert.equal(new Date(e1.d+'T12:00:00').getDay(),0);assert(e1.limit>t,t);assert(x.events.find(e=>e.id==='e3').limit<t,t);assert.equal(JSON.stringify(x.answers),JSON.stringify(demo('2026-12-23').answers));}
assert.equal(demo().today,localDate());
{const a=demo(),v=Object.entries(a.answers);assert.equal(a.people.length,30);assert.equal(new Set(a.people.map(m=>m.n)).size,30);assert(a.people.every(m=>a.sections.includes(m.section)));
for(const s of states)assert(v.some(([,x])=>x.s===s),s);assert(v.some(([,x])=>x.late));assert(v.some(([,x])=>x.c['組曲']==='代奏'));
for(const [k,x] of v){const [m,id]=k.split('/'),e=a.events.find(t=>t.id===id),[t0,t1]=(e.time||'13:00〜17:00').split('〜');assert(eligible_(a.people.find(p=>p.id===m),e),k);assert.equal(!!x.a,['遅刻','途中参加'].includes(x.s),k);assert.equal(!!x.b,['早退','途中参加'].includes(x.s),k);if(x.a)assert(x.a>t0&&x.a<(x.b||t1),k);if(x.b)assert(x.b>t0&&x.b<t1,k)}
const sum=id=>JSON.stringify(states.map(s=>v.filter(([k,x])=>k.endsWith('/'+id)&&x.s===s).length));assert.equal(new Set(a.events.map(e=>sum(e.id))).size,a.events.length);}
$('pw').value='cue';enter();$('member').value='p0';start();
// 練習予定は自分のセクションが選ばれた状態で開く。弦の団員には分奏2件（木管・金管）を出さない
assert.equal(planLayer,'中低弦');assert.equal(($('app').innerHTML.match(/<details class="plan">/g)||[]).length,7);
// 自分の回答のチップと、未回答の件数（未保存の変更も反映する）
assert($('app').innerHTML.includes('data-s="未回答">未回答</span></span></summary>'));assert.equal($('left').textContent,3);assert(!$('left').hidden);assert($('undo').hidden);
change(3,'欠席');assert.equal($('left').textContent,2);assert(!$('undo').hidden);assert(calendar().includes('data-s="欠席">欠席 （未保存）</span>'));
globalThis.confirm=()=>false;undo();assert.equal(dirty.size,1);globalThis.confirm=()=>true;undo();assert.equal(dirty.size,0);assert.equal(mine(D.events[3]).s,'');assert.equal($('left').textContent,3);assert($('undo').hidden);assert.equal($('msg').textContent,'変更を取り消しました');
// 過去の練習は未回答のままでも件数・一括出席に含めない（回答は後からでも変えられる）。当日は含める
{const old=D.answers['p0/e0'],t=D.today,i=D.events.findIndex(e=>e.id==='e0');delete D.answers['p0/e0'];switchTo('mine');assert.equal($('left').textContent,3);assert.equal($('count').textContent,'未回答 3 / 4件');
bulk();assert(!dirty.has('e0'));assert.equal(dirty.size,3);dirty.clear();past=true;assert(personal().includes('id="edit'+i+'"'));change(i,'出席');assert(dirty.has('e0'));assert.equal($('left').textContent,3);dirty.clear();past=false;
D.today=D.events[i].d;render();assert.equal($('left').textContent,4);D.today=t;D.answers['p0/e0']=old;switchTo('plan');}
planLayer='';render();assert.equal(($('app').innerHTML.match(/data-s="未回答"/g)||[]).length,3);assert($('app').innerHTML.includes('data-s="降り番">降り番</span>'));// 対象外の分奏2件にはチップを出さない
const plan=$('app').innerHTML;assert.equal(view,'plan');assert($('foot').hidden);assert.equal((plan.match(/<details class="plan">/g)||[]).length,9);assert(!/class="plan" open/.test(plan));assert(/<h3 class="month">\\d{4}年\\d{1,2}月</.test(plan));assert(plan.includes('シュルト：序曲'));assert(plan.includes('体験版では無効'));
D.calendar='https://calendar.google.com/calendar/u/0?cid=x';assert(calendar().includes('href="https://calendar.google.com/calendar/u/0?cid=x"'));assert(calendar().startsWith('<div class="planhead"><h2>練習予定</h2><a class="cal"'));assert(calendar().includes('<svg'));assert(!calendar().includes('calnote'));
{const keep=window.navigator;window.navigator={userAgent:'Mozilla/5.0 (Android 16; Mobile; rv:146.0) Gecko/146.0 Firefox/146.0'};const h=calendar();assert(!h.includes('href="https://calendar.google.com'));assert(h.includes('id="calnote" class="calnote" role="status" hidden'));assert(h.includes('パソコンで登録してください'));window.navigator=keep;}

assert($('who').innerHTML.includes('<button class="logout" onclick="logout()">ログアウト</button>'));D.calendar='';
// 練習1件分のコピー。会場の下に https のリンクだけを入れる
{const e={...demo().events.find(e=>e.id==='e4')};e.slots=[['開場','12:30','12:30'],['序曲','13:00','14:00']];assert(planText(e).endsWith('\\n12:30 開場\\n13:00〜14:00 序曲'),planText(e))}
{const e=D.events.find(x=>x.id==='e4'),d0=e.d,t0=e.time,T=o=>planText({...e,d:'2027-01-17',...o});assert.equal(T({url:'https://example.com/a?b=1&c=2'}),['1/17(日) 合奏 C　13:00〜17:00',e.place,'https://example.com/a?b=1&c=2','13:15〜14:30 交響曲','14:45〜15:45 組曲','15:45〜16:00 休憩','16:00〜16:45 序曲'].join('\\n'));
assert.equal(T({url:'javascript:1',time:'9:30-12:00',slots:[],d:'2027-10-05'}),'10/5(火) 合奏 C　09:30〜12:00\\n'+e.place);assert.equal(T({url:'',time:'',place:'',slots:[]}),'1/17(日) 合奏 C　時間未定\\n会場未定');assert(T({time:'昼'}).includes('　昼\\n'));
assert(calendar().includes('onclick="copyPlan(this)" data-id="e4">予定をコピー<'));
const box=()=>({hidden:true,lastElementChild:{focus(){},setSelectionRange(a,b){this.sel=[a,b]}}}),btn=()=>({dataset:{id:'e4'},textContent:'予定をコピー',focus(){},parentNode:{nextElementSibling:box()}}),timer=globalThis.setTimeout,nav=window.navigator;let later;globalThis.setTimeout=f=>later=f;
document.execCommand=()=>true;const b1=btn();copyPlan(b1);assert.equal(b1.textContent,'コピーしました');assert(b1.parentNode.nextElementSibling.hidden);assert.equal(b1.parentNode.nextElementSibling.lastElementChild.value,planText(e));later();assert.equal(b1.textContent,'予定をコピー');
document.execCommand=()=>false;window.navigator={clipboard:{writeText:async t=>{globalThis.copied=t}}};const b2=btn(),b3=btn();const p2=copyPlan(b2);window.navigator={};const p3=copyPlan(b3);window.navigator=nav;
globalThis.copyDone=Promise.all([p2,p3]).then(()=>{globalThis.setTimeout=timer;assert.equal(b2.textContent,'コピーしました');assert.equal(globalThis.copied,planText(e));assert(!b3.parentNode.nextElementSibling.hidden);assert.equal(b3.textContent,'予定をコピー')});}
// 練習予定から、その練習の全体の出欠へ移る。セクションは引き継ぎ、前の曲と絞り込みは残さない
{const keep=[layer,planLayer,selected,song,filter];planLayer='中低弦';switchTo('plan');assert($('app').innerHTML.includes('data-id="e4">この練習の出欠を見る<'));song='組曲';filter='欠席';openAll('e4');assert.deepEqual([view,selected,layer,song,filter],['all','e4','中低弦','','']);assert($('app').innerHTML.includes(D.events.find(e=>e.id==='e4').title));assert($('foot').hidden);[layer,planLayer,selected,song,filter]=keep;assert.equal($('top').className,'in');}
switchTo('mine');assert(!$('foot').hidden);assert.equal((document.getElementById('app').innerHTML.match(/<article/g)||[]).length,4);
assert.equal(nameP('1. ヴァイオリン'),'ヴァイオリン');assert.equal(nameP('１３．打楽器'),'打楽器');assert.equal(nameP('1st Violin'),'1st Violin');pick('');assert($('app').innerHTML.includes('>青山 澪</option>'));assert(!$('app').innerHTML.includes('コントラバス　青山'));
// 同じ氏名が複数いるときだけ、パートを添えて見分ける
{const keep=names;names=[{id:'x1',n:'同名 太郎',p:'フルート',section:'木管'},{id:'x2',n:'同名 太郎',p:'1. ヴァイオリン',section:'ヴァイオリン'},{id:'x3',n:'単独 花子',p:'ホルン',section:'金管'}];pick('');const h=$('app').innerHTML;
assert(h.includes('>同名 太郎（フルート）</option>'));assert(h.includes('>同名 太郎（ヴァイオリン）</option>'));assert(h.includes('>単独 花子</option>'));names=keep;}
pick('木管');assert(!$('app').innerHTML.includes('青山'));assert($('app').innerHTML.includes('波多野'));
change(3,'途中参加');assert($('edit3').innerHTML.includes('>遅刻かつ早退<'));assert(!$('edit3').innerHTML.includes('>途中参加<'));dirty.clear();
const mineView=personal();assert(mineView.includes('練習全体と同じ（未回答）'));assert(!mineView.includes('全体に従う'));assert(mineView.includes('ベーヴェン：交響曲'));
change(3,'遅刻');edit(3).a='14:00';save();switchTo('all');assert(overview().includes('合奏 B'));assert.equal(selected,'e1');assert(!overview().includes('30分'));assert(!overview().includes('曲順検討'));assert(overview().includes('対象'));layer='木管';assert(!overview().includes('青山'));switchTo('plan');assert(calendar().includes('木管分奏'));switchTo('mine');bulk();save();assert.equal($('count').textContent,'未回答 0 / 4件');assert.equal($('done').style.width,'100%');assert.equal(result(mine(D.events[3]),'交響曲',['交響曲','13:15','14:30']),'一部参加');assert(personal().includes('降り番'));override(6,0,'欠席');assert.equal(edit(6).c['序曲'],'欠席');override(6,0,'');assert(!edit(6).c['序曲']);
override(6,1,'代奏');save();layer='';switchTo('all');go('e4');{const h=overview(),e=D.events.find(t=>t.id==='e4');assert(h.includes('15:45 – 16:00　休憩'));assert(!h.includes('<option value="休憩"'));assert.equal(played(e).length,3);assert(!controls(D.events.indexOf(e)).includes('休憩'));const m={roles:['降り番','降り番','降り番']},x=blank();assert(allOff(m,e,x));assert(!allOff(m,{...e,slots:[['休憩','15:45','16:00']]},x))}song='組曲';render();assert(/コントラバス　<span class="nowrap">\\d . 2人 参加予定<.span><span class="nowrap">（うち代奏 1人）/.test(overview()));assert(overview().includes('フルート　<span class="nowrap">1 / 2人 参加予定</span><span class="nowrap">（うち代奏 1人）'));assert(!overview().includes('うち代奏 0人'));assert(overview().includes('>ラムース：組曲<'));assert.equal(result(ans(me,D.events[6]),song,null),'代奏');switchTo('mine');override(6,1,'降り番');save();assert(!ans(me,D.events[6]).c[song]);assert(allOff(me,{phase:'詳細確定',slots:[['組曲']]},blank()));assert(!off({roles:['','','']},'組曲'));
// 到着・退出は練習時間の中だけを15分単位で選ぶ。時間が決まっていなければ自由入力
{const e=D.events[3],keep=e.time,pickT=()=>controls(3);change(3,'途中参加');edit(3).a='';let h=pickT();assert(!h.includes('type="time"'));const list=()=>[...controls(3).split('退出予定')[0].matchAll(/<option value="([^"]+)"/g)].map(m=>m[1]);assert.equal(list().length,15);assert.equal(list()[0],'13:15');assert.equal(list().at(-1),'16:45');
// 半端な時刻に始まる・終わる練習でも、00・15・30・45分から選ぶ
e.time='13:50-15:10';assert.equal(list().join(),'14:00,14:15,14:30,14:45,15:00');e.time='9:45〜10:15';assert.equal(list().join(),'10:00');e.time=keep;for(const t of ['12:55','13:00','17:00'])assert(!h.includes('value="'+t+'"'));assert.equal(h.split('時刻未定</option>').length,3);
edit(3).a='12:30';h=pickT();assert(h.includes('<option value="12:30" selected>12:30（練習時間外）'));const before=dirty.size;save();assert.equal(dirty.size,before);assert($('msg').textContent.includes('の時刻が練習時間外です'));
edit(3).a='14:02';assert(pickT().includes('<option value="14:02" selected>14:02</option>'));
for(const t of ['昼','']){e.time=t;assert.equal(span_(e.time),null);assert.equal(pickT().split('type="time"').length,3);assert(!outside(e,'03:00'))}e.time=keep;dirty.clear();}
// 参加予定: 遅刻・早退も数え、欠席・未定・未回答は数えない。曲を選んだときは、その曲の時間にいない人を除く
{const x=(s,a='',b='',c={})=>({...blank(),s,a,b,c}),q=[['組曲','14:45','15:45']];
for(const s of ['出席','遅刻','早退','途中参加'])assert(joins(x(s),'',[]),s);for(const s of ['欠席','未定',''])assert(!joins(x(s),'',[]),s);
assert(joins(x('遅刻','15:00'),'組曲',q));assert(!joins(x('遅刻','16:00'),'組曲',q));assert(!joins(x('早退','','14:30'),'組曲',q));assert(joins(x('遅刻'),'組曲',q));
assert(joins(x('出席','','',{'組曲':'代奏'}),'組曲',q));assert(!joins(x('出席','','',{'組曲':'欠席'}),'組曲',q));assert(joins(x('遅刻','16:00'),'組曲',[]));}
// 全体の出欠: 練習のカード → セクション → 曲目の順。練習日とパートのプルダウンはない
layer='';switchTo('all');{const h=$('app').innerHTML,i=['id="pager"','class="layers"','<label>曲目'].map(x=>h.indexOf(x));assert(i.every((x,k)=>x>=0&&(!k||x>i[k-1])));assert(!h.includes('練習日<select'));assert(!h.includes('<label>パート'));assert(h.includes('4 / 9件'));}
song='序曲';filter='欠席';step(1);assert.equal(selected,'e2');assert.equal(song+filter,'');
go('h0');step(-1);assert.equal(selected,'h0');assert(/id="prev"[^>]* disabled/.test(overview()));go('e6');step(1);assert.equal(selected,'e6');assert(/id="next"[^>]* disabled/.test(overview()));
// 開くたびに直近の練習から。同じタブを押し直しただけなら動かさない。今日以降がなければ最後の練習
go('e5');switchTo('all');assert.equal(selected,'e5');switchTo('plan');switchTo('all');assert.equal(selected,'e1');
layer='金管';switchTo('plan');switchTo('all');assert.equal(selected,'e1');layer='';{const t=D.today;D.today=D.events.find(e=>e.id==='e2').d;switchTo('plan');switchTo('all');assert.equal(selected,'e2');D.today='2999-01-01';switchTo('plan');switchTo('all');assert.equal(selected,'e6');D.today=t;}
// 選んでいた練習が対象外のセクションに切り替えたら、その日以降の対象の練習に移る。前後の移動も対象の練習だけ
go('e2');layer='金管';assert(overview().includes('金管分奏'));assert.equal(selected,'e3');step(-1);assert.equal(selected,'e1');step(1);assert.equal(selected,'e3');
{const ev=D.events;D.events=ev.filter(e=>e.id==='e2');assert(overview().includes('該当する練習はありません'));D.events=ev;}
// スワイプ: 横に大きく動いたときだけ。縦スクロール・カードの外・小さな動きでは切り替えない
layer='';const swipe=(x,y,on=true)=>{touchOn.touchstart({touches:[{clientX:200,clientY:200}],target:{closest:()=>on}});touchOn.touchend({changedTouches:[{clientX:200+x,clientY:200+y}]})};
go('e1');swipe(-80,10);assert.equal(selected,'e2');swipe(80,10);assert.equal(selected,'e1');swipe(-80,60);swipe(-30,0);swipe(-80,0,false);assert.equal(selected,'e1');
// チップは回答ごとの色（data-s）で、決まった順に並ぶ
{const h=overview().split('<div class="stats">')[1].split('</div>')[0],k=[...h.matchAll(/data-s="([^"]+)"/g)].map(m=>m[1]);assert(k.length>2);assert.deepEqual(k,k.slice().sort((a,b)=>order.indexOf(a)-order.indexOf(b)));}
// ログアウトは再読み込みせず、状態を消してログイン画面に戻る。未保存の変更があれば確認する
change(3,'欠席');globalThis.confirm=()=>false;logout();assert(D);globalThis.confirm=()=>true;logout();
assert.equal(D,undefined);assert.equal(key,undefined);assert($('tabs').hidden);assert($('foot').hidden);assert.equal($('who').innerHTML,'');assert($('app').innerHTML.includes('id="pw"'));assert($('app').innerHTML.includes('別の団員になって試す'));assert(!$('app').innerHTML.includes('出番の合図'));assert.equal(dirty.size,0);
// 体験版で保存した回答は、別の団員で入り直しても残る。保存していない変更は残らない
$('pw').value='cue';enter();$('member').value='p1';start();assert.equal(me.id,'p1');assert.equal(view,'plan');assert.equal(D.answers['p0/e1'].s,'遅刻');assert.equal(D.answers['p0/e1'].a,'14:00');
// 本番の経路: 通信中は二度押しを受け付けず、失敗したら元に戻して再試行できる
{const calls=[];let ok,ng;const run={withSuccessHandler(f){ok=f;return run},withFailureHandler(f){ng=f;return run},roster:p=>calls.push('roster'),loadData:k=>calls.push('load')};
const src=[wait,enter,start].join(';').split('trial').join('false');
const go2=$('go');go2.textContent='氏名選択へ';globalThis.google={script:{run}};const saved=sampleData,f=eval('(()=>{'+src+';return {enter,start}})()');
$('pw').value='x';f.enter();f.enter();assert.equal(calls.length,1);assert(go2.disabled);assert.equal(go2.textContent,'確認しています…');assert($('app').inert);
ng({message:'Error: 共通パスワードを確認してください'});assert(!go2.disabled);assert(!$('app').inert);assert.equal(go2.textContent,'氏名選択へ');assert.equal($('err').textContent,'共通パスワードを確認してください');
f.enter();assert.equal(calls.length,2);assert.equal($('err').textContent,'');ok(saved.people);assert($('app').innerHTML.includes('ご自分の名前を選択'));
$('member').value='p1';f.start();f.start();assert.equal(calls.filter(x=>x==='load').length,1);ok({...saved,my:'p1'});assert(!busy);assert.equal(me.id,'p1');delete globalThis.google;}
// 前回の氏名: 団員IDだけを端末に覚え、次は選んだ状態にする。体験版では覚えない。ログアウトで消す
{const store={},keep=names;globalThis.localStorage={getItem:k=>store[k]??null,setItem:(k,v)=>store[k]=v,removeItem:k=>delete store[k]};
remember('p1');assert.equal(Object.keys(store).length,0);assert.equal(recall(),'');
let ok;const run={withSuccessHandler(f){ok=f;return run},withFailureHandler(){return run},loadData(){}};globalThis.google={script:{run}};
const make=()=>eval('(()=>{'+[wait,start,pick,remember,recall].join(';').split('trial').join('false')+';return {start,pick,remember,recall}})()'),p=make();
names=sampleData.people;p.pick('');assert(!$('app').innerHTML.includes(' selected>西野'));assert(!$('app').innerHTML.includes('前回の氏名'));
key={pass:'secret'};$('member').value='p1';p.start();assert.equal(p.recall(),'');ok({...sampleData,my:'p1'});assert.equal(JSON.stringify(store),'{"particuera.member":"p1"}');
p.pick('');assert($('app').innerHTML.includes('<option value="p1" selected>西野 悠</option>'));assert($('app').innerHTML.includes('前回の氏名を選んであります'));
p.pick('木管');assert(!$('app').innerHTML.includes('前回の氏名'));
names=names.filter(m=>m.id!=='p1');p.pick('');assert(!/value="p\\d+" selected/.test($('app').innerHTML));assert(!$('app').innerHTML.includes('前回の氏名'));
eval('(()=>{'+[remember,logout].join(';').split('trial').join('false')+';logout()})()');assert.equal(Object.keys(store).length,0);
// 保存できない端末でも、エラーにせず氏名の選択から続けられる
const deny=()=>{throw Error('denied')};globalThis.localStorage={getItem:deny,setItem:deny,removeItem:deny};p.remember('p1');p.remember('');assert.equal(p.recall(),'');names=keep;p.pick('');assert($('app').innerHTML.includes('ご自分の名前を選択'));
delete globalThis.localStorage;delete globalThis.google;}
{const e={id:'z',phase:'詳細確定',group:'弦',d:'2027-01-01',time:'',slots:[['序曲','1','2'],['組曲','2','3']]},U={...e,phase:'詳細未定',slots:[]},keep=D,V=(id,...roles)=>({id,n:id,p:'1. ヴァイオリン',section:'ヴァイオリン',split:true,roles});
const P=[V('a','1st','1st','2nd'),V('b','2nd','1st','2nd'),V('c','降り番','2nd','2nd'),V('d','○','○','○'),V('f','降り番','降り番','1st'),V('g','','','')];D={...keep,people:P,answers:{'f/z':{s:'出席',a:'',b:'',c:{序曲:'代奏'}}}};
const at=(x,s)=>P.map(m=>side(m,x,s)).join();assert.equal(at(e,''),'1st,両方,2nd,未設定,代奏,未設定');assert.equal(at(e,'序曲'),'1st,2nd,,未設定,代奏,未設定');assert.equal(at(e,'組曲'),'1st,1st,2nd,未設定,,未設定');assert.equal(at(U,''),'両方,両方,2nd,未設定,1st,未設定');
const g=desks('1. ヴァイオリン',P,e,'');assert.deepEqual(g.map(x=>x[0]),['ヴァイオリン 1st','ヴァイオリン 2nd','ヴァイオリン（曲により1st・2nd）','ヴァイオリン（代奏・1st/2nd未定）','ヴァイオリン（1st・2nd未設定）']);assert.equal(g.reduce((n,x)=>n+x[1].length,0),P.length);
assert.deepEqual(['１ｓｔ','1','Vn1','1st Vn','2nd','２','Vn.2','3rd','○','12'].map(sideOf),['1st','1st','1st','1st','2nd','2nd','2nd','','','']);
// 誰も 1st・2nd を入力していなければ分けない。管楽器の 1st では分けない
D.people=[V('d','○','○','○')];assert.deepEqual(desks('1. ヴァイオリン',D.people,e,'').map(x=>x[0]),['ヴァイオリン']);D.people=[{...V('h','1st','2nd','1st'),p:'ホルン',split:false}];assert.equal(desks('ホルン',D.people,e,'').length,1);D=keep;}
console.log('UI logic OK')
`,ui)
// 曲数: 名前のある SONG_n だけを使い、団員タブは E〜G の位置で読む。3つとも空なら既定の3曲
{const code=fs.readFileSync('src/Code.gs','utf8');
for(const [set,want,head] of [[{},['序曲','組曲','交響曲'],['序曲','組曲','交響曲']],[{SONG_1:'第九'},['第九'],['第九','曲2（未使用）','曲3（未使用）']],[{SONG_1:'甲',SONG_2:'乙',SONG_3:'  '},['甲','乙'],['甲','乙','曲3（未使用）']],[{SONG_1:'甲',SONG_3:'丙',COMPOSER_2:'使わない',COMPOSER_3:'作者'},['甲','丙'],['甲','曲2（未使用）','丙']]]){
 for(const k of Object.keys(props))if(/^(SONG|COMPOSER)_/.test(k))delete props[k];
 Object.assign(props,{GROUP_PASSWORD:'test',FORM_SHEET:''},set);dbID=undefined;db.id=1;for(const k of Object.keys(tables))delete tables[k];
 vm.runInNewContext(code+`
setup_(true);assert.deepEqual(Array.from(songs_),want);assert.deepEqual(tables.団員[0].slice(4,7),head);assert.equal(composers_.length,songs_.length);if(want[1]==='丙')assert.equal(composers_[1],'作者');
// 使わない列に文字が残っていても、乗り番の判定に影響しない
const cols=slots_.map(x=>x.j),cell=(...v)=>[0,1,2].map(j=>cols.includes(j)?v[cols.indexOf(j)]??'':'残った文字');
tables.団員.push(['a','奏者A','','フルート',...cell('1st'),'','','',''],['b','奏者B','','フルート',...cell(),'','','','']);
tables.練習.push(['x','2027-01-10','合奏','13:00-17:00','','','木管','','','','詳細確定','','']);songs_.forEach((s,i)=>tables.時間割詳細.push(['x',s,'1'+(3+i)+':00','1'+(3+i)+':50']));
const k={pass:'test',id:'a'},D=loadData(k),e=D.events[0];assert.deepEqual(Array.from(D.songs),want);assert.equal(e.slots.length,want.length);assert.deepEqual(Array.from(D.people[0].roles),want.map((s,i)=>i?'':'1st'));assert(D.people[1].roles.every(r=>r===''));assert(!off_(D.people[1],0));
const send=(c,v='')=>saveData(k,[{id:'x',s:'出席',a:'',b:'',n:'',c,v,revision:JSON.stringify([e.d,e.time,e.phase,e.slots,D.people[0].roles])}]);
const last=want.at(-1),c=want.length>1?{[last]:'代奏'}:{[last]:'欠席'},r=send(c);assert.deepEqual(JSON.parse(JSON.stringify(r.answers['a/x'].c)),c);assert.throws(()=>send({'使っていない曲':'代奏'},r.answers['a/x'].v),/乗り番または時間割/);
tables.練習[1][10]='詳細未定';assert.equal(plannerData_().people[0].roles.length,want.length);tables.練習[1][10]='詳細確定';
tables.時間割詳細.push(['x','使っていない曲','17:00','17:30']);assert.equal(loadData(k).events[0].slots.length,want.length+1);assert.throws(()=>send({'使っていない曲':'代奏'},loadData(k).answers['a/x'].v));
`,{...ctx,want,head});
}
Object.assign(props,{SONG_1:'同じ',SONG_2:'同じ'});delete props.SONG_3;dbID=undefined;for(const k of Object.keys(tables))delete tables[k];
vm.runInNewContext(code+`;assert.throws(()=>setup_(true),/それぞれ別の名前/);assert.equal(Object.keys(tables).length,0)`,{...ctx});
// 前の管理表からの引き継ぎ: 6つのタブをIDごと写す。曲名が違う・タブや見出しが違う表は、理由を示して止め、何も作らない
Object.assign(props,{SONG_1:'序曲',SONG_2:'組曲',SOURCE_SHEET:'https://docs.google.com/spreadsheets/d/abcdefghijklmnop/edit'});
vm.runInNewContext(code+`;assert.throws(()=>setup_(false),/曲名.*違います。前のスプレッドシート: 序曲、組曲、交響曲／設定: 序曲、組曲、（空）/);assert.equal(Object.keys(tables).length,0)`,{...ctx});
sample.団員[0][6]='曲3（未使用）';sample.エントリー.push(['x1','2','奏者0','かな0','フルート','','','登録済（自動）','s0','1','=希望']);sample.団員.push(['','IDなし','','フルート','','','','','','','']);sample.パート.push(['1. ハープ','中低弦','自由入力']);const was=JSON.stringify(sample);
vm.runInNewContext(code+`;setup_(false);const src=readSource_(SpreadsheetApp.openById('x'));assert.equal(src.skipped,1);assert.equal(tables.団員.length,6);assert.equal(tables.団員[0][6],'曲3（未使用）');
assert.equal(JSON.stringify(sample),was);for(const n of ['団員','パート','練習','履歴','時間割詳細'])assert.deepEqual(tables[n].slice(1),sample[n].slice(1).filter(x=>x[0]),n);assert.equal(tables.エントリー[1][8],'s0');
const d=loadData({pass:'test',id:'s0'});assert.deepEqual(Array.from(d.songs),['序曲','組曲']);assert.equal(d.answers['s0/ev1'].s,'出席');assert.equal(approve_().stray.length,0);
const h=sample.練習[0][10];sample.練習[0][10]='状態';assert.throws(()=>readSource_(SpreadsheetApp.openById('x')),/「練習」タブの K 列の見出しが「段階」ではありません（今の見出し:「状態」）/);sample.練習[0][10]=h;
const k=sample.履歴;delete sample.履歴;assert.throws(()=>readSource_(SpreadsheetApp.openById('x')),/前のスプレッドシートに「履歴」タブがありません（今あるタブ: 「フォームの回答 1」）/);sample.履歴=k`,{...ctx,sample,was});
sample.団員[0][6]='交響曲';sample.エントリー.pop();sample.団員.pop();sample.パート.pop();console.log('song count OK')}
// 初期設定の画面: 鍵のない呼び出しを断り、全項目を確かめてから保存し、保存した曲名で管理表を作る
{const code=fs.readFileSync('src/Code.gs','utf8'),run=t=>vm.runInNewContext(code+';'+t,{...ctx,input,sample});
const input={password:'long-password',title:' 架空交響楽団 ',songs:['第一','','第三 </script>'],composers:['作者','',''],form:'https://docs.google.com/spreadsheets/d/abcdefghijklmnop/edit',tab:'フォームの回答 1',cols:{name:'氏名（漢字）',part:'希望パート',kana:'',wish:''},source:'',empty:true};
for(const k of Object.keys(props))delete props[k];dbID=undefined;db.id=1;for(const k of Object.keys(tables))delete tables[k];
run(String.raw`
settings_();const boot=JSON.parse(shown.sidebar.content.match(/boot\((.*)\)<\/script>/)[1]);shown.token=boot.token;
assert.equal(boot.mode,'setup');assert.equal(boot.ready,false);assert.equal(boot.block,'');assert.equal(boot.hasPassword,false);assert.equal(shown.ttl,21600);
for(const t of [undefined,null,'','x',{},'1'.repeat(72),['a'],shown.token+'x'])assert.throws(()=>admin(t,'save',input),/メニューから開き直してください/);
for(const a of ['setup_','constructor','toString','__proto__',undefined,{}])assert.throws(()=>admin(shown.token,a,input),/操作を確認してください/);
const bad=(o,re)=>{assert.throws(()=>admin(shown.token,'save',{...input,...o}),re);assert.equal(Object.keys(props).length,0)};
bad({password:''},/共通パスワードを入力/);bad({password:'short'},/8 文字以上/);bad({password:' long-password'},/前後の空白/);bad({password:1},/共通パスワードを確認/);bad({title:'a\nb'},/使えない文字/);
bad({songs:['','','']},/1曲以上/);bad({songs:['同','同 ','']},/別の名前/);bad({songs:['constructor','','']},/別の名前/);bad({songs:['甲']},/曲名を確認/);bad({composers:['','作者','']},/曲2 の曲名/);
bad({form:'https://docs.google.com/forms/d/xxxxxxxxxxxxxxxxxxxx/edit'},/スプレッドシートのURL/);
bad({cols:{...input.cols,part:''}},/氏名とパートの列を選んで/);bad({cols:{...input.cols,kana:'ない列'}},/「ない列」の列がありません/);bad({cols:{...input.cols,kana:'希望パート'}},/別の列を選んで/);bad({cols:{name:1}},/フォームの列を確認/);
{const S=SpreadsheetApp,o=S.openById;S.openById=()=>{throw Error('x')};bad({},/開けませんでした/);S.openById=o;const g=S.getActiveSpreadsheet;S.getActiveSpreadsheet=()=>({...book,getId:()=>'abcdefghijklmnop'});bad({},/このスプレッドシートが指定されています/);S.getActiveSpreadsheet=g;}
// 同じ曲名: 作曲者が違えば、作曲者を添えて別の名前で保存する。空欄・同じ作曲者・添えた名前との重なりは止める
{const n='交響曲第5番',a='チャイコフスキー',b='ベートーヴェン';bad({songs:[n,n,''],composers:[a,'','']},/「交響曲第5番」が重なって/);bad({songs:[n,n,''],composers:[a,a,'']},/重なって/);bad({songs:[n,n,n+'（'+a+'）'],composers:[a,b,'']},/重なって/);
const r=admin(shown.token,'save',{...input,songs:[n,' '+n,'序曲'],composers:[a,b,'グリンカ']});assert.deepEqual([props.SONG_1,props.SONG_2,props.SONG_3],[n+'（'+a+'）',n+'（'+b+'）','序曲']);assert.deepEqual([...r.state.songs],[n,n,'序曲']);
admin(shown.token,'save',{...input,password:'',songs:[...r.state.songs],composers:['P. '+a,b,'']});assert.equal(props.SONG_1,n+'（P. '+a+'）');for(const k of Object.keys(props))delete props[k];
const k=n+'（'+a+'）',l=n+'（'+b+'）';assert.equal(work_(k,a),a+'：'+n);assert.equal(work_(k,'別表記'),'別表記：'+k);assert.equal(work_(n,''),n);assert.equal(work_('（'+a+'）',a),a+'：（'+a+'）');assert(twinSong_(k,[k,l]));assert(!twinSong_(k,[k,'序曲']));assert(!twinSong_('序曲',['序曲','組曲']));}
assert.throws(()=>admin(shown.token,'initialize',{empty:true}),/先に設定を保存/);
// 前の管理表: 件数と曲名だけを返す（氏名や回答は返さない）。曲名が違えば保存しない
{const url='https://docs.google.com/spreadsheets/d/qrstuvwxyzabcdefg/edit',i=JSON.parse(JSON.stringify(admin(shown.token,'source',{source:url})));assert.deepEqual(i,{songs:['序曲','組曲','交響曲'],skipped:0,settings:null,counts:{members:5,events:1,answers:5,entries:0}});
// 控えがあれば、画面に出す設定と、画面にないカレンダーの設定を引き継ぐ。先に登録した値は変えない
sample.設定の控え=[['項目','値'],['TITLE','前の団体'],['COMPOSER_1','作者'],['FORM_SHEET',input.form],['FORM_TAB','フォームの回答 1'],['FORM_NAME','氏名（漢字）'],['FORM_PART','希望パート'],['CALENDAR_ID','demo@group.calendar.google.com'],['GROUP_PASSWORD','漏れ']];
const v=JSON.parse(JSON.stringify(admin(shown.token,'source',{source:url})));assert.deepEqual(v.settings,{title:'前の団体',composers:['作者','',''],form:input.form,tab:'フォームの回答 1',cols:{name:'氏名（漢字）',part:'希望パート',kana:'',wish:''},calendar:true});assert(!JSON.stringify(v).includes('漏れ'));
{const save=()=>admin(shown.token,'save',{...input,source:url,form:'',songs:['序曲','組曲','交響曲']});save();assert.equal(props.CALENDAR_ID,'demo@group.calendar.google.com');assert(!('CALENDAR_LINK' in props));assert.equal(props.GROUP_PASSWORD,'long-password');props.CALENDAR_ID='own';save();assert.equal(props.CALENDAR_ID,'own');for(const k of Object.keys(props))delete props[k];}
delete sample.設定の控え;
assert.throws(()=>admin(shown.token,'source',{source:''}),/URLを入力/);bad({source:url,form:''},/曲名が前のスプレッドシートと違います/);
sample.団員[0][4]=' 序曲';admin(shown.token,'save',{...input,source:url,form:'',songs:['序曲','組曲','交響曲']});assert.equal(props.SONG_1,' 序曲');sample.団員[0][4]='序曲';for(const k of Object.keys(props))delete props[k];}
const r=admin(shown.token,'save',input);assert.equal(r.notes.length,0);assert.equal(r.state.hasPassword,true);assert(!JSON.stringify(r).includes('long-password'));
assert.deepEqual(JSON.parse(JSON.stringify(props)),{GROUP_PASSWORD:'long-password',TITLE:'架空交響楽団',SONG_1:'第一',SONG_3:'第三 </'+'script>',COMPOSER_1:'作者',FORM_SHEET:input.form,FORM_TAB:'フォームの回答 1',FORM_NAME:'氏名（漢字）',FORM_PART:'希望パート'});
assert.equal(admin(shown.token,'save',{...input,password:''}).state.hasPassword,true);assert.equal(props.GROUP_PASSWORD,'long-password');
// フォームの列: 見出しだけを返す（回答の中身は返さない）
const c=JSON.parse(JSON.stringify(admin(shown.token,'columns',{form:input.form,tab:''})));assert.deepEqual(c,{tabs:['フォームの回答 1'],tab:'フォームの回答 1',columns:form[0]});assert.throws(()=>admin(shown.token,'columns',{form:'',tab:''}),/URLを入力/);
assert.throws(()=>admin(shown.token,'initialize',{}),/始め方/);`);
// 別の呼び出しで管理表を作る。曲名は保存した値になる
tables.設定の控え=[['項目','値'],['TITLE','前の団体'],['FORM_SHEET','前のフォーム']];
run(`shown.calFail=true;const r=admin(shown.token,'initialize',{empty:true,calendar:true});shown.calFail=false;assert(r.notes[0].includes('上限です'));assert.equal(shown.menu.items[0][0],'運営パネル');assert(!props.CALENDAR_ID);assert(r.state.ready);assert(!JSON.stringify(tables.設定の控え).includes('前の'));assert.equal(tables.設定の控え.find(x=>x[0]==='TITLE')[1],'架空交響楽団');assert.deepEqual(Array.from(tables.団員[0]).slice(4,7),['第一','曲2（未使用）','第三 </'+'script>']);
assert.throws(()=>admin(shown.token,'initialize',{empty:true}),/初期化済み/);`);
// 初期化後: 曲名は変わらず、ほかは変えられる。画面に埋め込む値でスクリプトが閉じない
run(`settings_();assert.equal(shown.sidebar.content.split('</'+'script>').length,2);formTrigger_();
const r=admin(shown.token,'save',{...input,password:'',title:'',songs:['別の曲','',''],composers:['新作者','',''],form:''});
assert.equal(props.SONG_1,'第一');assert.equal(props.COMPOSER_1,'新作者');assert(!('TITLE' in props)&&!('FORM_SHEET' in props));assert.equal(dbID_(),1);assert(r.notes[0].includes('自動取り込みも解除しました'));assert.equal(triggers.length,0);
admin(shown.token,'save',{...input,password:''});function dbID_(){return prop_().getProperty('db')}`);
// 取り込み: ふりがなを使わない設定でも動く。後から列を足しても、取り込み済みの回答は増えない
run(String.raw`const n=form.length;tables.エントリー.splice(1);assert.equal(sync_(),n-1);assert.equal(tables.エントリー[1][3],'');assert.equal(tables.エントリー[1][9],'1');assert.equal(sync_(),0);
admin(shown.token,'save',{...input,password:'',cols:{...input.cols,kana:'氏名（ふりがな）'}});assert.equal(sync_(),0);form.push(['架空 新','かくう しん','ホルン','99']);assert.equal(sync_(),1);assert.equal(tables.エントリー.at(-1)[3],'かくう しん');form.pop();
const h=form[0][2];form[0][2]='変わった';assert.throws(()=>sync_(),/「希望パート」の列がありません.*フォームの設定を変える/);
// 見出しが変わっていても、フォームに関わらない設定は変えられる
const same={...input,password:'',cols:{...input.cols,kana:'氏名（ふりがな）'}};admin(shown.token,'save',{...same,title:'新しい名前'});assert.equal(props.TITLE,'新しい名前');assert.throws(()=>admin(shown.token,'save',{...same,cols:input.cols}),/「希望パート」の列がありません/);form[0][2]=h;
// フォームを使わない設定に戻すと、列の設定も消える。未設定なら既定の列名を使う
admin(shown.token,'save',{...input,password:'',form:''});assert(!Object.keys(props).some(k=>k.startsWith('FORM_')));assert.equal(formCfg_().name,'氏名（漢字）');assert.equal(settingsState_().cols.name,'');`);
// 別の管理表で初期化済みなら、設定を変えずに止める
db.id=2;run(`assert(settingsState_().block.includes('別のスプレッドシートで初期化済み'));assert.throws(()=>admin(shown.token,'save',input),/別のスプレッドシートで初期化済み/);`);db.id=1;
// 運営パネル: 件数、操作、乗り番の保存
tables.エントリー.splice(1);tables.団員.splice(1);const row=(id,p,...x)=>[id,'架空 '+id,'かな',p,...x,'','','',''];
tables.団員.push(row('v1','ヴァイオリン','','残',''),row('v2','ヴァイオリン','○','残','1st'),row('c1','チェロ','','残',''),row('f1','フルート','1st','残','Picc'),row('gone','フルート','','残',''));tables.団員.at(-1)[8]='2026-12-22';
tables.エントリー.push(['e1','2','架空 新','あ','チェロ','','','未確認','n1','1',''],['e2','3','x','','チェロ','','','要確認（重複の疑い）','n2','2',''],['e3','4','架空 v1','','ヴァイオリン','','','登録済（自動）','v1','3','2nd希望']);
// 旧版の表: パートタブの D 列がなければ足す。使われていれば触らない
tables.パート.forEach(x=>x.splice(2));delete tables.パート.rules[3];
run(String.raw`panel_();const b=JSON.parse(shown.sidebar.content.match(/boot\((.*)\)<\/script>/)[1]),T=b.token,plain=x=>JSON.parse(JSON.stringify(x));assert.equal(b.mode,'panel');assert.equal(b.members,4);assert.equal(b.unset,2);assert.equal(b.version,VERSION_);assert.equal(b.moved,'');assert.deepEqual(b.entries,{todo:1,check:1,yes:0});
assert.throws(()=>admin('x'.repeat(72),'saveRoles',{}),/開き直して/);
let r=plain(admin(T,'roles',{}).state);assert.equal(tables.パート[0][2],'乗り番の入力');assert.deepEqual(tables.パート.slice(1).map(x=>x[2]).join(),'管打（自由入力）,'.repeat(10)+'Vn（1st or 2nd）,中低弦（○）,中低弦（○）,中低弦（○）');assert.deepEqual(Array.from(tables.パート.rules[3].list),['管打（自由入力）','Vn（1st or 2nd）','中低弦（○）']);
assert.deepEqual(r.people.map(m=>m.id),['v1','v2','c1','f1']);assert.deepEqual(r.people[1].roles,['○','1st']);assert.equal(r.people[0].wish,'2nd希望');
const c=(id,was,roles)=>({id,was,roles}),send=(...changes)=>admin(T,'saveRoles',{changes}),same=()=>JSON.stringify(tables.団員),k=same(),no=(re,...x)=>{assert.throws(()=>send(...x),re);assert.equal(same(),k)};
no(/変更を確認/);no(/「第一」の乗り番を確認.*1st・2nd・降り番/,c('v1',['',''],['○','']));no(/○・降り番/,c('c1',['',''],['1st','']));no(/20文字/,c('f1',['1st','Picc'],['あ'.repeat(21),'']));no(/見つかりません/,c('zz',['',''],['','']));no(/変わっています/,c('v1',['1st',''],['2nd','']));no(/変更を確認/,c('v1',['',''],['1st']));no(/見つかりません/,c('v1',['',''],['1st','']),c('v1',['',''],['2nd','']));
no(/確認してください/,c('v1',['',''],['1st','2nd']),c('c1',['',''],['x!','']));
r=send(c('v1',['',''],['1st','2nd']),c('v2',['○','1st'],['○','2nd']),c('f1',['1st','Picc'],['休み',' 2nd ']));assert.equal(r.notes[0],'3 人の乗り番を保存しました');
const g=id=>tables.団員.find(x=>x[0]===id).slice(4,7);assert.deepEqual(g('v1'),['1st','残','2nd']);assert.deepEqual(g('v2'),['○','残','2nd']);assert.deepEqual(g('f1'),['降り番','残','2nd']);
assert.equal(withPart_(parts_(),{p:'ヴァイオリン'}).split,true);assert.equal(withPart_(parts_(),{p:'チェロ'}).split,false);
// 操作の結果はパネルにも返る。エラーはそのまま伝わる
tables.エントリー[1][7]='登録する';r=plain(admin(T,'approve',{}));assert(r.notes[0].includes('1 人を追加しました'));assert.equal(r.state.members,5);
tables.エントリー[1][7]='登録しない';shown.answer='cancel';assert(admin(T,'approve',{}).notes[0].includes('キャンセル'));shown.answer='ok';tables.エントリー[1][7]='登録済（自動）';
assert.throws(()=>admin(T,'notion',{}),/取り込みは無効/);assert.equal(b.form,false);props.FORM_SHEET=input.form;assert(admin(T,'autoOn',{}).state.auto);assert(!admin(T,'autoOff',{}).state.auto);assert(admin(T,'sync',{}).notes[0].includes('エントリーに追加しました'));assert.equal(admin(T,'settings',{}).state.mode,'setup');assert(Array.isArray(plain(admin(T,'planner',{}).state.events)));
// Notion の設定: 列を読み込んで選ぶ。シークレットは画面にも控えにも出さない
{const keep={...props},real=UrlFetchApp.fetch,DB='0123456789abcdef0123456789abcdef',S1='11111111-1111-1111-1111-111111111111',S2='22222222-2222-2222-2222-222222222222',calls=[];let code=200,many=false;
UrlFetchApp.fetch=(u,o)=>{calls.push([u,o.headers.Authorization,o.method]);const body=u.includes('/databases/')?{data_sources:many?[{id:S1,name:'一'},{id:S2,name:'二'}]:[{id:S1,name:'一'}]}:{properties:{Name:{type:'title'},日付:{type:'date'},会場:{type:'rollup'},関連:{type:'relation'}}};return {getResponseCode:()=>code,getContentText:()=>JSON.stringify(body)}};
const url='https://www.notion.so/team/Cafe-'+DB+'?v='+'f'.repeat(32),cols={title:'Name',date:'日付',time:'',place:'会場',url:'',teacher:''},base={...input,password:'',form:'',tab:'',cols:{name:'',part:'',kana:'',wish:''}},put=n=>admin(T,'save',{...base,notion:{on:true,token:'',url,source:'',cols,...n}});
assert.equal(notionId_(url),DB);assert.equal(notionId_('01234567-89ab-cdef-0123-456789abcdef'),DB);assert.equal(notionId_('https://www.notion.so/abc'),'');
const get=x=>plain(admin(T,'notionColumns',{token:'',url,source:'',...x}));
assert.throws(()=>get({}),/シークレットを入力/);assert.throws(()=>get({token:'s3cret',url:''}),/URLを入力/);assert.throws(()=>get({token:'あ'}),/使えない文字/);assert.equal(calls.length,0);
let c=get({token:' s3cret '});assert.deepEqual(c.columns.map(x=>x.name),['Name','日付','会場']);assert.equal(c.source,S1);assert.deepEqual(calls,[['https://api.notion.com/v1/databases/'+DB,'Bearer s3cret',undefined],['https://api.notion.com/v1/data_sources/'+S1,'Bearer s3cret',undefined]]);assert(!('NOTION_TOKEN' in props));
many=true;assert.equal(get({token:'s3cret',source:S2}).source,S2);many=false;code=401;assert.throws(()=>get({token:'x'}),/401。シークレット/);code=404;assert.throws(()=>get({token:'x'}),/404。.*接続/);code=200;
const same=JSON.stringify(props),no=(re,n)=>{assert.throws(()=>put({token:'s3cret',...n}),re);assert.equal(JSON.stringify(props),same)};
no(/シークレットを入力/,{token:''});no(/日付の列/,{cols:{...cols,date:''}});no(/別の列/,{cols:{...cols,time:'会場',url:'会場'}});no(/別の列/,{cols:{...cols,place:'日付'}});no(/「ない」の列がありません/,{cols:{...cols,time:'ない'}});no(/列を確認/,{cols:{}});no(/データベースが変わって/,{source:S2});
let r=put({token:'s3cret',source:S1});assert.equal(props.NOTION_ENABLED,'YES');assert.equal(props.NOTION_TOKEN,'s3cret');assert.equal(props.NOTION_DATABASE_ID,DB);assert.equal(props.NOTION_SOURCE_ID,S1);assert.equal(props.NOTION_COL_PLACE,'会場');assert(!('NOTION_COL_TIME' in props));
assert(!JSON.stringify(r).includes('s3cret'));assert(!JSON.stringify(tables.設定の控え).includes('s3cret'));assert.equal(r.state.notion.hasToken,true);assert.equal(r.state.notion.cols.time,'');assert.equal(panelState_().notion,true);
put({cols:{...cols,title:'',url:'会場'}});assert.equal(props.NOTION_COL_URL,'会場');assert(!('NOTION_COL_TITLE' in props));put({});assert.equal(props.NOTION_COL_TITLE,'Name');
// 変えなければ Notion に問い合わせず、つながらなくても保存できる。使わない設定に戻してもシークレットは残る
const n=calls.length;code=500;put({url:DB,source:S1});assert.equal(calls.length,n);assert.throws(()=>put({url:DB,source:S1,cols:{...cols,place:''}}),/500/);code=200;admin(T,'save',{...base});assert.equal(props.NOTION_ENABLED,'YES');
admin(T,'save',{...base,notion:{on:false}});assert(!('NOTION_ENABLED' in props));assert.equal(props.NOTION_TOKEN,'s3cret');assert.equal(panelState_().notion,false);
UrlFetchApp.fetch=real;for(const k of Object.keys(props))delete props[k];Object.assign(props,keep);keepSettings_(book_())}
{const keep={...props},C='https://calendar.google.com/calendar/',cid='bmV3QGdyb3VwLmNhbGVuZGFyLmdvb2dsZS5jb20';props.CALENDAR_ID=' ';props.CALENDAR_LINK=C+'u/0?cid=x';let s=panelState_();assert.equal(s.calendar,false);assert.equal(s.calendarLink,true);assert.throws(()=>admin(T,'calendarNew',{}),/CALENDAR_LINK が登録/);delete props.CALENDAR_LINK;assert.equal(panelState_().calendarLink,false);assert.throws(()=>admin(T,'calendarShow',{}),/先に CALENDAR_ID/);
props.TITLE='架空団';let q=admin(T,'calendarNew',{});assert.equal(shown.newCal.join(),'架空団 練習予定,Asia/Tokyo');assert.equal(props.CALENDAR_ID,'new@group.calendar.google.com');assert(q.state.calendar&&!q.state.calendarLink);assert.equal(q.state.calendarSettings,C+'r/settings/calendar/'+cid);assert(q.notes[0].includes('まだ非公開'));assert.throws(()=>admin(T,'calendarNew',{}),/登録済み/);
q=admin(T,'calendarShow',{});assert.equal(props.CALENDAR_LINK,C+'u/0?cid='+cid);assert(q.state.calendarLink);for(const k of Object.keys(props))delete props[k];Object.assign(props,keep);keepSettings_(book_());}
// D列を別の用途に使っていれば触らない
tables.パート.forEach((x,i)=>x[2]=i?'':'メモ');admin(T,'roles',{});assert.equal(tables.パート[0][2],'メモ');assert.equal(parts_().find(p=>p.name==='チェロ').style,'○');
// 候補名を変える前の値: 同じ意味で読み、乗り番の画面を開くと今の候補名に直す。空欄と一覧にない値は残す
{const P=tables.パート,at=n=>P.find(x=>x[0]===n);P.forEach((x,i)=>x[2]=i?'':'乗り番の入力');at('チェロ')[2]='自由入力';at('フルート')[2]='○';at('ヴァイオリン')[2]='1st・2nd';at('ホルン')[2]='別';P.rules[3].list=['1st・2nd','○','自由入力'];
const s=()=>parts_().map(p=>p.style).join(),k=s();assert.equal(parts_().find(p=>p.name==='チェロ').style,'自由入力');admin(T,'roles',{});
assert.deepEqual(['チェロ','フルート','ヴァイオリン','ホルン','ヴィオラ'].map(n=>at(n)[2]),['管打（自由入力）','中低弦（○）','Vn（1st or 2nd）','別','']);assert.equal(s(),k);assert.equal(P.rules[3].list[0],'管打（自由入力）');const j=JSON.stringify(P);admin(T,'roles',{});assert.equal(JSON.stringify(P),j);}
// タブを新しい版に合わせる: まとめて切り替え、変えたものを知らせる。2回目は何も変えない。値が空欄でもプルダウンは新しくなる
{const M=tables.団員,E=tables.練習,P=tables.パート,note=()=>admin(T,'upgrade',{}).notes[0],plus=E.length;M[0][9]='パトリ';M[1][9]='○';P.forEach((x,i)=>{if(i)x[2]=''});P.rules[3].list=['1st・2nd','○','自由入力'];
E.push(['old','2027-02-01','x','','','','弦','','','','募集','','']);E.rules[11].list=['保留','募集','確定','中止'];P.rules[2]={list:['木管','金管']};const n=note();for(const x of ['順序強制','乗り番の入力','段階','「セクション」列'])assert(n.includes(x),n);
assert.equal(M[0][9],'順序強制');assert.equal(M[1][9],'1');assert.equal(P.rules[3].list[0],'管打（自由入力）');assert.equal(P[1][2],'');assert.equal(E.at(-1)[10],'詳細未定');const j=JSON.stringify(tables);assert.equal(note(),'タブは最新の状態です');assert.equal(JSON.stringify(tables),j);
M[0][9]='予備1';M[1][9]='メモ';assert(note().startsWith('団員タブJ列に入力がある'));M[0][9]='順序強制';M[1][9]='';E.length=plus;}
// テーマカラー: 決めた色だけを保存し、団員画面・運営画面・移転の案内に当てる。未設定や知らない値は赤
{const save=o=>admin(T,'save',{...input,password:'',...o});assert.equal(theme_(),'red');assert.equal(settingsState_().theme,'red');assert(doGet().content.includes('paint("red")'));save({theme:'blue'});assert.equal(props.THEME,'blue');assert(doGet().content.includes('paint("blue")'));assert(movedPage_('PAUSE').content.includes('#004c98'));
panel_();assert.equal(JSON.parse(shown.sidebar.content.match(/boot\((.*)\)<\/script>/)[1]).theme,'blue');assert.equal(tables.設定の控え.find(x=>x[0]==='THEME')[1],'blue');save({});assert.equal(props.THEME,'blue');for(const v of ['','x','constructor',1,null])assert.throws(()=>save({theme:v}),/テーマカラー/);assert.equal(props.THEME,'blue');props.THEME='"><b>';assert(doGet().content.includes('paint("red")'));delete props.THEME;}
// 練習のID: 日付を入れると付き、コピーした行だけ新しくなる。元の行・別のタブ・日付のない行には触らない
{const E=tables.練習,keep=E.map(x=>[...x]),row=(id,d,n='')=>[id,d,'x','','','','弦','','','','開催未定',n,n&&'同期済'],sh=book.getSheetByName('練習');E.length=1;
const edit=(first,last,o={})=>onEdit({range:{getSheet:()=>({...sh,getName:()=>o.tab||'練習'}),getRow:()=>first,getLastRow:()=>last,getLastColumn:()=>o.col||2,getDisplayValues:()=>o.v||[['']]}}),ids=()=>E.slice(1).map(x=>x[0]);
E.push(row('E001','2027-01-01','n1'),row('','2027-1-2'),row('',''),row('','未定'));edit(3,5);assert.equal(E[1][0],'E001');assert(/^[\w-]{8,}$/.test(E[2][0]));assert.deepEqual([E[3][0],E[4][0]],['','']);const two=E[2][0];edit(3,3);assert.equal(E[2][0],two);
E.length=3;E.push(row('E001','2027-01-01','n1'),row('E001','2027-01-01','n1'));edit(4,5);assert.equal(E[1][0],'E001');assert.equal(E[1][11],'n1');assert.equal(new Set(ids()).size,4);assert.deepEqual([E[3][11],E[3][12],E[4][11]],['','','']);
E.length=2;E.push(row('A','2027-01-03'),row('A','2027-01-03'));edit(3,4);assert.equal(E[2][0],'A');assert.notEqual(E[3][0],'A');
E.length=2;E.push(row('','2027-01-04'));edit(3,3,{col:1});assert.equal(E[2][0],'');edit(3,3,{tab:'メモ'});edit(1,1);shown.locked=true;edit(3,3);shown.locked=false;assert.equal(E[2][0],'');for(const x of [undefined,null,{},{range:{}},{range:{getSheet:'x'}},'x'])onEdit(x);assert.equal(E[2][0],'');
E.push(row('E001','2027-01-05'));admin(T,'panel',{});assert(E[2][0]);assert.equal(E[3][0],'E001');E[2][0]='';planner_();assert(E[2][0]);const h=E[0][0];E[0][0]='別';E[2][0]='';edit(3,3);assert.equal(E[2][0],'');E[0][0]=h;E.splice(0,Infinity,...keep)}
// エントリーのID: 氏名を入れると付き、「未確認」になる。コピーした行は、まだ登録していない別の人として扱う
{const Q=tables.エントリー,keep=Q.map(x=>[...x]),sh=book.getSheetByName('エントリー'),edit=(a,b)=>onEdit({range:{getSheet:()=>({...sh,getName:()=>'エントリー'}),getRow:()=>a,getLastRow:()=>b,getLastColumn:()=>5}});Q.length=1;
Q.push(['','','手入 力','','ホルン','','','','','',''],['','','','かな','','','','','','',''],['','','選 択','','ホルン','','','登録する','','','']);edit(2,4);assert(Q[1][0]&&Q[3][0]);assert.equal(Q[1][7],'未確認');assert.equal(Q[2][0]+Q[2][7],'');assert.equal(Q[3][7],'登録する');
assert.equal(panelState_().entries.todo,1);assert.equal(panelState_().entries.yes,1);Q.push(['q','5','元','','ホルン','','c','登録済（自動）','m9','2026-01-01','希望']);Q.push([...Q[4]]);edit(6,6);assert.deepEqual([...Q[4]],['q','5','元','','ホルン','','c','登録済（自動）','m9','2026-01-01','希望']);assert.notEqual(Q[5][0],'q');assert.deepEqual([...Q[5]].slice(1),['','元','','ホルン','','','未確認','','','希望']);
Q[1][0]='';admin(T,'panel',{});assert(Q[1][0]);Q.splice(0,Infinity,...keep)}
// 日付と締切日は 2027/1/5 とも書ける。並び順・今日との比較・カレンダー・Notion の照合で同じに扱う
{const E=tables.練習,keep=E.map(x=>[...x]),row=(id,d,lim='',n='',t='13:00-17:00')=>[id,d,id,t,'','','弦','','',lim,'詳細未定',n,n&&'同期済'];E.length=1;E.push(row('c','2999/1/10','2999/1/9'),row('b','2999-01-02'),row('a',' 2999/01/01 '),row('z','2001/1/1'));
assert.deepEqual([...events_()].map(r=>r[1]),['2999-01-10','2999-01-02','2999-01-01','2001-01-01']);assert.equal(events_()[0][9],'2999-01-09');assert.equal(E[1][1],'2999/1/10');
assert.deepEqual([...plannerData_().events].map(e=>e.id),['z','a','b','c']);const cal=calendarItems_();assert.equal(JSON.stringify(cal).includes('2999-01-10'),true);assert.deepEqual([...(cal.skipped||[])],[]);
E.forEach((r,i)=>{if(i)r[6]=''});assert.deepEqual([...strayTargets_()].map(x=>x.title).sort(),['a','b','c']);
E.length=1;E.push(row('p','2999/1/10','','n1'),row('q','2999/1/9','','n2'));merge_([{id:'n1',d:'2999-01-10',title:'p',time:'13:00-17:00'},{id:'n2',d:'2999-01-09',title:'q',time:'13:00-17:00'}]);assert.deepEqual(E.slice(1).map(r=>[r[0],r[1],r[10],r[12]]),[['q','2999-01-09','詳細未定','同期済'],['p','2999-01-10','詳細未定','同期済']]);E.splice(0,Infinity,...keep)}
// 設定の控え: 保存のたびに更新し、パネルを開くと直接変えた値にも追いつく。同じ名前の別のタブには触らない
{const K=k=>tables.設定の控え.find(x=>x[0]===k)[1],save=o=>admin(T,'save',{...input,password:'',...o});save({title:'控え'});assert.equal(K('TITLE'),'控え');assert.equal(K('FORM_NAME'),'氏名（漢字）');save({title:'=1',form:''});assert.equal(K('FORM_NAME'),'');
props.CALENDAR_ID='c1';panel_();assert.equal(K('CALENDAR_ID'),'c1');delete props.CALENDAR_ID;panel_();assert.equal(K('CALENDAR_ID'),'');const keep=tables.設定の控え;tables.設定の控え=[['自分のメモ','']];panel_();assert.deepEqual(tables.設定の控え,[['自分のメモ','']]);assert.equal(readKeep_(book_()),null);tables.設定の控え=keep;}
// 時間割の保存: 下書きは曲枠だけ、確定は段階も変える。誤りや食い違いがあれば何も書かない
{const E=tables.練習,W=tables.時間割詳細,ne=E.length,nw=W.length,all=()=>JSON.stringify([E,W]);
E.push(['s1','2027-03-01','時間割の練習','13:00-17:00','','','木管, 金管, 弦, 打楽器','','','','詳細未定','',''],['s2','2027-03-02','別','','','','弦','','','','詳細確定','','']);W.push(['s2','第一','10:00','11:00']);
const go=(rows,was,final=false,id='s1')=>admin(T,'saveSlots',{id,was,rows,final}),own=id=>plain(W.filter(r=>r[0]===id).map(r=>r.slice(1,4))),ev=r=>{const x=r.state.events.find(e=>e.id==='s1');return x&&plain(x.slots)},A=songs_[0],B=songs_[1];
let r=go([[B,'15:00','16:00'],['休憩','14:30','15:00'],[' 第 一 ','13:00','14:30'],['資料読み合わせ','17:00','18:00']],[]);const w1=[[A,'13:00','14:30'],['休憩','14:30','15:00'],[B,'15:00','16:00'],['資料読み合わせ','17:00','18:00']];
assert.deepEqual(own('s1'),w1);assert.deepEqual(ev(r),w1);assert.equal(E.find(x=>x[0]==='s1')[10],'詳細未定');assert(r.notes[0].includes('団員にはまだ見えません'));
const k=all(),no=(re,...a)=>{assert.throws(()=>go(...a),re);assert.equal(all(),k)};
no(/変わっています/,[],[]);no(/重なっています/,[[A,'13:00','14:00'],[B,'13:30','15:00']],w1);no(/外に出ています/,[[A,'16:30','17:30']],w1);no(/時刻を確認/,[['休憩','15:00','14:59']],w1);no(/時刻を確認.*後にします。/,[[A,'14:00','14:00']],w1);no(/時刻を確認/,[['休憩','','15:00']],w1);no(/内容を入力/,[[' ','14:00','15:00']],w1);no(/40文字/,[['あ'.repeat(41),'14:00','15:00']],w1);no(/空です/,[],w1,true);no(/時間割を確認/,[[A,'13:00']],w1);no(/時間割を確認/,null,w1);no(/ではなくなって/,[[A,'10:00','11:00']],own('s2'),false,'s2');no(/ではなくなって/,[],[],false,'zz');
go([['=1+1','12:00','12:30'],[A,'13:00','14:00']],w1);assert.deepEqual(own('s1'),[["'=1+1",'12:00','12:30'],[A,'13:00','14:00']]);assert.deepEqual(own('s2'),[[A,'10:00','11:00']]);
const sum0=plain(plannerData_().time);assert(!sum0.rows.some(x=>x[1]==='合計用'));E.find(x=>x[0]==='s1')[5]=' 合計用 ';r=go([[A,'13:00','14:00'],['開場','12:30','12:30'],['休憩','14:00','14:10'],[B,'14:10','15:00']],own('s1'),true);assert.deepEqual(own('s1')[0],['開場','12:30','12:30']);{const t=calendarItems_().items.find(x=>x.id==='s1').description;assert(t.includes('\n12:30　開場\n13:00–14:00　'),t)}{const t=r.state.time;assert.equal(t.events,sum0.events+1);assert.deepEqual(plain(t.rows.filter(x=>x[1]==='合計用')),[[A,'合計用',60],[B,'合計用',50]])}
assert.deepEqual(plain(songTime_([['x','','','','','','','','','','詳細確定'],['y','','','','','','','','','','詳細未定']],[['x',A,'9:00','10:30'],['x',A,'13:00','13:15'],['x',A,'朝','13:15'],['x','休憩','10:00','11:00'],['y',A,'10:00','11:00']])),{events:1,rows:[[A,'',105]]});assert.equal(E.find(x=>x[0]==='s1')[10],'詳細確定');assert.equal(ev(r),undefined);assert(r.notes[0].includes('詳細確定にしました'));assert.equal(own('s1').length,4);
E.length=ne;W.length=nw;}
// 移転: 止めると読み書きを断り、URLを入れると案内する。団員画面のURLだけを受け付ける
{const url='https://script.google.com/macros/s/AKfycb_abcdefghijklmnop/exec',go=to=>admin(T,'move',{to}),pass=props.GROUP_PASSWORD;assert.equal(doGet().file,'Index');
for(const x of ['https://example.org/exec',url.replace('/exec','/dev'),url+'"><script>','javascript:alert(1)','https://script.google.com.example.org/macros/s/AKfycb_abcdefghijklmnop/exec'])assert.throws(()=>go(x),/URLを確認/,x);assert.throws(()=>admin(T,'move',{}),/操作を確認/);assert.equal(moved_(),'');
assert.equal(go('PAUSE').state.moved,'PAUSE');assert(doGet().content.includes('準備しています'));assert(!doGet().content.includes('href'));for(const f of [()=>roster(pass),()=>loadData({pass,id:'v1'}),()=>saveData({pass,id:'v1'},[])])assert.throws(f,/移転のため/);assert.throws(()=>roster('bad'),/共通パスワードを確認/);
go(url.replace('/macros/','/macros/u/4/'));assert.equal(moved_(),url);assert(doGet().content.includes('href="'+url+'"'));assert(roster.length);go('https://script.google.com/a/macros/example.org/s/AKfycb_abcdefghijklmnop/exec');
globalThis.ScriptApp??={};{const S=ScriptApp.getService;ScriptApp.getService=()=>({getUrl:()=>url});assert.throws(()=>go(url),/このスプレッドシートの団員画面/);ScriptApp.getService=S;}
props.MOVED_TO='https://example.org/"><b>';assert(!doGet().content.includes('example.org'));assert.equal(go('').state.moved,'');assert.equal(doGet().file,'Index');assert(roster(pass).length);}`);
console.log('setup server OK')}
// 版の番号は2つのファイルでそろえる
// src/ は modules/ から組み立てたものと同じ。src/ だけを直したり、組み立て直しや一覧への追加を忘れたりしていれば止める
{const b=require('../scripts/build.cjs');assert.deepEqual(b.missing(),[],'scripts/build.cjs の一覧にないファイル');assert.deepEqual(b.stale(),[],'modules/ と違う。直接直した変更を modules/ に写し、node scripts/build.cjs を実行する');
for(const f of ['src/Code.gs','src/Index.html','src/Admin.html']){const t=fs.readFileSync(f,'utf8');assert(!/\{\{[A-Z]+\}\}/.test(t),f);for(const n of ['eligible_','off_','span_'])assert.equal(t.split('function '+n+'(').length,2,f+' '+n)}}
assert.equal(fs.readFileSync('src/Admin.html','utf8').match(/const VERSION = '([^']+)'/)[1],fs.readFileSync('src/Code.gs','utf8').match(/const VERSION_ = '([^']+)'/)[1]);
// 配布物とソースにライセンスの表示がある
assert(fs.readFileSync('LICENSE','utf8').includes('Apache License'));assert(fs.readFileSync('NOTICE','utf8').includes('Copyright 2026 Kai Kudo'));assert(/対象外/.test(fs.readFileSync('NOTICE','utf8'))&&/名称とロゴは、このライセンスの対象外/.test(fs.readFileSync('README.md','utf8')));assert(/HEAD LICENSE NOTICE /.test(fs.readFileSync('scripts/package.sh','utf8')));
for(const p of ['Code.gs','Index.html','Admin.html'])assert(fs.readFileSync('src/'+p,'utf8').slice(0,200).includes('SPDX-License-Identifier: Apache-2.0'),p);
// 運営用サイドバー（単体表示の体験版）
const adminEls={},load=[],admin={assert,console,document:{getElementById:id=>adminEls[id]??={}},window:{addEventListener:(t,f)=>load.push(f)}};
const adminHtml=fs.readFileSync('src/Admin.html','utf8');
vm.runInNewContext(adminHtml.split('<script>')[1].split('</script>')[0]+`
load.forEach(f=>f());let out=$('app').innerHTML;
assert(D.demo);assert.equal(selected,'e1');assert(out.includes('13:00 – 13:30</span><b>4 / 8 人'));assert(out.includes('14:00 – 14:30</span><b>5 / 8 人'));assert(out.includes('遅刻 1'));assert(out.includes('>ラムース：組曲<'));
song='組曲';render();assert($('app').innerHTML.includes('13:00 – 13:30</span><b>4 / 6 人'));
song='';layer='木管';render();assert($('app').innerHTML.includes('14:00 – 14:30</span><b>1 / 2 人'));
D.answers['p2/e1'].s='途中参加';render();assert($('app').innerHTML.includes('遅刻かつ早退 1'));
boot({...demo(),demo:false,events:[]});assert($('app').innerHTML.includes('詳細未定の練習はありません'));
// 時間割の入力。曲には参加できる人数、曲以外には数えないことを出す。上へ動かすと長さと空き時間を保って入れ替わる
{boot(demo());assert.deepEqual([0,45,60,165].map(spell),['0分','45分','1時間','2時間45分']);const t=()=>$('app').innerHTML;assert(t().includes('曲ごとの合計時間'));assert(t().includes('2時間45分'));assert(t().includes('弦トレーナー'));assert(!t().includes('sums" open'));assert(t().includes('box half" ontoggle'));half=true;render();assert(t().includes('half" open'));assert(!t().includes('sums" open'));half=false;sums=true;render();assert(t().includes('sums" open'));D.time={events:0,rows:[]};D.events=[];render();assert(t().includes('まだありません'));sums=false}
{boot(demo());layer='';const t=()=>$('app').innerHTML,R=()=>JSON.stringify(rowsOf(here()));assert(t().includes('時間割を決める'));assert(t().includes('id="draft" onclick="saveSlots(false)" disabled'));
addSlot(false);addSlot(true);addSlot(false);assert.equal(R(),JSON.stringify([['序曲','13:00','14:00'],['休憩','14:00','14:15'],['組曲','14:15','15:15']]));assert(t().includes('参加 <b>4 / 8 人</b>'));assert(t().includes('出欠には数えません'));assert(t().includes('（未保存）'));
raiseSlot(1);assert.equal(R(),JSON.stringify([['休憩','13:00','13:15'],['序曲','13:15','14:15'],['組曲','14:15','15:15']]));{const keep=JSON.stringify(P.edit);P.edit[selected]=[['開場','13:00','13:00'],['序曲','13:00','14:00']];assert.equal(slotCheck_(rowsOf(here()),D.songs,here().time),'');assert(slotNote(here(),rowsOf(here())[0]).includes('「13:00 開場」'));raiseSlot(1);assert.equal(R(),JSON.stringify([['序曲','13:00','14:00'],['開場','14:00','14:00']]));P.edit=JSON.parse(keep);render()}
putSlot(0,0,'<b>読み合わせ');assert($('slot0').innerHTML.includes('数えません'));render();assert(t().includes('&#60;b&#62;読み合わせ'));assert(!t().includes('<b>読み'));
putSlot(1,2,'14:30');assert.equal($('draft').disabled,false);saveSlots(true);assert(t().includes('重なっています'));assert(!t().includes('確定しますか'));putSlot(1,2,'14:15');saveSlots(true);assert(t().includes('を確定しますか？'));dropSlot(0);assert(!t().includes('確定しますか'));
putSlot(1,2,'18:00');assert($('slot1').innerHTML.includes('練習時間外です'));
for(const [v,w] of [['1330','13:30'],['930','09:30'],['9:30','09:30'],['１３：３０','13:30'],['13','13:00'],['2400',''],['1360',''],['昼',''],['','']])assert.equal(readTime(v),w,v);
{const el={value:'133'},was=rowsOf(here())[1][1];typeTime(1,1,el,false);assert.equal(rowsOf(here())[1][1],was);el.value='1332';typeTime(1,1,el,false);assert.equal(rowsOf(here())[1][1],'13:32');assert.equal(el.value,'1332');typeTime(1,1,el,true);assert.equal(el.value,'13:32');
stepTime(1,1,1);assert.equal($('time1-1').value,'13:35');stepTime(1,1,-1);assert.equal(rowsOf(here())[1][1],'13:30');typeTime(1,1,{value:'13:32'},true);stepTime(1,1,-1);assert.equal(rowsOf(here())[1][1],'13:30');
el.value='昼';typeTime(1,1,el,true);assert.equal(rowsOf(here())[1][1],'');assert($('slot1').innerHTML.includes('1330'));render();assert(!t().includes('type="time"'));typeTime(1,1,{value:was},true);}
pickSlot(1,'');assert.equal(rowsOf(here())[1][0],'');pickSlot(1,'2');assert.equal(rowsOf(here())[1][0],'交響曲');
assert.equal(D.events.some(changed),true);assert(!changed(D.events[1]));}console.log('admin planner OK')
`,{...admin,load});
// 初期設定の画面（体験版と、本番の呼び出し）
{const els={},ls=[],timers=[],calls=[];let ok,ng;const chain={withSuccessHandler(f){ok=f;return chain},withFailureHandler(f){ng=f;return chain},admin:(...a)=>calls.push(a)};
vm.runInNewContext(adminHtml.split('<script>')[1].split('</script>')[0]+`
ls.forEach(f=>f());const out=()=>$('app').innerHTML,flush=()=>{while(timers.length)timers.shift()()};
assert.equal($('title').textContent,'初期設定');assert(out().includes('本人確認ができません'));
move(1);assert(out().includes('共通パスワードを入力してください'));assert.equal(step,0);set('password','long-password');set('title','<b>楽団');move(1);assert.equal(step,1);
F.empty=false;move(1);assert(out().includes('前のスプレッドシートのURLを入力'));F.empty=true;columns();assert(out().includes('回答先のURLを入力'));set('form','https://x');move(1);assert(out().includes('列を読み込む」を押して'));
columns();flush();assert.deepEqual({...F.cols},{name:'氏名（漢字）',part:'希望パート',kana:'氏名（ふりがな）',wish:''});assert(out().includes('>使わない</option>'));set('cols.kana','');columns();flush();assert.equal(F.cols.kana,'');assert.equal(F.cols.name,'氏名（漢字）');
// 引き継ぎ: 曲名は前の管理表から入り、編集できない。新しく始めるに戻せば編集できる
F.empty=false;set('source','https://y');move(1);flush();assert.equal(step,2);assert(out().includes('団員 30 人、練習 9 件'));assert(!out().includes("set('songs."));assert(out().includes('「組曲」の作曲者'));assert(out().includes('カレンダーの設定も引き継ぎます'));assert.equal(F.title,'<b>楽団');assert.equal(F.form,'https://x');assert.deepEqual([...F.composers],['シュルト','ラムース','']);set('composers.1','');move(-1);move(1);flush();assert.equal(F.composers[1],'');move(1);assert(out().includes('前のスプレッドシートから引き継ぐ'));move(-1);move(-1);F.empty=true;F.songs=['','',''];F.composers=['','',''];move(1);assert.equal(step,2);assert(out().includes("set('songs."));
move(1);assert(out().includes('1曲以上'));set('songs.0','甲');set('songs.1','甲');move(1);assert(out().includes('別の名前'));set('songs.1','');set('composers.1','作');move(1);assert(out().includes('曲2 の曲名'));set('composers.1','');set('composers.0','作者');
set('songs.1','甲');set('composers.1','別人');move(1);assert.equal(step,3);assert(out().includes('作者：甲\\n別人：甲'));assert(out().includes('「甲（作者）」「甲（別人）」と書きます'));move(-1);set('songs.1','');set('composers.1','');assert.equal(twinNote(),'');
move(-1);move(-1);assert(out().includes('value="&#60;b&#62;楽団"'));move(1);move(1);assert(out().includes('value="甲"'));move(1);assert.equal(step,3);
assert(out().includes('氏名＝氏名（漢字）'));assert(!out().includes('ふりがな＝'));assert(out().includes('作者：甲'));assert(out().includes('long-password'));assert(!out().includes('<b>楽団'));
create();assert($('app').inert);assert(out().includes('保存しています'));flush();assert(out().includes('タブができました'));assert(out().indexOf('再読み込みします')>out().indexOf('「デプロイ」'));assert(!$('app').inert);
// 本番: 鍵を付けて保存、作成の順に呼ぶ。失敗したら入力を残して理由を出し、やり直せる
const live={...demoSetup(),demo:false,token:'T'};step=0;boot(live);Object.assign(F,{password:'long-password',songs:['甲','',''],source:'前の値'});step=3;show();
create();assert.equal(calls.length,1);assert.deepEqual(calls[0].slice(0,2),['T','save']);assert.equal(calls[0][2].source,'');assert.equal(calls[0][2].sheet,undefined);ng({message:'Error: だめ'});assert(out().includes('>だめ<'));assert.equal(step,3);assert.equal(F.songs[0],'甲');
create();ok({state:{hasPassword:true},notes:['お知らせ']});assert.equal(calls.length,3);assert.equal(calls[2][1],'initialize');assert.equal(calls[2][2].empty,true);assert.equal(calls[2][2].calendar,false);{const k=step,e=F.empty;busy='';D.ready=D.created=false;step=1;F.empty=true;show();assert(out().includes('Google カレンダーを作る（任意）'));F.calendar=true;step=3;show();assert(out().includes('新しく作る'));F.empty=false;show();assert(!out().includes('新しく作る'));F.empty=e;F.calendar=false;step=k;busy='タブを作っています…';show()}assert(out().includes('作っています'));ok({state:{ready:true},notes:[]});assert(out().includes('タブができました'));assert(out().includes('お知らせ'));assert(out().includes('運営パネルを開く'));assert(out().includes('Notion で管理している場合は'));{const n=calls.length,keep=D;openView('panel');assert.equal(calls[n][1],'panel');assert.equal(calls[n][0],'T');ok({state:{...demoPanel(),demo:false},notes:[]});assert.equal($('title').textContent,'運営パネル');assert(out().includes('曲順検討を開く'));calls.length=n;D=keep;notes=[];}F.empty=false;show();assert(out().includes('運営パネルを開く'));assert(out().includes('新しいスプレッドシートへの移転'));assert(out().indexOf('再読み込みします')>out().indexOf('新しいURL'));
// 初期化後は曲名を編集できない。別の表で初期化済みなら理由だけを出す
boot({...live,ready:true,hasPassword:true,songs:['甲','','丙']});assert.equal($('title').textContent,'設定の確認・変更');assert(!out().includes("set('songs."));assert(out().includes('「丙」の作曲者'));assert(!out().includes("composers.1"));
assert(!out().includes('Notion'));assert(!out().includes('フォームの回答先'));part='notion';show();assert(!out().includes('保存する'));D.notion={on:true};show();assert(out().includes('保存する'));assert(!out().includes('保存して取り込む'));D.notion={on:false};assert(!out().includes('共通パスワード'));assert(out().includes('Notion から練習予定を取り込む'));assert(!out().includes('データベースのURL'));F.notion.on=true;F.notion.token='tok"en';F.notion.url='u';show();assert(!out().includes('保存する'));assert(out().includes('type="password"'));assert(!out().includes('tok"en'));
notionColumns();assert.equal(calls.at(-1)[1],'notionColumns');assert.equal(calls.at(-1)[2].token,'tok"en');ok({source:'s',sources:[{id:'s',name:'一'}],columns:[['タイトル','title'],['開催日','date'],['会場名','rollup'],['会場の地図','url'],['締切日','date']].map(([name,type])=>({name,type}))});
// 列は推測しない。「使わない」は読み込み直しても空のまま、選んだ列は残り、なくなった列は知らせる
assert(!Object.values(F.notion.cols).some(Boolean));
{const cs=n=>({source:'s',sources:[{id:'s',name:'一'}],columns:n.map(name=>({name,type:'rich_text'}))}),d=D.notion;F.notion.cols={title:'タイトル',date:'開催日',time:'',place:'会場名',teacher:'',url:'会場の地図'};
notionColumns();ok(cs(['タイトル','開催日','時間','会場名','指揮者','打楽器','会場の地図']));assert.deepEqual({...F.notion.cols},{title:'タイトル',date:'開催日',time:'',place:'会場名',teacher:'',url:'会場の地図'});assert(!out().includes('選び直してください'));
D.notion={on:true};notionColumns();ok(cs(['タイトル','開催日','会場の地図']));assert.equal(F.notion.cols.place,'');assert(out().includes('Notion に「会場名」の列がありません。会場の列を選び直してください'));
D.notion={on:false};F.notion.cols.place='会場名';notionColumns();ok(cs(['タイトル','開催日']));assert(!out().includes('選び直してください'));
F.notion.cols={title:'タイトル',date:'開催日',time:'',place:'会場名',teacher:'',url:'会場の地図'};notionColumns();ok(cs(['タイトル','開催日','会場名','会場の地図']));D.notion=d}
assert(!out().includes('データソース'));assert(out().includes('保存して取り込む'));assert(out().includes('保存する'));
{const kD=D,kF=F,n=calls.length;saveImport('notion','…');assert.equal(calls[n][1],'save');assert.equal(calls[n][2].notion.cols.date,'開催日');ng(new Error('保存できません'));assert.equal(calls.length,n+1);assert(out().includes('保存できません'));assert(!out().includes('設定は保存しましたが'));
saveImport('notion','…');ok({state:{notion:{on:true,hasToken:true,url:'u',source:'s',cols:{date:'開催日'}}},notes:[]});assert.equal(calls.at(-1)[1],'notion');ng(new Error('Notion取得失敗 500'));assert(out().includes('設定は保存しましたが、取り込めませんでした。Notion取得失敗 500'));assert(!out().includes('保存して取り込む'));
F=kF;D=kD;show();saveImport('notion','…');ok({state:{},notes:[]});ok({state:{...demoPanel(),demo:false,notion:true},notes:['3 件']});assert.equal(D.mode,'panel');assert(out().includes('設定を保存しました'));assert(out().includes('3 件'));D=kD;F=kF;part='notion';notes=[];calls.length=n;show()}
assert.deepEqual({...values().notion.cols},{...F.notion.cols});assert(!('sheet' in values().notion));part='';show();
save();ok({state:{title:'新'},notes:[]});assert(out().includes('保存しました'));assert(out().includes('value="新"'));
boot({...live,block:'使えません'});assert(out().includes('使えません'));assert(!out().includes('<button'));console.log('setup UI OK')
`,{assert,console,ls,timers,calls,ok:r=>ok(r),ng:e=>ng(e),setTimeout:f=>timers.push(f),google:{script:{run:chain}},document:{getElementById:id=>els[id]??={}},window:{location:{hash:'#setup'},addEventListener:(t,f)=>ls.push(f)}});}
// 運営パネルと乗り番の入力（体験版と、本番の呼び出し）
{const els={},ls=[],timers=[],calls=[];let ok,ng;const chain={withSuccessHandler(f){ok=f;return chain},withFailureHandler(f){ng=f;return chain},admin:(...a)=>calls.push(a)};
vm.runInNewContext(adminHtml.split('<script>')[1].split('</script>')[0]+`
ls.forEach(f=>f());const out=()=>$('app').innerHTML,flush=()=>{while(timers.length)timers.shift()()};
assert(out().includes('onclick="refresh()">最新の状態にする'));refresh();flush();assert(out().includes('最新の状態にしました'));assert(out().includes('エントリーを団員に反映'));boot(demoPanel());assert(!out().includes('対象の確認待ち'));assert(!out().includes('対象を確認してください'));boot({...demoPanel(),stray:[{title:'<b>',empty:false,names:['木官']},{title:'合奏',empty:true,names:[]}]});assert(out().includes('「&#60;b&#62;」（木官）、「合奏」（空欄）'));boot({...demoPanel(),fresh:2});assert(out().includes('対象の確認待ち 2 件'));// フォーム: 取り込みと設定は外部連携から。自動取り込みと利用をやめる操作は、フォームの設定画面で行う
{const n0=calls.length,box=()=>out().split('<details').find(x=>x.includes('Google フォーム → エントリー')),form={form:'u',tab:'t',cols:{name:'氏名',part:'楽器',kana:'',wish:''}};
boot({...demoPanel(),form:false,auto:false});assert(box().includes('使っていません'));assert(!out().includes("run('sync'"));assert(out().includes("run('approve'"));
boot({...demoPanel(),form:true,auto:true,demo:false,token:'T'});assert(/^[^>]* open/.test(box()));assert(box().includes("run('sync'"));assert(!out().includes('自動取り込みを解除する'));
openPart('form');ok({state:{...demoSetup(),...form,demo:false,ready:true,auto:false}});assert.equal($('title').textContent,'Google フォームの設定');assert(out().includes('フォーム送信時に自動で取り込む'));assert(!out().includes('保存する'));assert(!out().includes('共通パスワード'));
columns();ok({tabs:['t'],tab:'t',columns:['氏名','楽器','かな']});assert.equal(F.cols.kana,'');assert(out().includes('保存して取り込む'));
toggleAuto();assert.equal(calls.at(-1)[1],'autoOn');ok({state:{auto:true},notes:['設定しました']});assert(out().includes('自動取り込みを解除する'));assert(out().includes('設定しました'));assert(F.sheet);toggleAuto();assert.equal(calls.at(-1)[1],'autoOff');ok({state:{auto:false},notes:[]});
let n=calls.length;stopForm();assert.equal(calls.length,n);assert(out().includes('もう一度押すと'));stopForm();assert.equal(calls.at(-1)[1],'save');assert.equal(calls.at(-1)[2].form,'');ok({state:{form:'',tab:'',cols:{name:'',part:'',kana:'',wish:''},auto:false},notes:[]});assert(!out().includes('自動取り込み'));
F.form='u2';columns();ok({tabs:['t'],tab:'t',columns:['氏名','パート']});saveImport('sync','…');ok({state:{},notes:[]});assert.equal(calls.at(-1)[1],'sync');ok({state:{...demoPanel(),demo:false},notes:['2 件']});assert.equal(D.mode,'panel');assert(out().includes('2 件'));calls.length=n0;boot(demoPanel())}

for(const [calendar,calendarLink,btn,note] of [[true,true,true,false],[true,false,true,false],[false,true,false,true],[false,false,false,false]]){boot({...demoPanel(),calendar,calendarLink});assert.equal(out().includes('Google カレンダーに上書きする'),btn);assert.equal(out().includes('CALENDAR_ID が未登録'),note);assert.equal(out().includes('カレンダーを作る'),!calendar&&!calendarLink);assert.equal(out().includes('calendarShow'),calendar&&!calendarLink)}boot(demoPanel());
assert.equal($('title').textContent,'運営パネル');assert(out().includes('確認待ち 3 件'));assert(out().includes('タブを新しい版に合わせる'));assert(!out().includes('版が違います'));
sendTo();assert(out().includes('URLを入力してください'));run('move','x',{to:'PAUSE'});flush();assert(out().includes('団員画面を止めています'));assert(!out().includes('>団員画面を止める<'));moveTo='https://x"';sendTo();flush();assert(out().includes('案内先: https://x&#34;'));assert.equal(moveTo,'');run('move','x',{to:''});flush();assert(out().includes('>団員画面を止める<'));
{const d=D;D={...d,version:'0.0.1'};show();assert(out().includes('版が違います'));D=d;show();}assert(out().includes('乗り番が未入力 2 人'));
// 外部連携: 使っているものだけ開いておく。Notion の設定はここから開く
{const n0=calls.length,box=n=>out().split('<details').find(x=>x.includes('<b>'+n+'</b>'));boot({...demoPanel(),notion:false,calendar:false,calendarLink:false});for(const n of ['Notion → 練習','練習 → Google カレンダー']){assert(!/^[^>]* open/.test(box(n)));assert(box(n).includes('使っていません'))}assert(!out().includes("run('notion'"));
boot({...demoPanel(),notion:true,calendar:true,calendarLink:false,demo:false,token:'T'});assert(/^[^>]* open/.test(box('Notion → 練習')));assert(box('Notion → 練習').includes("run('notion'"));assert(box('練習 → Google カレンダー').includes('団員に未案内'));
openPart('notion');assert.equal(calls.at(-1)[1],'settings');ok({state:{...demoSetup(),demo:false,ready:true}});assert.equal(part,'notion');assert(out().includes('データベースのURL'));assert.equal($('title').textContent,'Notion の設定');assert(out().includes('運営パネルに戻る'));assert(!out().includes('共通パスワード'));
openView('panel');ok({state:{...demoPanel(),demo:false}});openView('settings');ok({state:{...demoSetup(),demo:false,ready:true}});assert.equal(part,'');assert(out().includes('共通パスワード'));calls.length=n0;boot(demoPanel())}
openView('planner');flush();assert.equal($('title').textContent,'曲順検討');assert(out().includes('運営パネルに戻る'));assert(out().includes('13:00 – 13:30'));
// 下書きは残り、確定すると一覧から消える。保存前に戻ろうとすると一度止める
addSlot(false);home();assert(out().includes('保存していない変更'));assert.equal($('title').textContent,'曲順検討');saveSlots(false);flush();assert(out().includes('下書きを保存しました'));assert.equal(here().slots.length,1);assert(!changed(here()));{const id=selected;saveSlots(true);saveSlots(true);flush();assert(out().includes('確定しました'));assert(!D.events.some(e=>e.id===id))}
home();flush();assert.equal($('title').textContent,'運営パネル');
openView('settings');flush();assert.equal($('title').textContent,'設定の確認・変更');assert(out().includes('運営パネルに戻る'));home();flush();
openView('roles');flush();assert.equal(R.part,'ヴァイオリン');assert(out().includes('>※○</option>'));assert(out().includes('※は選び直して'));assert($('store').disabled!==false);
put('p5',0,'2nd',{});assert.equal($('tally').textContent,'1 人を変更中');assert.equal($('store').disabled,false);put('p5',0,'',{});assert.equal($('tally').textContent,'変更なし');put('p5',0,'2nd');
R.part='ヴィオラ';show();fillAll();assert.equal(Object.keys(R.edit).length,2);assert(out().includes('class="edited"'));home();assert.equal(D.mode,'roles');assert(out().includes('保存していない変更'));
store();flush();assert(out().includes('2 人の乗り番を保存しました'));assert.equal(R.part,'ヴィオラ');assert.equal(Object.keys(R.edit).length,0);assert.deepEqual(D.people.find(m=>m.id==='p7').roles,['○','○','○']);home();flush();assert.equal(D.mode,'panel');assert.equal(D.unset,0);
// 本番: 鍵を引き継ぐ。失敗しても入力は残る
boot({...demoList(),demo:false,token:'T'});put('p3',0,'2nd');store();assert.deepEqual(calls[0].slice(0,2),['T','saveRoles']);assert.deepEqual(JSON.parse(JSON.stringify(calls[0][2])),{changes:[{id:'p3',was:['1st','1st','1st'],roles:['2nd','1st','1st']}]});ng({message:'Error: だめ'});assert(out().includes('>だめ<'));assert.equal(R.edit.p3[0],'2nd');
boot({...demoPanel(),demo:false,token:'T'});run('sync','…');ok({state:{...demoPanel(),demo:false},notes:['済み']});assert(out().includes('済み'));openView('roles');assert.equal(calls.at(-1)[0],'T');ok({state:demoList()});
// 埋め込む文字は無害にする
boot({...demoList(),demo:false,people:[{id:'"><i>',n:'<b>名',p:'フルート',roles:['"x','',''],wish:'<i>'}]});assert(!/<b>名|<i>/.test(out()));
// 曲順検討の 1st・2nd の絞り込み
const V=(id,...roles)=>({id,p:'v',section:'ヴァイオリン',split:true,roles});boot({...demo(),demo:false,people:[V('a','1st','1st','1st'),V('b','2nd','1st','2nd'),V('c','2nd','2nd','2nd')]});const n=(l,s)=>{layer=l;song=s;render();return +out().match(/対象 (\\d+)人/)[1]};
assert(out().includes('曲により1st・2nd'));assert.deepEqual([n('ヴァイオリン',''),n('ヴァイオリン\t1st',''),n('ヴァイオリン\t2nd',''),n('ヴァイオリン\t両方',''),n('ヴァイオリン\t1st','組曲'),n('ヴァイオリン\t2nd','組曲')],[3,1,1,1,2,1]);
// onclick などから呼ぶ名前が document の機能と重ならない
assert(!/on(?:click|change|input)="(?:open|close|write|clear)\\(/.test(page));console.log('admin panel OK')
`,{assert,console,ls,timers,calls,page:adminHtml,ok:r=>ok(r),ng:e=>ng(e),setTimeout:f=>timers.push(f),google:{script:{run:chain}},document:{getElementById:id=>els[id]??={}},window:{location:{hash:'#panel'},addEventListener:(t,f)=>ls.push(f)}});}
