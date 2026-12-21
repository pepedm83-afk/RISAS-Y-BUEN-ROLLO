const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict'),{JSDOM}=require('jsdom');
const html=fs.readFileSync('comunidad/index.html','utf8'),src=html.match(/<script type="module">([\s\S]*?)<\/script>/)[1];
const dom=new JSDOM(html.replace(/<script[\s\S]*?<\/script>/g,''),{runScripts:'outside-only'}),c=dom.getInternalVMContext();
const el=(tag,text)=>{const n=c.document.createElement(tag);if(text)n.textContent=text;return n};
let rosterReads=0,dataReads=0,roster;
Object.assign(c,{user:{uid:'viewer'},savedProfileName:'Viewer',activityPeople:r=>r.activityPeople??r.companions+1,activityName:e=>e.activityLabel==='Hotel'?'Hotel':'Actividad',el,
 button:(p,t,f)=>{const b=el('button',t);b.type='button';b.onclick=f;p.append(b);return b},
 readAttendance:async()=>{rosterReads++;return roster},readRosterExtras:async()=>({payments:new Map(),checkins:new Map()}),canManageEvent:()=>false,
 updateCardFromRoster:()=>{},watchAttendance:()=>{},addParticipationChoice:()=>{},getDoc:()=>{dataReads++;throw Error('Unexpected read')}
});
vm.runInContext(src.slice(src.indexOf('function attendanceSeatStates('),src.indexOf('const templateCache=')),c);
// Load just the real seat-status helpers and full attendance renderer.
const base={id:'e',meal:'Restaurante',mealCapacity:10,capacity:10,start:'2026-12-27T13:00:00Z'};
const person={uid:'other',name:'Persona',companions:1,activityPeople:2,mealPeople:2};
function cases(counts){return c.attendanceSeatStates(base,person,{confirmed:2},counts)}
assert.deepEqual(Array.from(cases({activity:0,meal:2}),s=>[s.kind,s.confirmed,s.waiting]),[['activity',0,2],['meal',2,0]]);
assert.deepEqual(Array.from(cases({activity:2,meal:0}),s=>[s.confirmed,s.waiting]),[[2,0],[0,2]]);
assert.deepEqual(Array.from(cases({activity:1,meal:0}),s=>[s.confirmed,s.waiting]),[[1,1],[0,2]]);
assert.deepEqual(Array.from(c.attendanceSeatStates(base,person,{confirmed:1},null),s=>[s.confirmed,s.waiting]),[[1,1],[1,1]],'Shared capacity preserves partially confirmed parties');
assert.equal(c.attendanceSeatStates(base,{...person,activityPeople:0},{confirmed:2},{activity:0,meal:2}).length,1,'Solo comida has no activity wait');
assert.equal(c.attendanceSeatStates(base,{...person,mealPeople:0},{confirmed:2},{activity:2,meal:0}).length,1,'Solo actividad has no meal wait');
const detail=el('details'),summary=el('summary','Persona');summary.className='attendee-summary';detail.append(summary);c.document.body.append(detail);
c.appendSeatWaitNotice(summary,base,person,cases({activity:0,meal:2}));let badge=summary.querySelector('button'),preview=summary.querySelector('.seat-status-preview');
assert(badge);assert.equal(badge.textContent,'🎟️ Sin plaza');assert(preview.hidden);badge.click();assert(!preview.hidden);assert(!detail.open,'Inspecting the wait must not open the full attendee record');assert.match(preview.textContent,/Actividad · ⏳ 2 sin plaza/);assert.match(preview.textContent,/Comida · ✅ 2 con plaza/);assert.equal(badge.getAttribute('aria-expanded'),'true');badge.click();assert(preview.hidden);
const full=el('summary');c.appendSeatWaitNotice(full,base,person,cases({activity:2,meal:2}));assert.equal(full.childNodes.length,0,'Fully confirmed attendees have no waiting notice');
assert.equal(dataReads,0,'Toggling must use loaded data only');
(async()=>{
 for(const counts of [{activity:0,meal:2},{activity:2,meal:0},{activity:1,meal:1},{activity:0,meal:0},{activity:2,meal:2}]){
  const seat={uid:person.uid,confirmed:2,requested:2};roster={event:base,rows:[person],confirmed:[seat],waiting:[],parties:new Map([[person.uid,seat]]),revision:1,used:2,waitingPeople:0,separate:Object.fromEntries(['activity','meal'].map(k=>[k,{confirmed:counts[k]?[{uid:person.uid,confirmed:counts[k]}]:[],used:counts[k],waitingPeople:2-counts[k]}]))};
  const host=el('div');c.document.body.append(host);await c.attendance(base,host);
  const outer=host.querySelector('.attendee-row'),s=outer.querySelector('summary'),notice=s.querySelector('.seat-wait-notice');
  assert.equal(!!notice,counts.activity<2||counts.meal<2,'Non-admin viewer sees the wait of another attendee');
  const icons=[...s.children].filter(n=>n.tagName==='SPAN'&&!n.className).map(n=>n.textContent).join(' ');
  assert.equal(icons.includes('🎟️'),counts.activity>0);assert.equal(icons.includes('🍽️'),counts.meal>0,'Food icon represents confirmed meals only');
  if(notice){assert.equal(notice.textContent,[counts.activity<2?'🎟️':'',counts.meal<2?'🍽️':''].filter(Boolean).join(' ')+' Sin plaza');const before=rosterReads;notice.click();assert.equal(rosterReads,before);assert(!outer.open);}
  host.remove();
 }
 assert.equal(dataReads,0);new vm.SourceTextModule(src);console.log('OK: public notice, activity/meal independently, companions, partial and shared places, confirmed icons only, click without opening attendee or reading data; module parses.');
})().catch(error=>{console.error(error);process.exit(1)});
