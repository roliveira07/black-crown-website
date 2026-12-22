/**
 * Black Crown booking backend (Google Apps Script, free).
 * Lives in a Google Sheet owned by the owner's Google account. The website form posts here.
 *  - every request -> new row in "Bookings", email alert to the owner, instant "request received" email to the client
 *  - The owner sets Status = Confirmed (and Price)   -> client gets the booking confirmation
 *  - the afternoon before pickup               -> client gets the day-before reminder with chauffeur details
 *  - ~3 h after drop-off, direct clients only  -> client gets the Google review request
 *  - Assigned partner chosen                    -> chauffeur, phone and car fill in from the Partners tab; margin is calculated
 *  - daily                                      -> the owner is warned 30 days before any licence, MOT or insurance expires
 * Setup: see README.md in this folder. Run setup() once.
 */
var SETTINGS = {
  BUSINESS: 'Black Crown Executive Chauffeurs',
  ALERT_EMAIL: '',   // leave blank = the Google account that owns this script (no address in public code)
  SIGNATURE: 'Black Crown Executive Chauffeurs',
  DEFAULT_CHAUFFEUR: '',                       // blank: the reminder gives the chauffeur's mobile without a name
  DEFAULT_CHAUFFEUR_PHONE: '',                 // e.g. +44 7...
  REVIEW_LINK: '',                             // Google review link, once the Business Profile is verified
  REMINDER_HOUR: 15,                           // send day-before reminders from 15:00
  REVIEW_DELAY_HOURS: 3,
  TZ: 'Europe/London'
};
var SHEET = 'Bookings';
var COLS = ['ID','Received','Status','Source','Language','Name','Email','Phone','Pickup date','Pickup time','From','To',
  'Passengers & cases','Flight / ship','Vehicle','Notes','Price £','Assigned partner','Partner rate £','Margin £',
  'Chauffeur','Chauffeur phone','Car & plate','Ack sent','Confirm sent','Reminder sent','Review sent','Phone alert sent'];
var PARTNERS = 'Partners';
var PCOLS = ['Name','Phone','Email','Vehicle','Car & plate','PHV driver licence expiry','Vehicle licence expiry','MOT expiry',
  'Insurance expiry','Licensing council','Agreement signed','Active','Last warned'];
var EXPIRY_COLS = ['PHV driver licence expiry','Vehicle licence expiry','MOT expiry','Insurance expiry'];
var STATUSES = ['New','Quoted','Confirmed','Completed','Cancelled'];

function col_(name){ return COLS.indexOf(name) + 1; }
function sheet_(){ return SpreadsheetApp.getActive().getSheetByName(SHEET); }

/** Run once: creates the sheet layout and the two automatic triggers. */
function setup(){
  var ss = SpreadsheetApp.getActive();
  var sh = ss.getSheetByName(SHEET) || ss.insertSheet(SHEET);
  sh.getRange(1,1,1,COLS.length).setValues([COLS]).setFontWeight('bold');
  sh.setFrozenRows(1);
  sh.getRange(1,col_('Chauffeur')).setNote('First name only, as the client will see it in the reminder. Never a company name. Leave blank if unsure.');
  sh.getRange(2,col_('Status'),1000,1).setDataValidation(
    SpreadsheetApp.newDataValidation().requireValueInList(STATUSES,true).build());
  sh.getRange(2,col_('Source'),1000,1).setDataValidation(
    SpreadsheetApp.newDataValidation().requireValueInList(['Website','Direct','Trade partner','Agency'],true).build());
  var ps = ss.getSheetByName(PARTNERS) || ss.insertSheet(PARTNERS);
  ps.getRange(1,1,1,PCOLS.length).setValues([PCOLS]).setFontWeight('bold'); ps.setFrozenRows(1);
  if (ps.getLastRow() < 2) ps.appendRow(['Owner','','','V-Class','Mercedes V-Class (add plate)','','','','','Hertsmere','n/a','Yes','']);
  ps.getRange(2,PCOLS.indexOf('Active')+1,500,1).setDataValidation(SpreadsheetApp.newDataValidation().requireValueInList(['Yes','No'],true).build());
  ScriptApp.getProjectTriggers().forEach(function(t){ ScriptApp.deleteTrigger(t); });
  ScriptApp.newTrigger('onStatusEdit').forSpreadsheet(ss).onEdit().create();
  ScriptApp.newTrigger('hourly').timeBased().everyHours(1).create();
}

