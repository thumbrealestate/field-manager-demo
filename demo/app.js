// Standalone demo: no network or credentials.
let session=true,busy=false,view="home",snapshot=[],selected=null;
const $=id=>document.getElementById(id);
const message=t=>{$('message').textContent=t};
const demoStore={getItem:k=>{try{return sessionStorage.getItem('field-demo:'+k)}catch{return null}},setItem:(k,v)=>{try{sessionStorage.setItem('field-demo:'+k,v)}catch{}}};
const localStorage=demoStore;
function seedDemo(){const now=new Date(),at=(days,h)=>new Date(now.getFullYear(),now.getMonth(),now.getDate()+days,h).toISOString();return {assignments:[['DEMO-001','100 Example Lane','scheduled',at(0,10),at(2,17)],['DEMO-002','200 Sample Road','contacting',null,at(0,23)],['DEMO-003','300 Fictional Drive','scheduled',at(1,13),at(3,17)],['DEMO-004','400 Test Street','inspected',at(-2,10),at(-1,17)],['DEMO-005','500 Example Avenue','new',null,at(5,17)]].map(([id,property_address,status,inspection_at,due_at])=>({id,order_number:id,property_address,client_name:'Fictional AMC',status,inspection_at,due_at})),contact_attempts:[{assignment_id:'DEMO-002',method:'call',outcome:'Left fictional voicemail',occurred_at:now.toISOString()}],client_updates:[]}}
let db=seedDemo();try{const saved=JSON.parse(demoStore.getItem('records'));if(saved&&['assignments','contact_attempts','client_updates'].every(k=>Array.isArray(saved[k])))db=saved}catch{}
function persist(){demoStore.setItem('records',JSON.stringify(db))}
async function table(name,query='',opts={}){if(!Object.hasOwn(db,name))throw Error('Unknown demo table');const rows=db[name],method=opts.method||'GET',id=query.startsWith('id=eq.')?query.slice(6):null;if(method==='GET')return structuredClone(rows);if(method==='POST'){for(const b of Array.isArray(opts.body)?opts.body:[opts.body]){if(name==='assignments'&&rows.some(x=>x.order_number===b.order_number)){if(query.startsWith('on_conflict'))continue;throw Error('Duplicate order number')}rows.push({id:crypto.randomUUID(),status:'new',occurred_at:new Date().toISOString(),...b})}persist();return null}const i=rows.findIndex(x=>x.id===id);if(i<0)return [];if(method==='PATCH'){if(name==='assignments'&&opts.body.order_number&&rows.some((x,n)=>n!==i&&x.order_number===opts.body.order_number))throw Error('Duplicate order number');Object.assign(rows[i],opts.body);persist();return [structuredClone(rows[i])]}if(method==='DELETE'){const old=rows.splice(i,1);if(name==='assignments')for(const k of ['contact_attempts','client_updates'])db[k]=db[k].filter(x=>x.assignment_id!==id);persist();return old}throw Error('Unsupported demo action')}
async function run(fn){if(busy)return;busy=true;document.querySelectorAll('button').forEach(b=>b.disabled=true);try{message('');await fn()}catch(e){if(session){try{await load()}catch{}}message(e.message)}finally{busy=false;document.querySelectorAll('button').forEach(b=>b.disabled=false)}}
const node=(tag,t,p)=>{const n=document.createElement(tag);n.textContent=t;p.append(n);return n};
const button=(t,p,fn)=>{const b=node('button',t,p);b.disabled=busy;b.type='button';b.onclick=()=>run(fn);return b};
const localDate=v=>{if(!v)return '';const d=new Date(v);return new Date(d.getTime()-d.getTimezoneOffset()*60000).toISOString().slice(0,16)};
const iso=v=>v?new Date(v).toISOString():null;
async function load(){
 const [orders,attempts,updates]=await Promise.all([table('assignments','select=*&order=created_at.desc'),table('contact_attempts','select=*&order=occurred_at.desc'),table('client_updates','select=*&order=occurred_at.desc')]);
 snapshot=orders.map(o=>({o,a:attempts.filter(x=>x.assignment_id===o.id),u:updates.filter(x=>x.assignment_id===o.id)}));render();
}

