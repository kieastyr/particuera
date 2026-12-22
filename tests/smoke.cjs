const fs=require('fs'),vm=require('vm'),assert=require('assert'),crypto=require('crypto');
// Synthetic spreadsheet rows. No external account or network is used.
const sample={練習予定:[[],['合奏 A','2027/1/10','','13:00-17:00','ホール','指揮','A','','有','木管, 金管, 弦, 打楽器','13:00-14:00 序曲\n14:15-15:00 組曲']]};
for(const [i,tab] of ['木管','金管','打楽器・鍵盤','ヴァイオリン','中低弦'].entries()){
 const part=['01_フルート','05_ホルン','09_打楽器','10_ヴァイオリン','12_チェロ'][i];
 sample[tab]=[['','','','','','','A'],['','','','序曲','組曲','交響曲',''],[part,'奏者'+i,'かな'+i,'1st','','○','出席']];
}
const tables={},db={getId:()=>1,getSheets:()=>[{getLastRow:()=>0}],insertSheet:n=>{tables[n]=[];return sheet(tables[n])},getSheetByName:n=>sheet(tables[n])};
function sheet(a){return {getDataRange(){return this},getDisplayValues:()=>a,getRichTextValues:()=>a.map(r=>r.map(()=>null)),getFormulas:()=>a.map(r=>r.map(()=>'')),setFrozenRows(){},getNotes:()=>a.map(r=>r.map(()=>'')),getLastRow:()=>a.length,getMaxRows:()=>5000,getLastColumn:()=>a[0].length,getRange(i,j,h,w){return {getDisplayValues:()=>a.slice(i-1,i-1+h).map(r=>r.slice(j-1,j-1+w)),setValues(v){v.forEach((r,k)=>{a[i+k-1]??=[];r.forEach((x,h)=>a[i+k-1][j+h-1]=x)});return this},setValue(x){this.setValues([[x]])},setBackground(){return this},setFontColor(){},setNumberFormat(){return this}}}}}
const form=[['氏名（漢字）','氏名（ふりがな）','希望パート','タイムスタンプ','希望'],['追加','ついか','ホルン','1'],['追 加','ついか','ホルン','2']];
let dbID;
const ctx={assert,console,tables,form,PropertiesService:{getScriptProperties:()=>({getProperty:k=>({GROUP_PASSWORD:'test',SOURCE_SHEET:'https://docs.google.com/spreadsheets/d/abcdefghijklmnop/edit',FORM_SHEET:'abcdefghijklmnop',SONG_1:'序曲',SONG_2:'組曲',SONG_3:'交響曲'})[k]||dbID,setProperty:(k,v)=>dbID=v})},LockService:{getScriptLock:()=>({waitLock(){},releaseLock(){}})},SpreadsheetApp:{getActiveSpreadsheet:()=>db,openById:id=>id===1?db:{getSheetByName:n=>sheet(sample[n]||form),getSheets:()=>[sheet(form)]},flush(){}},Utilities:{getUuid:crypto.randomUUID,formatDate:()=>'2026-12-22',computeDigest:(x,s)=>s,base64EncodeWebSafe:s=>s,DigestAlgorithm:{},Charset:{}},ScriptApp:{getService:()=>({getUrl:()=>'https://example.org'})}};
vm.runInNewContext(fs.readFileSync('src/Code.gs','utf8')+`
init_();sync_();sync_();
assert.equal(tables.団員.length,6);assert.equal(tables.練習.length,2);assert.equal(tables.受付.length,3);assert.equal(tables.受付[2][7],'重複確認');
tables.受付[1][7]='新規承認';approve_();approve_();assert.equal(tables.団員.length,7);
tables.団員.at(-1)[8]='2026-12-22';form.push(['追加','ついか','ホルン','3']);sync_();assert.equal(tables.受付.at(-1)[7],'重複確認');assert.equal(tables.団員.length,7);
const key={id:tables.団員[1][0],pass:'test'},d=loadData(key),id=d.events[0].id;
assert.throws(()=>loadData('bad'));
const e=d.events[0],batch=[{id,revision:JSON.stringify([e.d,e.time,e.phase,e.slots,d.people[0].roles]),s:'出席',n:'private',c:{},v:d.answers[d.my+'/'+id]?.v||''}];
saveData(key,batch);assert.throws(()=>saveData(key,batch));assert(!JSON.stringify(loadData({...key,id:tables.団員[2][0]})).includes('private'));
assert.throws(()=>roster('bad'));tables.練習[1][11]='確定';assert(loadData(key).events[0].slots.length);assert.equal(loadData(key).answers[d.my+'/'+id].s,'出席');
const current=loadData(key),evt=current.events[0],req={...batch[0],revision:JSON.stringify([evt.d,evt.time,evt.phase,evt.slots,current.people[0].roles]),v:current.answers[d.my+'/'+id].v,c:{'組曲':'代奏'}};
assert.throws(()=>saveData(key,[{...req,c:{'序曲':'代奏'}}]));
assert.equal(saveData(key,[req]).answers[d.my+'/'+id].c['組曲'],'代奏');
const item={id:'notion1',title:'合奏-1',d:'2027-04-10',time:'昼',place:'a',teacher:'b',url:'',perc:'無'};
merge_([item]);assert.equal(tables.練習.length,3);tables.練習.at(-1)[11]='募集';merge_([{...item,place:'c'}]);assert.equal(tables.練習.at(-1)[4],'c');assert.equal(tables.練習.at(-1)[11],'募集');merge_([{...item,time:'13:00-15:00'}]);assert.equal(tables.練習.at(-1)[11],'保留');assert.equal(tables.練習.length,3);
tables.団員[1][8]='2026-12-22';assert.throws(()=>loadData(key));console.log('migration, access, conflict, review OK',tables.履歴.length);
`,ctx);
const elements={},ui={confirm:()=>true,console,assert,window:{scrollTo(){}},document:{getElementById:id=>elements[id]??={},querySelectorAll:()=>[]}};
vm.runInNewContext(fs.readFileSync('src/Index.html','utf8').split('<script>')[1].split('</script>')[0]+`
$('pw').value='cue';enter();$('member').value='p0';start();assert.equal((document.getElementById('app').innerHTML.match(/<article/g)||[]).length,3);
change(1,'遅刻');edit(1).a='14:00';save();switchTo(1);assert(overview().includes('30分'));layer='木管';assert(!overview().includes('青山'));switchTo(2);assert(calendar().includes('木管分奏'));switchTo(0);bulk();save();assert(personal().includes('未回答 0'));assert.equal(result(mine(D.events[1]),'交響曲',['交響曲','13:15','14:30']),'一部参加');assert(personal().includes('降り番'));override(4,1,'代奏');save();selected='e4';layer='';song='組曲';switchTo(1);assert(overview().includes('代奏 1人'));assert.equal(result(ans(me,D.events[4]),song,null),'代奏');switchTo(0);override(4,1,'降り番');save();assert(!ans(me,D.events[4]).c[song]);assert(allOff(me,{phase:'確定',slots:[['組曲']]},blank()));assert(!off({roles:['','','']},'組曲'));console.log('UI logic OK')
`,ui)