/** Form input (every field is a single-line input): line breaks become spaces, then trimmed and capped. The email is
 *  checked, never cut. The website form's maxlength values fit these caps (src/quote_section.py FORM_MAX): notes carries the
 *  whole journey (stops, addresses, the client's note), so it is the long one. */
var LIMITS = {name:80, email:120, phone:30, from:500, to:500, notes:3000, pax:80, flight:40, vehicle:20};
var EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
var DATE_RE = /^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/, TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/;
function field_(p, k, max){ var v = String(p[k]==null ? '' : p[k]).replace(/[\r\n]+/g, ' ').trim(); return v.slice(0, max || LIMITS[k]); }
/** A cell starting with = + - @ (or tab/CR) would run as a formula: the apostrophe makes Sheets keep it as text. */
function sheetSafe_(v){ return typeof v==='string' && /^[=+\-@\t\r]/.test(v) ? "'" + v : v; }

/** Website form posts here. */
function doPost(e){
  var raw = (e && e.parameter) || {};
  if (raw.website) return out_('ok');                    // honeypot: bots fill the hidden field
  // Only the honeypot and 'missing' return early: the form posts no-cors and always shows success, so anything else
  // must still reach the sheet. Problems are flagged to the owner instead.
  var p = {}; Object.keys(LIMITS).forEach(function(k){ p[k] = field_(raw, k, k==='email' ? 1000 : 0); });
  p.date = field_(raw, 'date', 20); p.time = field_(raw, 'time', 20); p.lang = raw.lang;
  if (!p.name || !(p.email || p.phone)) return out_('missing');
  var flags = [];
  if (p.email && (p.email.length > LIMITS.email || !EMAIL_RE.test(p.email))) {
    flags.push('Email looks invalid: contact by phone');
    p.notes = 'Email as typed: ' + p.email.slice(0, LIMITS.email) + (p.notes ? ' | ' + p.notes : '');
    p.email = '';   // never in the Email column: confirmations and reminders would fail on it
  }
  if (!DATE_RE.test(p.date) || !TIME_RE.test(p.time)) flags.push('Date/time needs checking');
  var lang = ['en','pt','es'].indexOf(p.lang) >= 0 ? p.lang : 'en';
  var id = 'BC-' + Utilities.formatDate(new Date(), SETTINGS.TZ, 'yyMMdd-HHmmss');
  var row = {};
  COLS.forEach(function(c){ row[c] = ''; });
  row['ID']=id; row['Received']=new Date(); row['Status']='New'; row['Source']='Website'; row['Language']=lang;
  row['Name']=p.name; row['Email']=p.email||''; row['Phone']=p.phone||''; row['Pickup date']=p.date||''; row['Pickup time']=p.time||'';
  row['From']=p.from||''; row['To']=p.to||''; row['Passengers & cases']=p.pax||''; row['Flight / ship']=p.flight||'';
  row['Vehicle']=p.vehicle||'V-Class'; row['Notes']=p.notes||'';
  var lock = LockService.getScriptLock(); lock.waitLock(10000);
  try { sheet_().appendRow(COLS.map(function(c){ return sheetSafe_(row[c]); })); } finally { lock.releaseLock(); }
  MailApp.sendEmail(ownerEmail_(), 'New booking request ' + id + ': ' + row['Name'] + ', ' + row['Pickup date'],
    (flags.length ? flags.join('\n') + '\n\n' : '') + COLS.slice(0,16).map(function(c){ return c + ': ' + row[c]; }).join('\n') + '\n\nOpen the Bookings sheet, add the price and set Status to Confirmed.');
  if (row['Email'] && EMAIL_RE.test(row['Email'])) { send_(row, 'ack'); markSent_(id, 'Ack sent'); }
  return out_('ok');
}
function doGet(){ return out_('Black Crown booking endpoint is running.'); }
function out_(s){ return ContentService.createTextOutput(s); }

