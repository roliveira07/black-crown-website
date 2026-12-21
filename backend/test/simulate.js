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
// Clearing the partner clears the details it filled in, so the reminder is held (never sent with a stale phone).
ed('Assigned partner','');
for (const c of ['Chauffeur','Chauffeur phone','Car & plate']) assert.strictEqual(rows[1][T.COLS.indexOf(c)], '', c+' cleared with the partner');
{ T.SETTINGS.REMINDER_HOUR=0; const b0=sent.length; T.hourly(); assert.ok(!sent.slice(b0).some(x=>/^Amanhã/.test(x)), 'no reminder after the partner is cleared'); }
ed('Assigned partner','Sam Partner');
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

// doPost hardening: formula injection, length caps, email/date/time validation, ack only to a valid email.
const post=(o)=>{ const n=rows.length, m=sent.length; const res=T.doPost({parameter:Object.assign({name:'Test Client',email:'client@example.com',date:ds,time:'09:00',from:'Heathrow T5',to:'The Savoy',lang:'en'},o)}); return {res, row: rows.length>n ? rows[rows.length-1] : null, mail: sent.slice(m)}; };
const at=(row,c)=>row[T.COLS.indexOf(c)];
{ const {res,row}=post({name:'=HYPERLINK("http://x","y")', phone:'+44 7000 000000', from:'@SUM(A1)', to:'-1+2', notes:'=1+1'});
  assert.strictEqual(res,'ok');
  assert.strictEqual(at(row,'Name'), '\'=HYPERLINK("http://x","y")'); assert.strictEqual(at(row,'Phone'), "'+44 7000 000000");
  assert.strictEqual(at(row,'From'), "'@SUM(A1)"); assert.strictEqual(at(row,'To'), "'-1+2"); assert.strictEqual(at(row,'Notes'), "'=1+1"); }
{ const {row}=post({name:'N'.repeat(200), email:'a'.repeat(100)+'@example.com', phone:'7'.repeat(50), from:'F'.repeat(900), to:'T'.repeat(900), notes:'x'.repeat(900)});
  assert.ok(row, 'long values are capped, not rejected');
  assert.deepStrictEqual(['Name','Phone','From','To','Notes'].map(c=>String(at(row,c)).length), [80,30,500,500,500]); }
{ const {res,row}=post({email:'a'.repeat(120)+'@example.com'}); assert.strictEqual(res,'invalid email'); assert.strictEqual(row,null); }
for (const email of ['not-an-email','a@b','a b@example.com','x@example.com\nBcc: y@example.com']) {
  const {res,row,mail}=post({email}); assert.strictEqual(res,'invalid email', email); assert.strictEqual(row,null); assert.deepStrictEqual(mail,[]); }
for (const date of ['22/12/2026','2026-13-01','tomorrow','']) { const {res,row}=post({date}); assert.strictEqual(res,'invalid date', date); assert.strictEqual(row,null); }
for (const time of ['9am','25:00','09:60','']) { const {res,row}=post({time}); assert.strictEqual(res,'invalid time', time); assert.strictEqual(row,null); }
{ const {res,row,mail}=post({email:'', phone:'+44 7000 000000'}); assert.strictEqual(res,'ok'); assert.ok(row);
  assert.ok(!mail.some(x=>/client@|-> $/.test(x) && !/owner@/.test(x)), 'no ack without an email'); assert.strictEqual(mail.length,1, 'owner alert only'); }
{ const {mail}=post({email:'Client.Name+tag@example.co.uk'}); assert.ok(mail.some(x=>/-> Client\.Name\+tag@example\.co\.uk$/.test(x)), 'ack to a valid email'); }
console.log('doPost hardening: ok');
