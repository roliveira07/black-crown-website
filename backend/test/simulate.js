const fs=require('fs'); global.Session={getEffectiveUser:()=>({getEmail:()=>'owner@example.test'})}; const sent=[], bodies=[], notes={}; let rows=[];
let prow=[];const psheet={getName:()=>'Partners',getLastRow:()=>prow.length,setFrozenRows(){},appendRow:r=>prow.push(r.slice()),getRange:(r,c,nr,nc)=>({setValues(v){prow[r-1]=v[0];return this},setFontWeight(){},setNote(){},setDataValidation(){},getValues:()=>{const o=[];for(let i=0;i<(nr||1);i++)o.push((prow[r-1+i]||[]).slice(c-1,c-1+(nc||1)));return o},setValue(v){prow[r-1][c-1]=v}})};
global.SpreadsheetApp={getActive:()=>({getSheetByName:n=>n==='Partners'?psheet:sheet,insertSheet:n=>n==='Partners'?psheet:sheet}),newDataValidation:()=>({requireValueInList(){return{build(){}}}})};
const sheet={getName:()=>'Bookings',getLastRow:()=>rows.length,setFrozenRows(){},appendRow:r=>rows.push(r.slice()),
 getRange:(r,c,nr,nc)=>({setValues(v){rows[r-1]=v[0];return this},setFontWeight(){},setNote(n){notes[c]=n;return this},setDataValidation(){},
  getValues:()=>{const out=[];for(let i=0;i<(nr||1);i++)out.push((rows[r-1+i]||[]).slice(c-1,c-1+(nc||1)));return out},
  setValue(v){rows[r-1][c-1]=v}})};
global.MailApp={sendEmail:(a,b,c)=>{sent.push(typeof a==='object'?a.subject+' -> '+a.to:b+' -> '+a); if(typeof a==='object') bodies.push(a.body);}};
global.LockService={getScriptLock:()=>({waitLock(){},releaseLock(){}})};
global.ContentService={createTextOutput:s=>s};
global.ScriptApp={getProjectTriggers:()=>[],deleteTrigger(){},newTrigger:()=>({forSpreadsheet(){return this},onEdit(){return this},timeBased(){return this},everyHours(){return this},create(){}})};
global.Utilities={formatDate:(d,tz,f)=>{const p=n=>String(n).padStart(2,'0');if(f==='H')return String(d.getHours());if(f==='HH:mm')return p(d.getHours())+':'+p(d.getMinutes());if(f==='yyyy-MM-dd')return d.getFullYear()+'-'+p(d.getMonth()+1)+'-'+p(d.getDate());return 'X'}};
eval(fs.readFileSync(__dirname+'/../Code.gs','utf8')+';global.T={setup,doPost,onStatusEdit,hourly,checkExpiries_,SETTINGS,COLS,PCOLS,MSG};');
const assert=require('assert');
T.setup();
assert.match(notes[T.COLS.indexOf('Chauffeur')+1]||'', /first name only/i, 'Chauffeur column note');
const tm=new Date(Date.now()+864e5); const ds=tm.toISOString().slice(0,10);
console.log('honeypot:',T.doPost({parameter:{website:'x',name:'Bot',email:'b@x'}}), 'rows', rows.length-1);
console.log('post:',T.doPost({parameter:{name:'Test Client',email:'client@example.com',phone:'+351',date:ds,time:'09:00',from:'Heathrow T5',to:'The Savoy',pax:'3 / 4 cases',flight:'BA208',vehicle:'V-Class',lang:'pt'}}));
const r=2; rows[r-1][T.COLS.indexOf('Price £')]=160; rows[r-1][T.COLS.indexOf('Status')]='Confirmed';
prow.push(['Sam Partner','+44 7000','j@x','V-Class','Mercedes V-Class AB12 CDE',new Date(Date.now()+10*864e5),'','','', 'Hertsmere','Yes','Yes','']);
const ed=(c,v)=>{rows[r-1][T.COLS.indexOf(c)]=v;T.onStatusEdit({range:{getSheet:()=>sheet,getColumn:()=>T.COLS.indexOf(c)+1,getRow:()=>r},value:v})};
// The seeded 'Owner' partner (no phone yet): Chauffeur stays blank, and no reminder goes out without a chauffeur phone.
ed('Assigned partner','Owner');
assert.strictEqual(rows[1][T.COLS.indexOf('Chauffeur')], '', 'Owner leaves Chauffeur blank');
T.SETTINGS.REMINDER_HOUR=0; const before=sent.length; T.hourly();
assert.ok(!sent.slice(before).some(x=>/^Amanhã/.test(x)), 'no reminder while Chauffeur phone is empty');
const alertRe=/^Reminder not sent for BC-X: add the chauffeur's phone -> owner@example\.test$/;
assert.strictEqual(sent.slice(before).filter(x=>alertRe.test(x)).length, 1, 'owner alerted once about the missing phone');
const before2=sent.length; T.hourly(); T.hourly();
assert.strictEqual(sent.slice(before2).filter(x=>alertRe.test(x)).length, 0, 'the missing-phone alert is not repeated');
// Owner with a phone: reminder without a name
rows[1][T.COLS.indexOf('Chauffeur phone')]='+44 7111'; rows[1][T.COLS.indexOf('Confirm sent')]=''; T.hourly();
const anon=bodies[bodies.length-1];
assert.match(anon, /Telemóvel do motorista: \+44 7111\./); assert.doesNotMatch(anon, /motorista é/); assert.match(anon, /Boa viagem\./);
rows[1][T.COLS.indexOf('Reminder sent')]='';
ed('Assigned partner','Sam Partner'); ed('Partner rate £',130); ed('Status','Confirmed');
console.log('assigned ->',['Chauffeur','Chauffeur phone','Car & plate','Margin £'].map(c=>c+'='+rows[1][T.COLS.indexOf(c)]).join(' | '));
T.checkExpiries_(new Date()); T.checkExpiries_(new Date());
T.SETTINGS.REMINDER_HOUR=0; T.hourly();
const named=bodies[bodies.length-1];
assert.match(named, /lembramos a sua viagem de amanhã/); assert.match(named, /O seu motorista é Sam Partner, num Mercedes V-Class AB12 CDE\. Telemóvel do motorista: \+44 7000\./);
// every client email is signed by the business, never a person
for (const b of bodies) { assert.match(b, /\nBlack Crown Executive Chauffeurs$/); assert.doesNotMatch(b, /Rui/); }
assert.match(bodies[0], /^Olá Test Client,\n\nEsta é uma resposta automática/);
// simulate after trip: pickup yesterday
rows[r-1][T.COLS.indexOf('Pickup date')]=new Date(Date.now()-864e5).toISOString().slice(0,10); T.SETTINGS.REVIEW_LINK='https://g.page/r/test'; T.hourly(); T.hourly();
console.log(sent.join('\n'));
assert.match(bodies[bodies.length-1], /Preferimos saber\./, 'review email');
for (const L of ['en','pt','es']) for (const k of Object.keys(T.MSG)) assert.doesNotMatch(T.MSG[k][L].b, /\bI\b|\bI'll\b|terei|Espero|será un placer/, k+'.'+L+' first person');
console.log('assertions: ok');
console.log('flags:',['Ack sent','Confirm sent','Reminder sent','Review sent'].map(c=>c+'='+(rows[1][T.COLS.indexOf(c)]?'Y':'-')).join(' '));