const modes=['day','week','month','agenda'];
let calendarMode='month',calendarDate=new Date(),calendarReturn=false;
try{const saved=localStorage.getItem('fm.calendar.view');if(modes.includes(saved))calendarMode=saved}catch{}
const dayStart=d=>new Date(d.getFullYear(),d.getMonth(),d.getDate());
const plusDays=(d,n)=>new Date(d.getFullYear(),d.getMonth(),d.getDate()+n);
const monthStart=d=>new Date(d.getFullYear(),d.getMonth(),1);
const weekStart=d=>plusDays(d,-d.getDay());
const dateKey=d=>[d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-');
function calendarEvents(records){
 return records.flatMap(({o})=>{
 if(['submitted','cancelled'].includes(o.status))return [];
 return [['inspection',o.inspection_at],['due',o.due_at]].filter(([kind,v])=>v&&(kind!=='inspection'||o.status==='scheduled')&&Number.isFinite(Date.parse(v))).map(([kind,v])=>({kind,at:new Date(v),assignmentId:o.id,address:o.property_address,order:o.order_number}));
 }).sort((a,b)=>a.at-b.at);
}
function routeStopsForDate(records,date){return calendarEvents(records).filter(e=>e.kind==='inspection'&&dateKey(e.at)===dateKey(date)).map(e=>({assignmentId:e.assignmentId,address:e.address,appointmentAt:e.at.toISOString()}))}
function calendarRange(mode,d){const start=mode==='week'?weekStart(d):['month','agenda'].includes(mode)?monthStart(d):dayStart(d);return [start,mode==='week'?plusDays(start,7):['month','agenda'].includes(mode)?new Date(start.getFullYear(),start.getMonth()+1,1):plusDays(start,1)]}
function shiftCalendar(n){if(['month','agenda'].includes(calendarMode)){calendarDate=new Date(calendarDate.getFullYear(),calendarDate.getMonth()+n,1)}else calendarDate=plusDays(calendarDate,n*(calendarMode==='week'?7:1));renderCalendar()}

const defaultHours=()=>({start:6,end:20,hide:true,days:[true,true,true,true,true,true,true]});
function validHours(p){return p&&Number.isInteger(p.start)&&Number.isInteger(p.end)&&p.start>=0&&p.end<=24&&p.start<p.end&&typeof p.hide==='boolean'&&Array.isArray(p.days)&&p.days.length===7&&p.days.every(v=>typeof v==='boolean')&&p.days.some(Boolean)}
let businessHours=defaultHours(),showAllHours=false,settingsOpen=false;
try{const p=JSON.parse(localStorage.getItem('fm.calendar.hours'));if(validHours(p))businessHours=p}catch{}
function outsideHours(e,p=businessHours){return !p.days[e.at.getDay()]||e.at.getHours()<p.start||e.at.getHours()>=p.end}
function visibleHours(d,p=businessHours,override=showAllHours){return !p.hide||override?[0,24]:p.days[d.getDay()]?[p.start,p.end]:[0,0]}
function renderHoursSettings(host){
 const panel=node('div','',host);panel.className='cal-settings';
 button(settingsOpen?'Close calendar settings':'Calendar settings',panel,async()=>{settingsOpen=!settingsOpen;renderCalendar()});
 button(showAllHours?'Use saved hours':'Show all hours',panel,async()=>{showAllHours=!showAllHours;renderCalendar()});
 if(!settingsOpen)return;
 const form=node('div','',panel);form.className='cal-hours-form';
 const selectHour=(label,min,max,value)=>{const l=node('label',label,form);const s=node('select','',l);for(let h=min;h<=max;h++){const o=node('option',h===24?'12 AM (midnight)':new Date(2000,0,1,h).toLocaleTimeString(undefined,{hour:'numeric',minute:'2-digit'}),s);o.value=String(h)}s.value=String(value);return s};
 const start=selectHour('Start of business day',0,23,businessHours.start),end=selectHour('End of business day',1,24,businessHours.end);
 const l=node('label','Hide non-business hours',form),hide=node('input','',l);hide.type='checkbox';hide.checked=businessHours.hide;
 const days=['Sun','Mon','Tue','Wed','Thu','Fri','Sat'].map((name,i)=>{const l=node('label',name,form);const x=node('input','',l);x.type='checkbox';x.checked=businessHours.days[i];return x});
 const error=node('p','',form);error.setAttribute('role','alert');
 button('Save calendar preferences',form,async()=>{const p={start:Number(start.value),end:Number(end.value),hide:hide.checked,days:days.map(x=>x.checked)};if(!validHours(p)){error.textContent='Choose an end time after the start time and at least one business day.';return}businessHours=p;showAllHours=false;try{localStorage.setItem('fm.calendar.hours',JSON.stringify(p))}catch{message('Preferences saved for this session only.')}settingsOpen=false;renderCalendar()});
}


const visibilityDefaults=()=>({federal:true,observed:true,common:true,google:true,personal:true,inspection:true,due:true});
let visibility=visibilityDefaults();
try{const p=JSON.parse(localStorage.getItem('fm.calendar.visibility'));for(const k of Object.keys(visibility))if(typeof p?.[k]==='boolean')visibility[k]=p[k]}catch{}
function holidays(year){
 const out=[],fixed=(m,d,name)=>{const at=new Date(year,m-1,d,12);out.push({at,name,kind:'federal'});if(at.getDay()===6||at.getDay()===0)out.push({at:plusDays(at,at.getDay()===6?-1:1),name:name+' (observed)',kind:'observed'})},nth=(m,w,n,name)=>{const first=new Date(year,m-1,1,12);out.push({at:plusDays(first,(w-first.getDay()+7)%7+7*(n-1)),name,kind:'federal'})};
 fixed(1,1,"New Year's Day");nth(1,1,3,'Martin Luther King Jr. Day');nth(2,1,3,"Washington's Birthday");const last=new Date(year,4,31,12);out.push({at:plusDays(last,-((last.getDay()+6)%7)),name:'Memorial Day',kind:'federal'});fixed(6,19,'Juneteenth');fixed(7,4,'Independence Day');nth(9,1,1,'Labor Day');nth(10,1,2,'Columbus Day');fixed(11,11,'Veterans Day');nth(11,4,4,'Thanksgiving');fixed(12,25,'Christmas Day');
 for(const [m,d,name] of [[2,14,"Valentine's Day"],[10,31,'Halloween'],[12,24,'Christmas Eve'],[12,31,"New Year's Eve"]])out.push({at:new Date(year,m-1,d,12),name,kind:'common'});
 for(const [m,n,name] of [[5,2,"Mother's Day"],[6,3,"Father's Day"]]){const first=new Date(year,m-1,1,12);out.push({at:plusDays(first,(7-first.getDay())%7+7*(n-1)),name,kind:'common'})}
 return out;
}
function visibleHolidays(start,end,p=visibility){return Array.from({length:end.getFullYear()-start.getFullYear()+3},(_,i)=>start.getFullYear()-1+i).flatMap(holidays).filter(e=>p[e.kind]&&e.at>=start&&e.at<end).sort((a,b)=>a.at-b.at)}
function renderVisibility(host){const panel=node('div','',host);panel.className='cal-settings';node('h4','Calendar visibility',panel);const names={federal:'U.S. federal holidays',observed:'Observed federal holidays',common:'Other common holidays',google:'Google Calendar events (demo)',personal:'Personal appointments (demo)',inspection:'Inspection appointments',due:'Report deadlines'};for(const k of Object.keys(names)){const l=node('label',names[k],panel),x=node('input','',l);x.type='checkbox';x.checked=visibility[k];x.onchange=()=>{visibility[k]=x.checked;try{localStorage.setItem('fm.calendar.visibility',JSON.stringify(visibility))}catch{}renderCalendar()}}node('small','External events are fictional demonstrations. Holidays do not block scheduling.',panel)}

function renderCalendar(){
 const host=$('calendar');host.replaceChildren();if(view!=='scheduled')return;
 const controls=node('div','',host);controls.className='cal-controls';
 for(const m of modes){const b=button(m,controls,async()=>{calendarMode=m;try{localStorage.setItem('fm.calendar.view',m)}catch{}renderCalendar()});b.setAttribute('aria-pressed',String(m===calendarMode))}
 const bar=node('div','',host);bar.className='cal-controls';
 button('Previous',bar,async()=>shiftCalendar(-1));button('Today',bar,async()=>{calendarDate=new Date();renderCalendar()});button('Next',bar,async()=>shiftCalendar(1));
 const picker=node('input','',bar);picker.type='date';picker.value=dateKey(calendarDate);picker.setAttribute('aria-label','Calendar date');picker.onchange=()=>{if(!busy&&picker.value){const [y,m,d]=picker.value.split('-').map(Number);calendarDate=new Date(y,m-1,d);renderCalendar()}};
 renderHoursSettings(host);if(settingsOpen)renderVisibility(host);
 const [start,end]=calendarRange(calendarMode,calendarDate);const demoExternal=[{kind:'google',at:new Date(start.getFullYear(),start.getMonth(),8,11),address:'Demo: business meeting'},{kind:'personal',at:new Date(start.getFullYear(),start.getMonth(),8,15),address:'Demo: private appointment'}];const events=[...calendarEvents(snapshot),...demoExternal].filter(e=>visibility[e.kind]&&e.at>=start&&e.at<end).sort((a,b)=>a.at-b.at);const holidayList=visibleHolidays(start,end);const holidayDay=(d,p)=>{for(const e of holidayList.filter(e=>dateKey(e.at)===dateKey(d))){const n=node('div',e.name,p);n.className='cal-holiday'}};
 node('h3',calendarMode==='day'?start.toLocaleDateString(undefined,{dateStyle:'full'}):calendarMode==='week'?start.toLocaleDateString()+' – '+plusDays(end,-1).toLocaleDateString():start.toLocaleDateString(undefined,{month:'long',year:'numeric'}),host);
 const legend=node('p','Inspection • green | Report due • amber | Holiday • purple',host);legend.className='cal-legend';
 const onDay=d=>events.filter(e=>dateKey(e.at)===dateKey(d));
 const eventButton=(e,p)=>{const b=button(e.at.toLocaleTimeString(undefined,{hour:'numeric',minute:'2-digit'})+' · '+(e.kind==='due'?'Due: ':'')+e.address,p,async()=>{if(!e.assignmentId){message('Synthetic external appointment — no account connected');return}selected=e.assignmentId;calendarReturn=true;setView('detail')});b.className='cal-event '+e.kind;if(outsideHours(e)){b.className+=' out-of-hours';b.textContent+=' · Outside business hours'}return b};
 if(calendarMode==='month'||calendarMode==='week'){
 const grid=node('div','',host);grid.className='cal-grid '+calendarMode;
 for(const name of ['Sun','Mon','Tue','Wed','Thu','Fri','Sat'])node('small',name,grid);
 const first=calendarMode==='month'?weekStart(start):start;const count=calendarMode==='week'?7:Math.ceil((start.getDay()+plusDays(end,-1).getDate())/7)*7;
 for(let i=0;i<count;i++){const d=plusDays(first,i);const cell=node('div','',grid);cell.className='cal-cell';if(d<start||d>=end)cell.className+=' outside';const b=button(String(d.getDate()),cell,async()=>{calendarDate=d;calendarMode='day';try{localStorage.setItem('fm.calendar.view','day')}catch{}renderCalendar()});b.setAttribute('aria-label',d.toLocaleDateString());if(dateKey(d)===dateKey(new Date()))b.className='cal-today';holidayDay(d,cell);for(const e of onDay(d))eventButton(e,cell)}
 }else if(calendarMode==='day'){
 holidayDay(calendarDate,host);const [firstHour,lastHour]=visibleHours(calendarDate);const hidden=events.filter(e=>e.at.getHours()<firstHour||e.at.getHours()>=lastHour);if(hidden.length){const warning=node('div','',host);warning.className='cal-outside';node('strong',hidden.length+' event(s) outside visible hours',warning);for(const e of hidden)eventButton(e,warning)}if(firstHour===lastHour)node('p','Non-business day. Select Show all hours to view the full schedule.',host);
 for(let hour=firstHour;hour<lastHour;hour++){const row=node('div','',host);row.className='cal-hour';node('small',new Date(2000,0,1,hour).toLocaleTimeString(undefined,{hour:'numeric'}),row);const slot=node('div','',row);for(const e of events.filter(e=>e.at.getHours()===hour))eventButton(e,slot)}
 }else{
 for(let d=start;d<end;d=plusDays(d,1)){const list=onDay(d);if(!list.length&&!holidayList.some(e=>dateKey(e.at)===dateKey(d)))continue;node('h4',d.toLocaleDateString(undefined,{dateStyle:'full'}),host);holidayDay(d,host);for(const e of list)eventButton(e,host)}
 if(!events.length&&!holidayList.length)node('p','No appointments, deadlines or holidays in this period.',host)
 }
}


const historicalDemo=[{id:'HIST-001',address:'1250 Example Road, Mayville, MI 48744',serviceDate:'2025-09-18',inspectionDate:'2025-09-16',completed:true,client:'Demo AMC'},{id:'HIST-002',address:'1250 Example Rd, Mayville, MI 48744',serviceDate:'2021-06-12',inspectionDate:'2021-06-10',completed:true,client:'Demo Lender'}];
function normalizeAddress(v){const aliases={road:'rd',street:'st',avenue:'ave',drive:'dr',lane:'ln',court:'ct',boulevard:'blvd',north:'n',south:'s',east:'e',west:'w',apartment:'unit',apt:'unit',suite:'unit'};return String(v||'').toLowerCase().replace(/#/g,' unit ').replace(/[.,]/g,' ').trim().split(/\s+/).map(x=>aliases[x]||x).join(' ')}
function addressParts(v){const t=normalizeAddress(v).replace(/\b(michigan)\b/g,'mi').replace(/\b(\d{5})-\d{4}\b/g,'$1');const zip=t.match(/\b\d{5}$/)?.[0]||'';const core=zip?t.slice(0,-5).trim():t;const unit=core.match(/\bunit\s+(\S+)/)?.[1]||'';return {core,zip,unit,number:core.match(/^\d+[a-z]?\b/)?.[0]||'',street:core.match(/^\d+[a-z]?\s+.*?\b(?:rd|st|ave|dr|ln|ct|blvd)\b(?:\s+[nsew]\b)?/)?.[0]||''}}
function matchQuality(a,b){const x=addressParts(a),y=addressParts(b);if(!x.number||x.number!==y.number)return null;if(x.unit&&y.unit&&x.unit!==y.unit)return null;if(x.zip&&y.zip&&x.zip!==y.zip)return null;if(x.core===y.core&&x.zip&&y.zip)return 'exact';if(x.core===y.core)return 'possible';if(x.street&&x.street===y.street&&(x.core.startsWith(y.core+' ')||y.core.startsWith(x.core+' ')))return 'possible';return null}
function historyMatches(address,records){return records.flatMap(x=>{const quality=matchQuality(address,x.address);return quality?[{...x,quality}]:[]}).sort((a,b)=>Number(b.quality==='exact')-Number(a.quality==='exact'))}
function strictDate(v){if(!/^\d{4}-\d{2}-\d{2}$/.test(v||''))return null;const d=new Date(v+'T12:00:00');return Number.isFinite(+d)&&dateKey(d)===v?d:null}
function priorWindow(service,acceptance){const a=strictDate(acceptance),v=strictDate(service);if(!a||!v||v>a)return null;const y=a.getFullYear()-3,m=a.getMonth(),d=Math.min(a.getDate(),new Date(y,m+1,0).getDate());return v>=new Date(y,m,d,12)}
function historyRecords(){return [...historicalDemo,...snapshot.map(({o})=>({id:o.id,address:o.property_address,client:o.client_name,inspectionDate:['inspected','submitted'].includes(o.status)&&o.inspection_at?dateKey(new Date(o.inspection_at)):null,serviceDate:null,completed:o.status==='submitted',current:true}))]}
function showHistory(address,host,acceptance){host.replaceChildren();if(!address.trim())return;const matches=historyMatches(address,historyRecords());node('strong',matches.length?matches.length+' matching property record(s) — review prior services':'No match in available records; incomplete addresses or history may conceal prior services.',host);for(const x of matches){const p=node('article','',host);node('strong',x.address,p);node('p',x.quality==='exact'?'Exact normalized match — verify property identity':'Possible match — confirm address and unit',p);node('p',x.client+' · '+(x.completed?'Completed assignment':x.inspectionDate?'Inspection recorded':'Existing assignment'),p);node('p','Service date: '+(x.serviceDate||'Unknown — verify')+' | Inspection: '+(x.inspectionDate||'Not verified'),p);const w=priorWindow(x.serviceDate,acceptance);node('p',w===true?'Within three-year review window':w===false?'Outside three-year review window':'Prior-service date requires review',p);if(x.current)button('Open assignment',p,async()=>{selected=x.id;setView('detail')})}}
function renderHistory(){const host=$('history-screen');host.hidden=view!=='history';if(view!=='history')return;showHistory($('history-query').value,$('history-results'),$('history-date').value)}
function refreshNewHistory(){showHistory($('add').elements.namedItem('property_address').value,$('new-history-alert'),$('new-history-date').value)}


const metricLabels={active:'Active orders',unscheduled:'Unscheduled orders',scheduled:'Scheduled orders',inspected:'Inspected orders',inspections:'Total scheduled inspections',today:'Today’s inspections',tomorrow:'Tomorrow’s inspections',tasks:'Pending tasks',updates:'Client updates needed',due:'Due today',overdue:'Overdue'};
let metricFilter=null,detailMetric=null;
function metricFlags({o,a,u},now=new Date()){
 const active=!['submitted','cancelled'].includes(o.status),today=dateKey(now),tomorrow=dateKey(new Date(now.getFullYear(),now.getMonth(),now.getDate()+1)),inspection=new Date(o.inspection_at||'invalid'),due=new Date(o.due_at||'invalid');
 const scheduled=active&&o.status==='scheduled',inspections=scheduled&&Number.isFinite(+inspection),updates=active&&a.length>0&&(!u.length||Math.max(...a.map(x=>Date.parse(x.occurred_at)))>Math.max(...u.map(x=>Date.parse(x.occurred_at))));
 const overdue=active&&Number.isFinite(+due)&&due<now,dueToday=active&&Number.isFinite(+due)&&dateKey(due)===today&&!overdue;
 return {active,unscheduled:active&&['new','contacting'].includes(o.status),scheduled,inspected:active&&o.status==='inspected',inspections,today:inspections&&dateKey(inspection)===today,tomorrow:inspections&&dateKey(inspection)===tomorrow,updates,due:dueToday,overdue,tasks:updates||dueToday||overdue};
}
function metricCounts(records,now=new Date()){const counts=Object.fromEntries(Object.keys(metricLabels).map(k=>[k,0]));for(const record of records){const flags=metricFlags(record,now);for(const k of Object.keys(counts))if(k!=='tasks'&&flags[k])counts[k]++;counts.tasks+=Number(flags.updates)+Number(flags.due)+Number(flags.overdue)}return counts}
function renderMetrics(now){const counts=metricCounts(snapshot,now);for(const [k,n] of Object.entries(counts)){const el=$('metric-'+k);if(el)el.textContent=String(n)}for(const k of ['unscheduled','scheduled','inspected'])$('pipeline-'+k).style.flexGrow=String(counts[k]);}
function openMetric(k){if(!Object.hasOwn(metricLabels,k))return;metricFilter=k;detailMetric=null;setView('metric')}

function render(){
 const metricNow=new Date();renderMetrics(metricNow);
 const list=$('list');list.replaceChildren();let pending=0,scheduled=0;const active=snapshot.filter(({o})=>!['submitted','cancelled'].includes(o.status));const upcoming=active.filter(({o})=>o.status==='scheduled'&&o.inspection_at&&Date.parse(o.inspection_at)>=Date.now()).sort((a,b)=>Date.parse(a.o.inspection_at)-Date.parse(b.o.inspection_at));const next=$('next-inspection');next.replaceChildren();if(upcoming.length){const o=upcoming[0].o;node('strong',new Date(o.inspection_at).toLocaleString(),next);node('p',o.property_address,next);button('Open assignment',next,async()=>{selected=o.id;setView('detail')})}else node('p','No upcoming inspections.',next);const q=$('search').value.trim().toLowerCase();
 for(const {o,a,u} of (view==='scheduled'?[...snapshot].sort((a,b)=>(Date.parse(a.o.inspection_at)||Infinity)-(Date.parse(b.o.inspection_at)||Infinity)):snapshot)){const needs=metricFlags({o,a,u},metricNow).updates;if(needs)pending++;if(o.status==='scheduled'&&o.inspection_at&&Date.parse(o.inspection_at)>=Date.now())scheduled++;if(!['all','pending','detail','metric'].includes(view)||(view==='metric'&&!metricFlags({o,a,u},metricNow)[metricFilter])||(view==='detail'&&o.id!==selected)||(view==='pending'&&!needs)||(view==='scheduled'&&o.status!=='scheduled')||(view!=='detail'&&q&&![o.order_number,o.property_address,o.client_name].some(v=>String(v).toLowerCase().includes(q))))continue;
 const card=node('article','',list);node('h3',o.order_number+' · '+o.property_address,card);node('span',o.status,card).className='status';if(o.inspection_at)node('p','Inspection: '+new Date(o.inspection_at).toLocaleString(),card);node('p',o.client_name+' | Due '+(o.due_at?new Date(o.due_at).toLocaleString():'not set'),card);
 if(needs)node('strong','Client update needed',card);if(view==='metric'){const f=metricFlags({o,a,u},metricNow);if(f.overdue)node('p','Report overdue',card);if(f.due)node('p','Report due today',card);}if(view!=='detail'){button('Open assignment',card,async()=>{selected=o.id;detailMetric=view==='metric'?metricFilter:null;setView('detail')});continue;}
 if(detailMetric)button('Back to '+metricLabels[detailMetric],card,async()=>openMetric(detailMetric));if(calendarReturn)button('Back to calendar',card,async()=>setView('scheduled'));const edit=node('details','',card);node('summary','Edit assignment',edit);
 const fields={};for(const [key,label] of [['order_number','Order number'],['property_address','Fictional address'],['client_name','Fictional client'],['due_at','Due date/time']]){const l=node('label',label,edit);const input=node('input','',l);input.type=key==='due_at'?'datetime-local':'text';input.value=key==='due_at'?localDate(o[key]):o[key];fields[key]=input}
 button('Save changes',edit,async()=>{const body={};for(const [key,input] of Object.entries(fields)){body[key]=key==='due_at'?iso(input.value):input.value.trim();if(key!=='due_at'&&!body[key])throw Error('Complete all required fields')}const rows=await table('assignments','id=eq.'+o.id,{method:'PATCH',body,prefer:'return=representation'});if(rows?.length!==1)throw Error('Assignment not updated. Refresh records.');await load();message('Assignment updated')});
 button('Delete fictional assignment',edit,async()=>{if(!confirm('Permanently delete this assignment and its contact and update history?'))return;const rows=await table('assignments','id=eq.'+o.id,{method:'DELETE',prefer:'return=representation'});if(rows?.length!==1)throw Error('Assignment not deleted. Refresh records.');selected=null;setView('all');await load();message('Assignment deleted')});

 const status=node('select','',card);status.setAttribute('aria-label','Assignment status');for(const v of ['new','contacting','scheduled','inspected','submitted','cancelled']){const opt=node('option',v,status);opt.value=v}status.value=o.status;
 const date=node('input','',card);date.type='datetime-local';date.value=localDate(o.inspection_at);date.setAttribute('aria-label','Inspection date and time');
 button('Save status and inspection',card,async()=>{if(status.value==='scheduled'&&!date.value)throw Error('Enter an inspection date and time');const rows=await table('assignments','id=eq.'+o.id,{method:'PATCH',body:{status:status.value,inspection_at:iso(date.value)},prefer:'return=representation'});if(rows?.length!==1)throw Error('Assignment not updated. Refresh records.');await load();message('Saved')});
 const method=node('select','',card);method.setAttribute('aria-label','Contact method');for(const v of ['call','text','email','other']){const opt=node('option',v,method);opt.value=v}
 const outcome=node('input','',card);outcome.placeholder='Fictional contact outcome';outcome.setAttribute('aria-label','Contact outcome');
 button('Log contact attempt',card,async()=>{if(!outcome.value.trim())throw Error('Enter an outcome');await table('contact_attempts','',{method:'POST',body:{assignment_id:o.id,method:method.value,outcome:outcome.value.trim()},prefer:'return=minimal'});await load();message('Contact saved')});
 button('Mark client updated',card,async()=>{await table('client_updates','',{method:'POST',body:{assignment_id:o.id,notes:'Synthetic status update recorded'},prefer:'return=minimal'});await load();message('Update saved')});
 for(const x of a)node('p',new Date(x.occurred_at).toLocaleString()+' · '+x.method+' · '+x.outcome,card);
 for(const x of u)node('small',new Date(x.occurred_at).toLocaleString()+' · '+x.notes,card);
 }$('summary').textContent=({home:'Home',all:'Assignments',pending:'Client updates needed',scheduled:'Calendar',add:'New assignment',detail:'Assignment details',map:'Map view',mileage:'Mileage',import:'Import order',reports:'Business reports',log:'Appraisal log',history:'Property history',metric:metricLabels[metricFilter]})[view];if(!list.children.length&&['all','pending','detail','metric'].includes(view))node('p','No matching assignments.',list);renderCalendar();renderHistory();if(view==='add')refreshNewHistory();
}
$('logout').onclick=()=>run(async()=>{if(!confirm('Reset all fictional records and preferences?'))return;db=seedDemo();persist();calendarMode='month';calendarDate=new Date();businessHours=defaultHours();visibility=visibilityDefaults();showAllHours=false;settingsOpen=false;for(const [k,v] of [['fm.calendar.view','month'],['fm.calendar.hours',JSON.stringify(businessHours)],['fm.calendar.visibility',JSON.stringify(visibility)]])demoStore.setItem(k,v);selected=null;setView('home');await load();message('Demo reset')});
$('refresh').onclick=()=>run(async()=>{await load();message('Records refreshed')});
$('add').onsubmit=e=>{e.preventDefault();const f=Object.fromEntries(new FormData(e.target));run(async()=>{await table('assignments','',{method:'POST',body:{...f,due_at:iso(f.due_at)},prefer:'return=minimal'});e.target.reset();$('new-history-date').value=dateKey(new Date());$('new-history-alert').replaceChildren();setView('all');await load();message('Assignment saved')})};
$('seed').onclick=()=>run(async()=>{await table('assignments','on_conflict=owner_id,order_number',{method:'POST',prefer:'resolution=ignore-duplicates,return=minimal',body:[{order_number:'DEMO-001',property_address:'100 Example Lane (fictional)',client_name:'Demo AMC'},{order_number:'DEMO-002',property_address:'200 Sample Road (fictional)',client_name:'Sample Lender'}]});await load();message('Sample orders ready (existing orders retained)')});
function setView(next){if(next!=='metric'&&next!=='detail'){metricFilter=null;detailMetric=null;}if(next==='metric')detailMetric=null;$('history-screen').hidden=next!=='history';if(next!=='detail')calendarReturn=false;if(next!=='scheduled'&&next!=='detail'){showAllHours=false;settingsOpen=false;}$('calendar').hidden=next!=='scheduled';if(next!==view)$('search').value='';view=next;$('home').hidden=next!=='home';$('screen').hidden=next==='home';$('add').hidden=next!=='add';$('search-label').hidden=!['all','pending','metric'].includes(next);const planned={map:'Property pins and appointment-aware route planning',mileage:'Estimated round-trip mileage and allocation to assignments',import:'Camera, email and PDF order extraction',reports:'Fees and production summaries',log:'Assignment log and export'};const info=$('module-info');info.hidden=!(next in planned);info.textContent=next in planned?planned[next]+' — planned, not available yet.':'';for(const v of ['home','all','pending','scheduled','add'])$('nav-'+v).setAttribute('aria-pressed',String(v===next));render()}
for(const v of ['home','all','pending','scheduled','add'])$('nav-'+v).onclick=()=>{if(!busy){if(v==='pending')openMetric('tasks');else setView(v)}};
document.querySelectorAll('[data-metric]').forEach(b=>b.onclick=()=>{if(!busy)openMetric(b.dataset.metric)});
document.querySelectorAll('[data-view]').forEach(b=>b.onclick=()=>{if(!busy)setView(b.dataset.view)});
$('search').oninput=()=>{if(!busy)render()};
$('history-date').value=dateKey(new Date());$('new-history-date').value=dateKey(new Date());$('new-history-date').onchange=refreshNewHistory;$('history-query').oninput=renderHistory;$('history-date').onchange=()=>{renderHistory();refreshNewHistory()};$('add').elements.namedItem('property_address').oninput=refreshNewHistory;setView('home');load();
$('feedback-save').onclick=()=>{const value=$('feedback-text').value.trim();if(!value){message('Enter feedback first');return}const blob=new Blob(['Field Manager demo feedback\n'+value],{type:'text/plain'});const url=URL.createObjectURL(blob);const a=document.createElement('a');a.href=url;a.download='field-manager-feedback.txt';a.click();URL.revokeObjectURL(url);message('Feedback file prepared. Share it with the developer yourself.')};