/** Installable onEdit: Status -> Confirmed sends the confirmation. */
function onStatusEdit(e){
  var r = e.range; if (r.getSheet().getName()!==SHEET || r.getRow()<2) return;
  var i = r.getRow(), c = r.getColumn();
  if (c===col_('Assigned partner')) {
    var p = partner_(e.value);
    if (p) { var nm = String(p['Name']); write_(i,'Chauffeur', nm==='Owner' ? '' : nm.replace(' (owner)','')); write_(i,'Chauffeur phone',p['Phone']); write_(i,'Car & plate',p['Car & plate']); }
    else { write_(i,'Chauffeur',''); write_(i,'Chauffeur phone',''); write_(i,'Car & plate',''); }  // cleared: hold the reminder
  }
  if (c===col_('Price £') || c===col_('Partner rate £') || c===col_('Assigned partner')) {
    var row0 = read_(i), price = Number(row0['Price £']), rate = Number(row0['Partner rate £']);
    write_(i,'Margin £', price && rate ? price - rate : '');
  }
  if (c===col_('Status') && e.value === 'Confirmed') {
    var row = read_(i);
    if (row['Email'] && !row['Confirm sent']) { send_(row,'confirm'); write_(i,'Confirm sent',new Date()); }
  }
}
function partner_(name){
  var ps = SpreadsheetApp.getActive().getSheetByName(PARTNERS); if (!ps || !name) return null;
  var v = ps.getRange(2,1,Math.max(ps.getLastRow()-1,1),PCOLS.length).getValues();
  for (var k=0;k<v.length;k++) if (String(v[k][0])===String(name)) { var o={}; PCOLS.forEach(function(c,j){ o[c]=v[k][j]; }); return o; }
  return null;
}
/** Daily check: warn the owner 30 days before any partner's (or the owner's) licence, MOT or insurance expires. */
function checkExpiries_(now){
  var ps = SpreadsheetApp.getActive().getSheetByName(PARTNERS); if (!ps || ps.getLastRow()<2) return;
  var today = Utilities.formatDate(now, SETTINGS.TZ, 'yyyy-MM-dd'), n = ps.getLastRow(), lines = [];
  for (var i=2;i<=n;i++){
    var v = ps.getRange(i,1,1,PCOLS.length).getValues()[0], o = {}; PCOLS.forEach(function(c,j){ o[c]=v[j]; });
    if (o['Active']==='No' || dateStr_(o['Last warned'])===today) continue;
    var soon = EXPIRY_COLS.filter(function(c){ var d = o[c] instanceof Date ? o[c] : (o[c] ? new Date(o[c]) : null);
      return d && !isNaN(d) && (d - now) < 30*864e5; }).map(function(c){ return c + ': ' + dateStr_(o[c]); });
    if (soon.length) { lines.push(o['Name'] + ': ' + soon.join(', ')); ps.getRange(i,PCOLS.indexOf('Last warned')+1).setValue(now); }
  }
  if (lines.length) MailApp.sendEmail(ownerEmail_(), 'Expiring soon: licences, MOT or insurance',
    'These expire within 30 days (or already have). Do not dispatch until renewed:\n\n' + lines.join('\n'));
}

/** Hourly: day-before reminders and review requests. */
function hourly(){
  var sh = sheet_(), n = sh.getLastRow(); if (n<2) return;
  var now = new Date(), tz = SETTINGS.TZ;
  var tomorrow = Utilities.formatDate(new Date(now.getTime()+864e5), tz, 'yyyy-MM-dd');
  var hour = Number(Utilities.formatDate(now, tz, 'H'));
  if (hour === 8) checkExpiries_(now);
  for (var i=2;i<=n;i++){
    var row = read_(i); if (!row['Email']) continue;
    var d = dateStr_(row['Pickup date']);
    var cphone = row['Chauffeur phone'] || SETTINGS.DEFAULT_CHAUFFEUR_PHONE;  // no phone yet: wait, try again next hour
    var due = row['Status']==='Confirmed' && !row['Reminder sent'] && d===tomorrow && hour>=SETTINGS.REMINDER_HOUR;
    if (due && cphone){
      send_(row,'reminder'); write_(i,'Reminder sent',now);
    } else if (due && !row['Phone alert sent']){  // tell the owner once; the reminder goes out on the first run after a phone is added
      MailApp.sendEmail(ownerEmail_(), 'Reminder not sent for ' + row['ID'] + ': add the chauffeur\'s phone',
        'The day-before reminder for ' + row['ID'] + ' (' + d + ', ' + row['From'] + ') needs a Chauffeur phone on the booking. '
        + 'Add it in the Bookings sheet and the reminder goes out at the next hourly run.');
      write_(i,'Phone alert sent',now);
    }
    var pickup = pickupDate_(row);
    var direct = row['Source']==='Website' || row['Source']==='Direct';
    if (SETTINGS.REVIEW_LINK && direct && !row['Review sent'] && pickup && (row['Status']==='Completed' || row['Status']==='Confirmed')
        && now - pickup > SETTINGS.REVIEW_DELAY_HOURS*36e5 && now - pickup < 3*864e5){
      send_(row,'review'); write_(i,'Review sent',now);
    }
  }
}

