const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict'),{JSDOM}=require('jsdom');
const html=fs.readFileSync('comunidad/index.html','utf8'),src=html.match(/<script type="module">([\s\S]*?)<\/script>/)[1];
const dom=new JSDOM('<main></main>',{runScripts:'outside-only'}),c=dom.getInternalVMContext();
let reads=0,writes=0,scope,allowed=true;
Object.assign(c,{user:{uid:'manager'},db:{},canManageEvent:()=>allowed,canManageGroups:()=>false,doc:(_, ...parts)=>parts.join('/'),serverTimestamp:()=>0,setDoc:async(_,data)=>{writes++;scope=data.targetUid},getDoc:async()=>{reads++;const uid=scope;await Promise.resolve();return {data:()=>({phone:uid==='a'?'+34611111111':'+34622222222'})}},el:(tag,text)=>{const n=c.document.createElement(tag);if(text)n.textContent=text;return n},button:(p,t,f)=>{const b=c.document.createElement('button');b.textContent=t;b.onclick=f;p.append(b)}});
vm.runInContext(src.slice(src.indexOf('let paymentContactQueue='),src.indexOf('async function readRosterExtras(')),c);
const pause=()=>new Promise(r=>setTimeout(r,25));
(async()=>{
 const host={},row=c.document.createElement('details');c.document.body.append(row);c.addPaymentContact(row,{id:'paid'},{uid:'a'},host);await pause();assert.equal(reads,0,'Closed rows must not read phones');
 row.open=true;await pause();assert.equal(reads,1);assert.match(row.textContent,/611111111/);
 row.open=false;await pause();row.open=true;await pause();assert.equal(reads,1,'Reopening reuses phone');
 const phones=await Promise.all([c.readPaymentContact({id:'paid'},'a'),c.readPaymentContact({id:'paid'},'b')]);assert.equal(phones[0],'+34611111111');assert.equal(phones[1],'+34622222222');
 allowed=false;await assert.rejects(c.readPaymentContact({id:'paid'},'a'));assert.equal(reads,3);
 console.log('OK: no phone queries on closed rows, cached reopen, serialised concurrent identities and revoked UI access.');
})().catch(e=>{console.error(e);process.exit(1)});
