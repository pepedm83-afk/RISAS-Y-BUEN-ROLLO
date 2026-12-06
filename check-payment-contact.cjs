const fs=require('node:fs');
const {initializeTestEnvironment,assertSucceeds,assertFails}=require('@firebase/rules-unit-testing');
const {doc,setDoc,getDoc,getDocs,collection,serverTimestamp,Timestamp,deleteDoc}=require('firebase/firestore');
(async()=>{
 const env=await initializeTestEnvironment({projectId:'demo-risas',firestore:{host:'127.0.0.1',port:8088,rules:fs.readFileSync('comunidad/firestore.rules','utf8')}});
 try{
 await env.withSecurityRulesDisabled(async c=>{
 const d=c.firestore();
 for(const uid of ['creator','manager','member','target','other']){
 await setDoc(doc(d,'profiles',uid),{name:uid,phone:'+34600000111'});
 await setDoc(doc(d,'membershipReviews',uid),{active:true,phone:'+34600000111'});}
 await setDoc(doc(d,'grants/manager'),{role:'group',groups:['g']});
 for(const id of ['paid','free','unrelated']){await setDoc(doc(d,'events',id),{createdBy:id==='unrelated'?'other':'creator',group:id==='unrelated'?'x':'g',activityDeposit:id==='free'?0:15});await setDoc(doc(d,'events',id,'attendees/target'),{name:'Target'});}
 });
 const context=uid=>env.authenticatedContext(uid,{email:uid+'@example.com',email_verified:true}).firestore();
 const manager=context('manager'),creator=context('creator'),member=context('member');
 const select=(db,uid,eventId='paid',targetUid='target')=>setDoc(doc(db,'paymentContactAccess',uid),{eventId,targetUid,createdAt:serverTimestamp()});
 await assertFails(getDoc(doc(manager,'profiles/target')));
 await assertFails(select(member,'member'));
 await assertFails(select(manager,'creator'));
 await assertFails(select(manager,'manager','unrelated'));
 await assertFails(select(manager,'manager','free'));
 await assertFails(select(manager,'manager','paid','other'));
 await assertSucceeds(select(manager,'manager'));
 await assertSucceeds(getDoc(doc(manager,'profiles/target')));
 await assertFails(getDoc(doc(manager,'profiles/other')));
 await assertFails(getDocs(collection(manager,'profiles')));
 await assertFails(getDoc(doc(member,'profiles/target')));
 await assertSucceeds(select(creator,'creator'));
 await assertSucceeds(getDoc(doc(creator,'profiles/target')));
 await env.withSecurityRulesDisabled(async c=>{await setDoc(doc(c.firestore(),'paymentContactAccess/manager'),{eventId:'paid',targetUid:'target',createdAt:Timestamp.fromMillis(Date.now()-120000)});});
 await assertFails(getDoc(doc(manager,'profiles/target')));
 await assertSucceeds(select(manager,'manager'));
 await env.withSecurityRulesDisabled(async c=>{await deleteDoc(doc(c.firestore(),'grants/manager'));});
 await assertFails(getDoc(doc(manager,'profiles/target')));
 console.log('OK: teléfono solo para gestor/creador, evento con Bizum e inscrito concreto; sin acceso general, sin terceros, con caducidad y revocación.');
 }finally{await env.clearFirestore();await env.cleanup();}
})().catch(e=>{console.error(e);process.exit(1)});
