const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict'),{JSDOM}=require('jsdom');
const html=fs.readFileSync('comunidad/index.html','utf8'),src=html.match(/<script type="module">([\s\S]*?)<\/script>/)[1];
const dom=new JSDOM('<main></main>',{runScripts:'outside-only'}),c=dom.getInternalVMContext();
let reads=[],rosterReads=0,writes=[],pay={},row={companions:2,mealPeople:2,activityPeople:3},revision=1,seat=1,fail=false;
const event={id:'event',title:'Comida',activityDeposit:10,mealDeposit:15,capacity:4};
Object.assign(c,{user:{uid:'me'},generation:1,db:{},participant:()=>true,activityName:()=> 'Actividad',activityPeople:r=>r.activityPeople??r.companions+1,confirm:()=>true,msg:()=>{},
 el:(tag,text)=>{const n=c.document.createElement(tag);if(text)n.textContent=text;return n},
 button:(p,t,f)=>{const b=c.document.createElement('button');b.textContent=t;b.onclick=f;p.append(b);return b},
 doc:(_, ...parts)=>parts.join('/'),
 getDoc:async path=>{reads.push(path);if(fail)throw Error('offline');const data=path.endsWith('/me')?(path.includes('/payments/')?pay:row):path.includes('/attendanceState/')?{revision}:event;return {exists:()=>data!=null,data:()=>data}},
 readAttendance:async()=>{rosterReads++;return {event,revision,rows:row?[{uid:'me',...row}]:[],parties:new Map([['me',{confirmed:seat}]])}},
 runTransaction:async(_,fn)=>fn({get:c=>globalGet(c),set:(_,value)=>{writes.push(value);Object.assign(pay,value)}})
});
async function globalGet(path){return c.getDoc(path)}
vm.runInContext(src.slice(src.indexOf('function ownBizumKinds('),src.indexOf('function render(){')),c);
async function open(){const main=c.document.querySelector('main');main.replaceChildren();const h=c.addOwnBizum(main,event);assert.equal(reads.length,0,'Closed cards must not read payments');await c.loadOwnBizum(event,h);return h}
(async()=>{
 let h=await open();assert.match(h.textContent,/Bizum por pagar/);assert.equal(reads.length,2);assert.equal(rosterReads,0,'Opening must only read own inscription and payment');
 await h.querySelector('button').onclick();assert.match(h.textContent,/10,00/);assert.match(h.textContent,/15,00/);assert(!h.textContent.includes('30,00'),'Charge only confirmed places in partial bookings');
 await [...h.querySelectorAll('button')].find(b=>b.textContent==='He pagado actividad').onclick();assert.equal(pay.activity,'reported');assert.equal(writes.length,1);
 pay={activity:'reported',meal:'reported'};reads=[];h=await open();assert.match(h.textContent,/En revisión/);const before=rosterReads;await h.querySelector('button').onclick();assert.equal(rosterReads,before,'Review details must not load a roster');
 pay={activity:'confirmed',meal:'confirmed'};reads=[];h=await open();assert.match(h.textContent,/Pagado/);await h.querySelector('button').onclick();assert.equal(rosterReads,before);assert.equal(h.querySelectorAll('button').length,1);
 pay={};seat=0;reads=[];h=await open();await h.querySelector('button').onclick();assert.match(h.textContent,/En espera/);assert.equal(h.querySelectorAll('button').length,1,'Waiting parties must not report payment');
 // Independent meal/activity limits must use their own confirmed counts.
 c.readAttendance=async()=>({event:{...event,mealCapacity:5},revision,rows:[{uid:'me',...row}],parties:new Map(),separate:{activity:{confirmed:[]},meal:{confirmed:[{uid:'me',confirmed:2}]}}});
 reads=[];h=await open();await h.querySelector('button').onclick();assert.match(h.textContent,/30,00/);assert(![...h.querySelectorAll('button')].some(b=>b.textContent==='He pagado actividad'));
 // A removed inscription, revoked session or network failure never appears as paid.
 row=null;reads=[];h=await open();assert.equal(h.textContent,'');row={companions:0,mealPeople:0};reads=[];fail=true;const main=c.document.querySelector('main');h=c.addOwnBizum(main,event);await assert.rejects(c.loadOwnBizum(event,h));assert.match(h.textContent,/Reintentar Bizum/);
 // The event toggle wires the panel lazily; personal reporting has moved out of attendee rows.
 assert(html.includes('if(detail.open&&ownBizum)run(()=>loadOwnBizum(e,ownBizum))'));
 assert(!html.includes("if(r.uid===user.uid&&status==='pending')button(p,"));
 console.log('OK: personal-only opening, pending/review/paid, partial and split capacity, waiting block, reporting, removed reservation and read failure.');
})().catch(e=>{console.error(e);process.exit(1)});