function read_(i){ var v=sheet_().getRange(i,1,1,COLS.length).getValues()[0], o={}; COLS.forEach(function(c,k){ o[c]=v[k]; }); return o; }
function write_(i,c,v){ sheet_().getRange(i,col_(c)).setValue(v); }
function markSent_(id,c){ var sh=sheet_(), ids=sh.getRange(2,1,Math.max(sh.getLastRow()-1,1),1).getValues();
  for (var k=0;k<ids.length;k++) if (ids[k][0]===id) { write_(k+2,c,new Date()); return; } }
function dateStr_(d){ if (d instanceof Date) return Utilities.formatDate(d, SETTINGS.TZ, 'yyyy-MM-dd'); return String(d||'').slice(0,10); }
function pickupDate_(row){ var d=dateStr_(row['Pickup date']); if(!d) return null;
  var t=row['Pickup time'] instanceof Date ? Utilities.formatDate(row['Pickup time'],SETTINGS.TZ,'HH:mm') : String(row['Pickup time']||'12:00');
  var x=new Date(d+'T'+(t.length===5?t:'12:00')+':00'); return isNaN(x)?null:x; }

/** Message templates (EN / PT / ES), matching the client message templates doc. */
function send_(row, kind){
  var L = row['Language']||'en', m = MSG[kind][L] || MSG[kind].en;
  var v = {
    name: row['Name'], date: dateStr_(row['Pickup date']), time: row['Pickup time'] instanceof Date ? Utilities.formatDate(row['Pickup time'],SETTINGS.TZ,'HH:mm') : row['Pickup time'],
    from: row['From'], to: row['To'], pax: row['Passengers & cases'], flight: row['Flight / ship'] || '-', vehicle: row['Vehicle'],
    price: row['Price £'] ? '£' + row['Price £'] : '-', chauffeur: row['Chauffeur'] || SETTINGS.DEFAULT_CHAUFFEUR,
    cphone: row['Chauffeur phone'] || SETTINGS.DEFAULT_CHAUFFEUR_PHONE, car: row['Car & plate'] || ('Mercedes ' + row['Vehicle']),
    review: SETTINGS.REVIEW_LINK, sig: SETTINGS.SIGNATURE, id: row['ID']
  };
  if (m.who) m = {s: m.s, b: m.b.replace('{who}', v.chauffeur ? m.who.named : m.who.noname)};
  var fill = function(s){ return s.replace(/\{(\w+)\}/g, function(_,k){ return v[k]==null?'':v[k]; }); };
  MailApp.sendEmail({to: row['Email'], subject: fill(m.s), body: fill(m.b), name: SETTINGS.BUSINESS, replyTo: ownerEmail_()});
}
var MSG = {
  ack: {
    en:{s:'We received your booking request ({id})', b:'Hello {name},\n\nThis is an automatic reply to let you know your request has reached us.\n\nThank you for your request for {date} at {time}, {from} to {to}. We will reply with a fixed price and confirm your booking in writing.\n\n{sig}'},
    pt:{s:'Recebemos o seu pedido de reserva ({id})', b:'Olá {name},\n\nEsta é uma resposta automática para lhe dizer que já recebemos o seu pedido.\n\nObrigado pelo seu pedido para {date} às {time}, de {from} para {to}. Respondemos com um preço fixo e confirmamos a reserva por escrito.\n\n{sig}'},
    es:{s:'Hemos recibido su solicitud de reserva ({id})', b:'Hola {name},\n\nEsta es una respuesta automática para avisarle de que ya hemos recibido su solicitud.\n\nGracias por su solicitud para el {date} a las {time}, de {from} a {to}. Le respondemos con un precio fijo y le confirmamos la reserva por escrito.\n\n{sig}'}},
  confirm: {
    en:{s:'Booking confirmed: {date} {time}', b:'Confirmed, {name}. Your booking:\nDate and time: {date}, {time}\nFrom: {from} ({flight})\nTo: {to}\nPassengers and cases: {pax}\nVehicle: Mercedes {vehicle}\nPrice: {price}, fixed\n\nWe will message you the day before with your chauffeur\'s details. Cancellation: free more than 24 hours before pickup; 50% of the fare 12 to 24 hours before; 100% less than 12 hours before, or no-show.\n\nThank you for choosing Black Crown.\n{sig}'},
    pt:{s:'Reserva confirmada: {date} {time}', b:'Confirmado, {name}. A sua reserva:\nData e hora: {date}, {time}\nDe: {from} ({flight})\nPara: {to}\nPassageiros e malas: {pax}\nViatura: Mercedes {vehicle}\nPreço: {price}, fixo\n\nEnviamos na véspera os dados do motorista. Cancelamento: grátis com mais de 24 horas de antecedência; 50% do valor entre 12 e 24 horas antes; 100% com menos de 12 horas ou se não comparecer.\n\nObrigado por escolher a Black Crown.\n{sig}'},
    es:{s:'Reserva confirmada: {date} {time}', b:'Confirmado, {name}. Su reserva:\nFecha y hora: {date}, {time}\nDesde: {from} ({flight})\nHasta: {to}\nPasajeros y maletas: {pax}\nVehículo: Mercedes {vehicle}\nPrecio: {price}, fijo\n\nLe enviaremos los datos del chófer el día anterior. Cancelación: gratuita con más de 24 horas de antelación; 50% del importe entre 12 y 24 horas antes; 100% con menos de 12 horas o si no se presenta.\n\nGracias por elegir Black Crown.\n{sig}'}},
  reminder: {
    en:{s:'Tomorrow: your chauffeur at {time}', b:'Hello {name}, a reminder of your transfer tomorrow, {date}, at {time}, from {from}.\n{who}\nAt airports and ports your chauffeur waits in arrivals with a sign bearing your name, and tracks your flight or ship.\n\nHave a good journey.\n{sig}',
      who:{named:'Your chauffeur is {chauffeur}, driving a {car}. Chauffeur\'s mobile: {cphone}.', noname:'Your chauffeur\'s mobile: {cphone}.'}},
    pt:{s:'Amanhã: o seu motorista às {time}', b:'Olá {name}, lembramos a sua viagem de amanhã, {date}, às {time}, a partir de {from}.\n{who}\nEm aeroportos e portos, o motorista espera nas chegadas com uma placa com o seu nome e acompanha o seu voo ou navio.\n\nBoa viagem.\n{sig}',
      who:{named:'O seu motorista é {chauffeur}, num {car}. Telemóvel do motorista: {cphone}.', noname:'Telemóvel do motorista: {cphone}.'}},
    es:{s:'Mañana: su chófer a las {time}', b:'Hola {name}, le recordamos su traslado de mañana, {date}, a las {time}, desde {from}.\n{who}\nEn aeropuertos y puertos, el chófer le espera en llegadas con un cartel con su nombre y sigue su vuelo o barco.\n\nBuen viaje.\n{sig}',
      who:{named:'Su chófer es {chauffeur}, en un {car}. Móvil del chófer: {cphone}.', noname:'Teléfono de su chófer: {cphone}.'}}},
  review: {
    en:{s:'Thank you for travelling with us', b:'Hello {name},\n\nThank you for travelling with Black Crown. We hope the journey went well.\n\nIf you have a minute, a short Google review helps other travellers find us: {review}\n\nAnd if something wasn\'t right, reply and tell us. We\'d rather hear it.\n\n{sig}'},
    pt:{s:'Obrigado por viajar connosco', b:'Olá {name},\n\nObrigado por viajar com a Black Crown. Esperamos que a viagem tenha corrido bem.\n\nSe tiver um minuto, uma avaliação curta no Google ajuda outros viajantes a encontrar-nos: {review}\n\nE se alguma coisa não correu bem, responda a este email e diga-nos. Preferimos saber.\n\n{sig}'},
    es:{s:'Gracias por viajar con nosotros', b:'Hola {name}:\n\nGracias por viajar con Black Crown. Esperamos que el trayecto haya ido bien.\n\nSi tiene un minuto, una reseña breve en Google ayuda a otros viajeros a encontrarnos: {review}\n\nY si algo no estuvo bien, responda a este correo y cuéntenoslo. Preferimos saberlo.\n\n{sig}'}}
};

/** Owner's address: the setting if filled in, otherwise the Google account running the script. */
function ownerEmail_() {
  return SETTINGS.ALERT_EMAIL || Session.getEffectiveUser().getEmail();
}
