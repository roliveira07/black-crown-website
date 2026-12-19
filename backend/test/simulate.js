const fs=require('fs'); global.Session={getEffectiveUser:()=>({getEmail:()=>'owner@example.test'})}; const sent=[]; let rows=[];
let prow=[];const psheet={getName:()=>'Partners',getLastRow:()=>prow.length,setFrozenRows(){},appendRow:r=>prow.push(r.slice()),getRange:(r,c,nr,nc)=>({setValues(v){prow[r-1]=v[0];return this},setFontWeight(){},setDataValidation(){},getValues:()=>{const o=[];for(let i=0;i<(nr||1);i++)o.push((prow[r-1+i]||[]).slice(c-1,c-1+(nc||1)));return o},setValue(v){prow[r-1][c-1]=v}})};
global.SpreadsheetApp={getActive:()=>({getSheetByName:n=>n==='Partners'?psheet:sheet,insertSheet:n=>n==='Partners'?psheet:sheet}),newDataValidation:()=>({requireValueInList(){return{build(){}}}})};
const sheet={getName:()=>'Bookings',getLastRow:()=>rows.length,setFrozenRows(){},appendRow:r=>rows.push(r.slice()),
 getRange:(r,c,nr,nc)=>({setValues(v){rows[r-1]=v[0];return this},setFontWeight(){},setDataValidation(){},
  getValues:()=>{const out=[];for(let i=0;i<(nr||1);i++)out.push((rows[r-1+i]||[]).slice(c-1,c-1+(nc||1)));return out},
  setValue(v){rows[r-1][c-1]=v}})};
global.MailApp={sendEmail:(a,b,c)=>sent.push(typeof a==='object'?a.subject+' -> '+a.to:b+' -> '+a)};
global.LockService={getScriptLock:()=>({waitLock(){},releaseLock(){}})};
global.ContentService={createTextOutput:s=>s};
global.ScriptApp={getProjectTriggers:()=>[],deleteTrigger(){},newTrigger:()=>({forSpreadsheet(){return this},onEdit(){return this},timeBased(){return this},everyHours(){return this},create(){}})};
global.Utilities={formatDate:(d,tz,f)=>{const p=n=>String(n).padStart(2,'0');if(f==='H')return String(d.getHours());if(f==='HH:mm')return p(d.getHours())+':'+p(d.getMinutes());if(f==='yyyy-MM-dd')return d.getFullYear()+'-'+p(d.getMonth()+1)+'-'+p(d.getDate());return 'X'}};
eval(fs.readFileSync(__dirname+'/../Code.gs','utf8')+';global.T={setup,doPost,onStatusEdit,hourly,checkExpiries_,SETTINGS,COLS,PCOLS};');
T.setup();
const tm=new Date(Date.now()+864e5); const ds=tm.toISOString().slice(0,10);
console.log('honeypot:',T.doPost({parameter:{website:'x',name:'Bot',email:'b@x'}}), 'rows', rows.length-1);
console.log('post:',T.doPost({parameter:{name:'Test Client',email:'client@example.com',phone:'+351',date:ds,time:'09:00',from:'Heathrow T5',to:'The Savoy',pax:'3 / 4 cases',flight:'BA208',vehicle:'V-Class',lang:'pt'}}));
const r=2; rows[r-1][T.COLS.indexOf('Price £')]=160; rows[r-1][T.COLS.indexOf('Status')]='Confirmed';
prow.push(['Sam Partner','+44 7000','j@x','V-Class','Mercedes V-Class AB12 CDE',new Date(Date.now()+10*864e5),'','','', 'Hertsmere','Yes','Yes','']);
const ed=(c,v)=>{rows[r-1][T.COLS.indexOf(c)]=v;T.onStatusEdit({range:{getSheet:()=>sheet,getColumn:()=>T.COLS.indexOf(c)+1,getRow:()=>r},value:v})};
ed('Assigned partner','Sam Partner'); ed('Partner rate £',130); ed('Status','Confirmed');
console.log('assigned ->',['Chauffeur','Chauffeur phone','Car & plate','Margin £'].map(c=>c+'='+rows[1][T.COLS.indexOf(c)]).join(' | '));
T.checkExpiries_(new Date()); T.checkExpiries_(new Date());
T.SETTINGS.REMINDER_HOUR=0; T.hourly();
// simulate after trip: pickup yesterday
rows[r-1][T.COLS.indexOf('Pickup date')]=new Date(Date.now()-864e5).toISOString().slice(0,10); T.SETTINGS.REVIEW_LINK='https://g.page/r/test'; T.hourly(); T.hourly();
console.log(sent.join('\n'));
console.log('flags:',['Ack sent','Confirm sent','Reminder sent','Review sent'].map(c=>c+'='+(rows[1][T.COLS.indexOf(c)]?'Y':'-')).join(' '));
