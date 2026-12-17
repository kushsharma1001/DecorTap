import {emailAddress} from './account.mjs';
import {readSubmissions} from './receipts.mjs';
import {digest,random,sql,vapid,allowedEndpoint,flushNotifications,maintain} from './push.mjs';
import { Buffer } from 'node:buffer';
import defaults from './catalogue.mjs';
const standard=new Map(defaults.map(p=>[p.id,p]));
const utf=new TextEncoder();
const clock=()=>Date.now();
const sessionTime=8*3600*1000;
const occasions=['Wedding','Anniversary','Birthday'];

const fail=(status,message)=>{throw Object.assign(Error(message),{status})};
const check=(condition,msg='Please check the supplied details.')=>{if(!condition)fail(400,msg)};
const text=(v,len=150)=>typeof v==='string'?v.trim().slice(0,len):'';
const number=(n,max=999999999)=>['string','number'].includes(typeof n)&&Number.isFinite(+n)&&+n>=0&&+n<=max;
const idOK=v=>typeof v==='string'&&/^[A-Za-z0-9_-]{1,64}$/.test(v);
const obj=o=>o&&typeof o==='object'&&!Array.isArray(o);
const sameHeaders={'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff','Cross-Origin-Resource-Policy':'same-origin','Referrer-Policy':'no-referrer'};
const reply=(body,status=200,headers={})=>Response.json(body,{status,headers:{...sameHeaders,...headers}});
const getSessionName=env=>env.APP_ORIGIN.startsWith('https:')?'__Host-decor_session':'decor_local';
function cookie(env,value,age){
 return {'Set-Cookie':getSessionName(env)+'='+value+'; HttpOnly; SameSite=Strict; Path=/; Max-Age='+age+(env.APP_ORIGIN.startsWith('https:')?'; Secure':'')};
}
async function readBody(req,max){
 check(req.headers.get('content-type')?.split(';')[0]==='application/json','JSON required.');
 const large=()=>fail(413,'This request is too large. Use fewer or smaller photos.');
 if(Number(req.headers.get('Content-Length'))>max)large();
 const reader=req.body?.getReader();check(reader);
 const decoder=new TextDecoder();let total=0,raw='';
 while(true){
  const {value,done}=await reader.read();if(done)break;
  total+=value.byteLength;if(total>max){await reader.cancel();large()}
  raw+=decoder.decode(value,{stream:true});
 }
 let data;
 try{data=JSON.parse(raw+decoder.decode())}catch{fail(400,'Invalid request.')}
 check(obj(data));return data;
}
async function throttle(db,scope,ip,max,seconds){
 const now=clock(),key=await digest(scope+':'+ip);
 const row=await sql(db,'INSERT INTO limits(who,until_time,attempts) VALUES(?,?,1) ON CONFLICT(who) DO UPDATE SET attempts=CASE WHEN until_time<=? THEN 1 ELSE attempts+1 END, until_time=CASE WHEN until_time<=? THEN excluded.until_time ELSE until_time END RETURNING attempts',key,now+seconds*1000,now,now).first();
 if(row.attempts>max)fail(429,'Too many attempts. Please try again later.');
}
// A per-deployment secret stays outside D1. The browser performs a salted,
// 600,000 iteration PBKDF2 derivation before sending the credential over TLS.
async function keyed(env,purpose,subject){
 if(!env.AUTH_PEPPER||env.AUTH_PEPPER.length<40)fail(503,'Account setup is incomplete.');
 const key=await crypto.subtle.importKey('raw',utf.encode(env.AUTH_PEPPER),{name:'HMAC',hash:'SHA-256'},false,['sign']);
 return Buffer.from(await crypto.subtle.sign('HMAC',key,utf.encode(JSON.stringify([purpose,subject])))).toString('base64url');
}
function accountName(value){
 const name=typeof value==='string'?value.trim().toLowerCase().normalize('NFC'):'';
 if(name.includes('@'))return '@'+contactEmail(name);
 const word=name.replace(/^#/,'');
 check(/^[\p{L}\p{N}][\p{L}\p{N}\p{M}._-]*$/u.test(word),
  'Try a name, a hashtag like #abhiwedsdiya or your email. Leave out spaces.');
 check([...word].length<=64,'Use up to 64 characters after the optional #, or use your email.');
 check(!['planner','admin','decortap','support','decor-tap'].includes(word),'This username is reserved. Try your own name or wedding hashtag.');
 return '@'+name;
}
function submissionName({username,email}){
 if(!username)return email;
 return username.startsWith('#')||username.includes('@')?username:'@'+username;
}
function contactFields(data){
 const name=typeof data.name==='string'?data.name.trim().replace(/\s+/g,' '):'';
 check(name.length>=2&&name.length<=100&&/\p{L}/u.test(name),'Enter your full name.');
 return {name,email:contactEmail(data.email),phone:contactPhone(data.phone)};
}
function contactEmail(value){
 const email=typeof value==='string'?value.trim().toLowerCase():'';
 const [local,domain,...rest]=email.split('@');
 check(email.length<=160&&local&&local.length<=64&&domain&&!rest.length&&
  /^[a-z0-9_+%-]+(?:\.[a-z0-9_+%-]+)*$/i.test(local)&&
  /^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/i.test(domain),
  'Enter a valid email address.');
 return email;
}
function contactPhone(value){
 const raw=typeof value==='string'?value.trim():'';
 const phone=raw.replace(/[\s().-]/g,'');
 check(raw.length<=32&&/^\+?[0-9]{7,15}$/.test(phone)&&/[1-9]/.test(phone),
  'Enter a valid phone number with 7 to 15 digits.');
 return phone;
}
const addContacts=(db,id,contact)=>sql(db,'INSERT INTO customer_contacts(account_id,email,phone) VALUES(?,?,?)',id,contact.email,contact.phone);
// Both login fields share a namespace. The database guards concurrent sign-ups.
const loginTaken=(db,value)=>sql(db,`SELECT 1 AS present FROM customer_accounts WHERE email=?
 UNION ALL SELECT 1 FROM customer_contacts WHERE email=? LIMIT 1`,'@'+value,value).first();

// Self-registered accounts keep their original @username as the password derivation
// identity. Resolve aliases before computing either the salt or verifier.
async function resolveIdentifier(db,data){
 const value=data.identifier??data.username??data.email;
 const id=typeof value==='string'?value.trim().toLowerCase():'';
 if(!id.includes('@')||id.startsWith('@'))return accountName(id.replace(/^@/,''));
 check(id.length<=160,'Enter your email or username.');
 const account=await sql(db,'SELECT a.email AS handle FROM customer_contacts c JOIN customer_accounts a ON a.id=c.account_id WHERE c.email=?',id).first();
 // An email can itself be the username. Before registration the contact row
 // does not exist yet, so derive the same salt from the prospective handle.
 return account?.handle||'@'+id;
}
function verifier(env,handle,proof){
 check(typeof proof==='string'&&/^[a-f0-9]{64}$/.test(proof),'Enter your password.');
 return keyed(env,'password:v1',[handle,proof]);
}

// Only the session determines which account can be changed. Recheck the session
// and password in the write itself, including during a concurrent reset.
async function changeAccount(req,env,action){
 const user=await session(req,env);
 const db=env.DB,id=user.identity;
 if(!user.email.startsWith('@'))fail(403,'A registered customer account is required.');
 const initial=action==='complete-profile',password=action==='change-password';
 if(initial&&await sql(db,'SELECT 1 FROM customer_contacts WHERE account_id=?',id).first())fail(409,'Contact details have already been saved.');
 const data=await readBody(req,1800);
 const allowed=password?['currentProof','newProof']:initial?['currentProof','phone','email']:['currentProof','phone'];
 check(Object.keys(data).every(k=>allowed.includes(k)),'You cannot edit those account details.');
 const current=await verifier(env,user.email,data.currentProof);
 const next=password?await verifier(env,user.email,data.newProof):null;
 const phone=password?null:contactPhone(data.phone);
 const email=initial?contactEmail(data.email):null;
 await throttle(db,'account-change',id,12,600);
 const wrong=()=>fail(403,'Check your current password and try again.');
 const authorized='SELECT 1 FROM customer_accounts a JOIN customer_sessions s ON a.id=s.customer WHERE a.id=? AND a.key_digest=? AND s.digest=? AND s.expires>?';
 const args=[id,current,user.hash,clock()];
 if(password){
  check(current!==next,'Choose a different new password.');
  const sid=random(),hash=await digest(sid),expires=clock()+sessionTime;
  // The new random session only exists if the first statement succeeded.
  // The rest of the transaction is a no-op on a failed password check.
  const rotated='EXISTS (SELECT 1 FROM customer_sessions WHERE customer=? AND digest=?)';
  const [changed]=await db.batch([
   sql(db,'UPDATE customer_sessions SET digest=?,expires=? WHERE digest=? AND customer=? AND EXISTS ('+authorized+') RETURNING expires',hash,expires,user.hash,id,...args),
   sql(db,'UPDATE customer_accounts SET key_digest=? WHERE id=? AND '+rotated,next,id,id,hash),
   sql(db,'DELETE FROM customer_sessions WHERE customer=? AND digest<>? AND '+rotated,id,hash,id,hash)
  ]);
  if(!changed.results.length)wrong();
  return reply({ok:true},200,cookie(env,sid,sessionTime/1000));
 }
 // Username-only accounts can supply missing contacts once. This insert
 // never updates a saved name, email or username, even on simultaneous requests.
 let row;
 if(initial){
  try{
   row=await sql(db,'INSERT INTO customer_contacts(account_id,email,phone) SELECT ?,?,? WHERE EXISTS ('+authorized+') RETURNING phone',id,email,phone,...args).first();
  }catch(e){
   if(await sql(db,'SELECT 1 FROM customer_contacts WHERE account_id=?',id).first())fail(409,'Contact details have already been saved.');
   if(await loginTaken(db,email))fail(409,'Email unavailable. Use a different address.');
   throw e;
  }
 }else{
  row=await sql(db,'UPDATE customer_contacts SET phone=? WHERE account_id=? AND EXISTS ('+authorized+') RETURNING phone',phone,id,...args).first();
 }
 if(!row)wrong();
 return reply(initial?{email,phone}:{phone});
}

async function passwordAuth(req,env,ip,route){
 const plannerOnly=route==='planner-signin',action=plannerOnly?'signin':route;
 const db=env.DB;
 await throttle(db,'self-'+action,ip,action==='register'?6:action==='salt'?60:12,600);
 const data=await readBody(req,1800);
 if(action==='register'&&['admin','planner','isAdmin','is_admin','permissions'].some(k=>Object.hasOwn(data,k)))fail(403,'Only customers can register here.');
 const handle=action==='register'?accountName(data.username):await resolveIdentifier(db,data);
 if(action==='salt')return reply({salt:await keyed(env,'salt:v1',handle)});
 if(data.role!==undefined&&data.role!=='customer')fail(403,'Only customers can register here.');
 const hashed=await verifier(env,handle,data.proof);
 const sid=random(),sidHash=await digest(sid),expires=clock()+sessionTime;
 const insertSession=sql(db,`INSERT INTO customer_sessions(digest,customer,expires)
  SELECT ?,a.id,? FROM customer_accounts a JOIN account_roles r ON a.id=r.account_id
  WHERE a.email=? AND a.key_digest=? AND (?=0 OR r.role='admin') RETURNING customer`,sidHash,expires,handle,hashed,Number(plannerOnly));
 const answer={planner:false,username:handle.slice(1),expires};
 if(action==='register'){
  const contact=contactFields(data);
  const id=random(),recovery=random();
  const queries=[sql(db,'INSERT INTO customer_accounts(id,email,key_digest,created) VALUES(?,?,?,?)',id,handle,hashed,clock()),
   sql(db,'INSERT INTO self_profiles(account_id,display_name,recovery_digest) VALUES(?,?,?)',id,contact.name,await digest(recovery)),
   addContacts(db,id,contact),
   sql(db,'INSERT INTO account_roles(account_id) VALUES(?)',id),insertSession];
  try{await db.batch(queries)}
  catch(err){
   if(await loginTaken(db,handle.slice(1)))fail(409,'Username unavailable. Try a different one or sign in.');
   if(await loginTaken(db,contact.email))fail(409,'Email unavailable. Try a different address or sign in.');
   throw err;
  }
  answer.recovery=recovery;
 }else if(action==='recover'){
  check(typeof data.recovery==='string'&&/^[a-zA-Z0-9_-]{43}$/.test(data.recovery.trim()),'Check your recovery code.');
  const old=await digest(data.recovery.trim()),next=random(),newDigest=await digest(next);
  const owner=await sql(db,'SELECT a.id FROM customer_accounts a JOIN self_profiles p ON p.account_id=a.id WHERE a.email=? AND a.key_digest IS NOT NULL AND p.recovery_digest=?',handle,old).first();
  if(!owner)fail(401,'Check your email or username and recovery code.');
  // A failed conditional update aborts the batch, including concurrent reuse.
  try{
   await db.batch([
    sql(db,'UPDATE self_profiles SET recovery_digest=CASE WHEN recovery_digest=? THEN ? ELSE NULL END WHERE account_id=?',old,newDigest,owner.id),
    sql(db,'DELETE FROM customer_sessions WHERE customer=?',owner.id),
    sql(db,'UPDATE customer_accounts SET key_digest=? WHERE id=? AND key_digest IS NOT NULL',hashed,owner.id),
    sql(db,'INSERT INTO customer_sessions(digest,customer,expires) VALUES(?,(SELECT id FROM customer_accounts WHERE id=? AND key_digest=?),?)',sidHash,owner.id,hashed,expires)
   ]);
  }catch{fail(409,'This recovery code is no longer available.')}
  answer.recovery=next;
 }else{
  const found=await sql(db,`SELECT a.id,r.role FROM customer_accounts a JOIN account_roles r ON a.id=r.account_id
   WHERE a.email=? AND a.key_digest=?`,handle,hashed).first();
  if(!found||(plannerOnly&&found.role!=='admin'))fail(401,'Check your email or username and password.');
  answer.planner=found.role==='admin';
  const result=await db.batch([
   sql(db,'DELETE FROM customer_sessions WHERE customer=? AND digest NOT IN (SELECT digest FROM customer_sessions WHERE customer=? ORDER BY expires DESC LIMIT 4)',found.id,found.id),
   insertSession
  ]);
  if(!result[1].results?.length)fail(401,'Sign in again to continue.');
 }
 return reply(answer,action==='register'?201:200,cookie(env,sid,sessionTime/1000));
}

// Optional invitation keys can only authenticate invitation customers.
async function login(req,env,ip){
 const db=env.DB;
 await throttle(db,'login',ip,10,600);
 const data=await readBody(req,1600),email=text(data.email,180).toLowerCase(),key=text(data.key,200);
 if(data.role!=='customer'||!/^dtc_[A-Za-z0-9_-]{43}$/.test(key)||email.startsWith('@'))fail(401,'Email or sign-in key is incorrect.');
 const hashed=await digest(key);
 const buyer=await sql(db,'SELECT id FROM customer_accounts WHERE email=? AND key_digest=?',email,hashed).first();
 if(!buyer)fail(401,'Email or sign-in key is incorrect.');
 const sid=random(),expires=clock()+sessionTime;
 const result=await db.batch([
  sql(db,'DELETE FROM customer_sessions WHERE customer=? AND digest NOT IN (SELECT digest FROM customer_sessions WHERE customer=? ORDER BY expires DESC LIMIT 4)',buyer.id,buyer.id),
  sql(db,'INSERT INTO customer_sessions(digest,customer,expires) SELECT ?,id,? FROM customer_accounts WHERE id=? AND key_digest=? RETURNING expires',await digest(sid),expires,buyer.id,hashed)
 ]);
 if(!result[1].results?.length)fail(401,'Sign in again to continue.');
 return reply({email,expires,planner:false},200,cookie(env,sid,sessionTime/1000));
}
async function session(req,env,required=true){
 const name=getSessionName(env)+'=';
 const sid=(req.headers.get('Cookie')||'').split(';').map(c=>c.trim()).find(c=>c.startsWith(name))?.slice(name.length);
 if(sid&&/^[A-Za-z0-9_-]{43}$/.test(sid)){
  const hash=await digest(sid),now=clock();
  // The database decides access for every request. Account identity stays stable across role changes.
  const user=await sql(env.DB,`SELECT a.email,s.expires,coalesce(r.seen,0) AS seen,
   CASE WHEN r.role='admin' AND a.email LIKE '@%' THEN 1 ELSE 0 END AS planner,
   a.id AS identity,c.email AS contact_email
   FROM customer_sessions s JOIN customer_accounts a ON a.id=s.customer
   LEFT JOIN account_roles r ON r.account_id=a.id
   LEFT JOIN customer_contacts c ON c.account_id=a.id
   WHERE s.digest=? AND s.expires>? AND a.key_digest IS NOT NULL`,hash,now).first();
  if(user){
   user.key=await digest('customer|'+user.identity);
   const claimed=req.headers.get('X-Decor-Account');
   if(claimed&&claimed!==user.key)fail(409,'Account changed. Reload this page.');
   return {...user,hash,planner:!!user.planner};
  }
 }
 if(required)fail(401,'Sign in again to continue.');
 return null;
}
async function visitor(req,env,required=true){
 const user=await session(req,env,required);
 if(!user)return null;
 const {email,planner,key}=user;
 if(!email.startsWith('@'))return {email,planner,key,name:''};
 const profile=await sql(env.DB,'SELECT p.display_name,c.email,c.phone FROM self_profiles p LEFT JOIN customer_contacts c ON p.account_id=c.account_id WHERE p.account_id=?',user.identity).first();
 return {accountId:user.identity,email:profile?.email||'',phone:profile?.phone||'',username:email.slice(1),planner,key,name:profile?.display_name||''};
}
async function authenticate(req,env){
 const user=await session(req,env);
 if(!user.planner)fail(403,'Planner access required.');
 return user;
}
async function manageCustomer(req,db){
 const {email:address,mode}=await readBody(req,1000);
 let email;
 try{email=emailAddress(address)}catch{fail(400,'Enter a valid customer email.')}
 check(['add','rotate','disable'].includes(mode));
 if(mode==='add'&&await loginTaken(db,email))fail(409,'This email already has a registered account.');
 const previous=await sql(db,'SELECT id FROM customer_accounts WHERE email=?',email).first();
 if(mode==='add'&&previous)fail(409,'Customer already exists. Use Replace key to restore access.');
 if(mode!=='add'&&!previous)fail(404,'No customer found for this email.');
 const key=mode==='disable'?null:'dtc_'+random();
 if(mode==='add'){
  await sql(db,'INSERT INTO customer_accounts(id,email,key_digest,created) VALUES(?,?,?,?)',random(),email,await digest(key),clock()).run();
 }else{
  await db.batch([
   sql(db,'DELETE FROM customer_sessions WHERE customer=?',previous.id),
   sql(db,'UPDATE customer_accounts SET key_digest=? WHERE id=?',key?await digest(key):null,previous.id)
  ]);
 }
 return reply({email,key},mode==='add'?201:200);
}

const urlPhoto=v=>typeof v==='string'&&/^\/api\/photo\/[a-zA-Z0-9_-]{43}$/.test(v);
async function picture(db,src,visibility,ops,allowRef,owner=''){
 if(!src)return '';
 if(allowRef&&urlPhoto(src)){
  if(visibility==='public'){
   const ref=await sql(db,"SELECT id FROM pictures WHERE id=? AND visibility='public'",src.slice(11)).first();
   check(ref,'Invalid product image.');
  }
  return src;
 }
 check(typeof src==='string'&&src.length<1650000&&src.startsWith('data:image/jpeg;base64,/9j/')&&/^[A-Za-z0-9+/]+={0,2}$/.test(src.slice(23))&&src.slice(23).length%4===0,'Choose a smaller JPEG reference photo.');
 const id=await digest(visibility+owner+src);
 ops.push(sql(db,'INSERT OR IGNORE INTO pictures(id,visibility,jpg,owner) VALUES(?,?,?,?)',id,visibility,src.slice(23),owner));
 return '/api/photo/'+id;
}
function validateClient(c){
 check(obj(c)&&text(c.name)&&typeof c.contact==='string','Enter your name and contact details.');
 const contact=text(c.contact);
 check(/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(contact)||(/^[+\d()\s.-]+$/.test(contact)&&/^\d{7,16}$/.test(contact.replace(/\D/g,''))),'Check the phone number or email.');
 return {name:text(c.name),contact,city:text(c.city),budget:c.budget!==''&&number(c.budget)?+c.budget:'',notes:text(c.notes,3000)};
}
function ensureTicket(e){
 check(typeof e.id==='string'&&/^EN-[A-Z0-9]{6,32}$/.test(e.id)&&occasions.includes(e.occasion)&&Array.isArray(e.events)&&e.events.length<=100&&Array.isArray(e.items)&&e.items.length<=300);
}
const values=res=>res.results.map(x=>JSON.parse(x.doc));
async function allProducts(db){
 return values(await sql(db,"SELECT doc FROM records WHERE bucket='changes' ORDER BY seq").all());
}
function publicCatalog(changes){
 return changes.flatMap(d=>d.hidden?(standard.has(d.id)?[{id:d.id,hidden:true}]:[]):[d]);
}
async function customerRequest(req,env,ctx){
 const db=env.DB,buyer=await visitor(req,env);
 await throttle(db,'enquiry',buyer.key,12,600);
 const raw=await readBody(req,5500000);
 ensureTicket(raw);
 check(raw.format==='decor-tap-enquiry-1'&&raw.items.length>0);
 const fingerprint=await digest(JSON.stringify(raw));
 const duplicate=async()=>{
  const prior=await sql(db,'SELECT customer,fingerprint FROM customer_submissions WHERE ticket=?',raw.id).first();
  if(!prior)return false;
  if(prior.customer!==buyer.key||prior.fingerprint!==fingerprint)fail(409,'Please create a new enquiry.');
  return true;
 };
 if(await duplicate())return reply({id:raw.id,received:true});
 const client=validateClient(raw.client),ops=[],prices=new Map(standard);
 for(const p of await allProducts(db))prices.set(p.id,p);
 const events=raw.events.map(e=>{
  check(obj(e)&&Array.isArray(e.details)&&text(e.name));
  return {name:text(e.name),date:typeof e.date==='string'&&/^\d{4}-\d\d-\d\d$/.test(e.date)?e.date:'',venue:text(e.venue),details:e.details.slice(0,12).map(s=>text(s,1600))};
 });
 const eventNames=new Set(events.map(e=>e.name));
 check(eventNames.size>0&&eventNames.size===events.length,'Select distinct events to share.');
 const items=[];
 for(const i of raw.items){
  check(obj(i)&&Number.isInteger(i.qty)&&i.qty>0&&i.qty<=10000&&eventNames.has(text(i.fn))&&text(i.name),'Assign each selection to a chosen event.');
  const p=prices.get(i.product);
  if(i.product!=='custom'&&(!p||p.hidden||!p.scope.includes(raw.occasion)||p.price!==i.rate))fail(409,'An item or price has changed. Reload the catalogue and review your plan.');
  items.push({product:p?.id||'custom',name:p?.name||text(i.name),rate:p?p.price:null,fn:text(i.fn),qty:i.qty,detail:text(i.detail,3000),unit:p?.unit||'item',productPhoto:p?.photo||'',photo:await picture(db,i.photo,'private',ops,false,raw.id)});
 }
 check(events.every(e=>items.some(i=>i.fn===e.name)),'Choose at least one item for each event.');
 const now=clock();
 const snapshot={id:raw.id,client,occasion:raw.occasion,items,events,created:new Date(now).toISOString()};
 const ticket={...snapshot,submittedBy:submissionName(buyer),stage:'New',internal:''};
 const doc=JSON.stringify(ticket);check(utf.encode(doc).length<=650000,'Shorten the enquiry and try again.');
 ops.push(sql(db,"INSERT INTO records(bucket,id,doc,updated) VALUES('inbox',?,?,?)",ticket.id,doc,now),
  sql(db,'INSERT INTO customer_submissions(ticket,customer,fingerprint,snapshot) VALUES(?,?,?,?)',ticket.id,buyer.key,fingerprint,JSON.stringify(snapshot)),
  sql(db,'INSERT INTO alerts(ticket,created) VALUES(?,?)',ticket.id,now),
  sql(db,`INSERT OR IGNORE INTO admin_outbox(ticket,recipient,next_try) SELECT ?,id,? FROM admin_devices WHERE active_until>? AND account_id IN (SELECT account_id FROM account_roles WHERE role='admin')`,ticket.id,now,now));
 try{await db.batch(ops)}catch(err){
  if(await duplicate())return reply({id:ticket.id,received:true});
  throw err;
 }
 ctx.waitUntil(maintain(env).catch(()=>{}));
 return reply({id:ticket.id,received:true},201);
}
async function workspaceData(db){
 const [versions,rows]=await db.batch([sql(db,'SELECT rev FROM revisions WHERE id=1'),sql(db,'SELECT bucket,doc FROM records ORDER BY updated DESC,seq DESC')]);
 const result={rev:versions.results[0]?.rev||0,changes:[],inbox:[],quotes:[],profile:{brand:'Decor Tap',contact:'',address:'',terms:''}};
 for(const row of rows.results){
  const x=JSON.parse(row.doc);
  if(row.bucket==='profile')result.profile=x;
  else result[row.bucket].push(x);
 }
 result.changes.reverse();return result;
}
function validID(bucket,id){
 return idOK(id)&&(bucket==='changes'?(standard.has(id)||/^own-[a-z0-9]+$/.test(id)):bucket==='inbox'?/^EN-[A-Z0-9]{6,32}$/.test(id):bucket==='quotes'?/^Q-[A-Z0-9]{6,32}$/.test(id):bucket==='profile'&&id==='profile');
}
function small(x,limit=3000){return typeof x==='string'&&x.length<=limit}
async function cleanRecord(bucket,id,d,db,ops){
 check(obj(d)&&(bucket==='profile'||d.id===id));
 if(bucket==='changes'){
  check(text(d.name)&&small(d.name,150)&&['setup','chair','piece','set','pair','roll','system','riser','table','day','hour','metre','sq ft'].includes(d.unit)&&small(d.description)&&Number.isInteger(d.kind)&&d.kind>0&&d.kind<=10&&
    Number.isInteger(d.price)&&number(d.price,9999999)&&Array.isArray(d.scope)&&d.scope.length&&d.scope.every(o=>occasions.includes(o))&&Array.isArray(d.colors)&&d.colors.every(c=>small(c,32)));
  const photo=await picture(db,d.photo,'public',ops,true);
  check(standard.has(id)||photo,'Product image required.');
  return {id,name:d.name,description:d.description,unit:d.unit,kind:d.kind,price:d.price,colors:d.colors,scope:d.scope,hidden:!!d.hidden,occasion:text(d.occasion),fn:text(d.fn),photo};
 }
 if(bucket==='profile'){
  check(text(d.brand));return {brand:text(d.brand),address:text(d.address,3000),terms:text(d.terms,3000),contact:text(d.contact)};
 }
 if(bucket==='inbox'){
  ensureTicket(d);
  check(obj(d.client)&&small(d.client.name)&&small(d.internal)&&['New','In discussion','Quoted','Confirmed','Closed'].includes(d.stage));
  check(d.events.every(e=>obj(e)&&small(e.name)&&Array.isArray(e.details)));
  for(const row of d.items){
   check(obj(row)&&small(row.name)&&idOK(row.product)&&Number.isInteger(row.qty)&&row.qty>=1&&row.qty<=10000&&(row.rate===null||number(row.rate,9999999)));
   row.photo=await picture(db,row.photo,'private',ops,true,id);
   row.productPhoto=await picture(db,row.productPhoto,'private',ops,true);
  }
 }else{
  check(small(d.client)&&small(d.number,80)&&small(d.title)&&small(d.terms)&&obj(d.company)&&Array.isArray(d.lines)&&d.lines.length>0&&d.lines.length<=300);
  check(['Draft','Ready','Sent','Accepted','Declined'].includes(d.stage)&&['%','₹'].includes(d.discountType)&&(!d.source||validID('inbox',d.source)));
  for(const value of [d.discount,d.delivery,d.deposit,d.tax])check(number(value));
  check(+d.tax<=100&&(d.discountType!=='%'||+d.discount<=100));
  for(const row of d.lines){
   check(obj(row)&&small(row.name)&&small(row.fn)&&small(row.unit,40)&&number(row.qty,10000)&&Number.isInteger(+row.qty)&&+row.qty>=1&&number(row.rate,9999999)&&(!row.product||idOK(row.product)));
   row.productPhoto=await picture(db,row.productPhoto,'private',ops,true);
  }
 }
 return d;
}
async function updateWorkspace(req,db){
 const data=await readBody(req,6000000);
 check(Number.isInteger(data.rev)&&Array.isArray(data.ops)&&data.ops.length>0&&data.ops.length<=8);
 const ops=[sql(db,'INSERT OR IGNORE INTO revisions(id,rev) VALUES(1,0)'),
  sql(db,'UPDATE revisions SET rev=CASE WHEN rev=? THEN rev+1 ELSE NULL END WHERE id=1',data.rev)];
 const saved=[];
 for(const op of data.ops){
  check(obj(op)&&validID(op.bucket,op.id));
  const {id,bucket}=op;
  if(op.remove===true){
   check(['inbox','quotes'].includes(bucket));
   ops.push(sql(db,'DELETE FROM records WHERE bucket=? AND id=?',bucket,id));
   if(bucket==='inbox')ops.push(sql(db,'DELETE FROM customer_submissions WHERE ticket=?',id),sql(db,'DELETE FROM pictures WHERE owner=?',id),sql(db,'DELETE FROM alerts WHERE ticket=?',id),sql(db,'DELETE FROM admin_outbox WHERE ticket=?',id));
   continue;
  }
  const clean=await cleanRecord(bucket,id,op.doc,db,ops);
  const raw=JSON.stringify(clean);check(utf.encode(raw).length<1500000,'Record too large.');
  const statement='INSERT INTO records(bucket,id,doc,updated) VALUES(?,?,?,?)'+(op.create?'':' ON CONFLICT(bucket,id) DO UPDATE SET doc=excluded.doc,updated=excluded.updated');
  ops.push(sql(db,statement,bucket,id,raw,clock()));saved.push({bucket,id,doc:clean});
 }
 try{await db.batch(ops)}catch(err){
  if(/revisions\.rev|UNIQUE constraint/i.test(err.message))fail(409,'Records changed in another window. Refresh before saving.');
  throw err;
 }
 return reply({rev:data.rev+1,saved});
}


async function processRequest(req,env,ctx){
 const {origin,pathname:path}=new URL(req.url),method=req.method,db=env.DB;
 
 if(!env.APP_ORIGIN||origin!==env.APP_ORIGIN)fail(403,'Invalid site origin.');
 if(req.headers.get('Sec-Fetch-Site')==='cross-site')fail(403,'Same-origin requests only.');
 if(method!=='GET'&&(method!=='POST'||req.headers.get('Origin')!==origin||req.headers.get('X-Decor-Tap')!=='1'))fail(403,'Invalid request origin.');
 if(method==='GET'&&path==='/api/ready'){
  if(!env.AUTH_PEPPER||env.AUTH_PEPPER.length<40)fail(503,'Registration is unavailable.');
  // A new deployment must be ready before the first account is registered.
  await sql(db,'SELECT a.id,c.email,r.role FROM customer_accounts a JOIN customer_contacts c ON c.account_id=a.id JOIN account_roles r ON r.account_id=a.id LIMIT 0').all();
  return reply({service:'decor-tap',registration:true,release:env.RELEASE_ID||'local'});
 }
 const match=path.match(/^\/api\/(salt|register|signin|planner-signin|recover)$/);
 if(method==='POST'&&match)return passwordAuth(req,env,req.headers.get('CF-Connecting-IP')||'loopback',match[1]);
 const edit=path.match(/^\/api\/(change-phone|change-password|complete-profile)$/);
 if(method==='POST'&&edit)return changeAccount(req,env,edit[1]);
 if(method==='POST'&&path==='/api/login')return login(req,env,req.headers.get('CF-Connecting-IP')||'loopback');
 if(method==='POST'&&path==='/api/logout'){
  const current=await session(req,env,false);
  const body=await readBody(req,6000);
  if(current){
   const ops=[sql(db,'DELETE FROM customer_sessions WHERE digest=?',current.hash)];
   if(current.planner&&body.endpoint)ops.push(sql(db,'DELETE FROM admin_devices WHERE account_id=? AND id=?',current.identity,await digest(String(body.endpoint))));
   await db.batch(ops);
  }
  return reply({ok:true},200,cookie(env,'',0));
 }
 if(method==='GET'&&path==='/api/catalogue')return reply({changes:publicCatalog(await allProducts(db)),viewer:await visitor(req,env,false)});
 if(method==='GET'&&(path==='/api/submissions'||path.startsWith('/api/submissions/'))){
  const buyer=await visitor(req,env);
  return reply(await readSubmissions(db,buyer.key,path,new URL(req.url).searchParams));
 }
 if(method==='GET'&&urlPhoto(path)){
  const img=await sql(db,'SELECT visibility,jpg,owner FROM pictures WHERE id=?',path.slice(11)).first();
  if(!img)fail(404,'Photo unavailable.');
  if(img.visibility==='private'){
   const buyer=await visitor(req,env);
   const own=await sql(db,'SELECT 1 AS ok FROM customer_submissions WHERE ticket=? AND customer=?',img.owner,buyer.key).first();
   if(!own)await authenticate(req,env);
  }
  return new Response(Buffer.from(img.jpg,'base64'),{headers:{...sameHeaders,'Content-Type':'image/jpeg','Cache-Control':img.visibility==='private'?'private, no-store':'public, max-age=86400, immutable'}});
 }

 if(method==='POST'&&path==='/api/enquiries')return customerRequest(req,env,ctx);
 const user=await authenticate(req,env);
 if(method==='POST'&&path==='/api/customers')return manageCustomer(req,db);
 if(method==='GET'&&path==='/api/studio')return reply({email:user.contact_email||user.email,expires:user.expires,studio:await workspaceData(db)});
 if(method==='POST'&&path==='/api/commit')return updateWorkspace(req,db);
 if(method==='GET'&&path==='/api/alerts'){
  const [data,rev]=await db.batch([sql(db,'SELECT seq,ticket,created FROM alerts WHERE seq>? ORDER BY seq DESC LIMIT 30',user.seen),sql(db,'SELECT rev FROM revisions WHERE id=1')]);
  return reply({unread:data.results,rev:rev.results[0]?.rev||0});
 }
 if(method==='POST'&&path==='/api/read'){
  const {through}=await readBody(req,200);
  check(Number.isSafeInteger(through)&&through>=0);
  await sql(db,'UPDATE account_roles SET seen=max(seen,min(?,coalesce((SELECT max(seq) FROM alerts),0))) WHERE account_id=?',through,user.identity).run();
  return reply({ok:true});
 }
 if(method==='GET'&&path==='/api/push-key')return reply({key:(await vapid(db)).pub});
 if(method==='POST'&&path==='/api/subscription'){
  const body=await readBody(req,5000),ep=body.endpoint;
  check(allowedEndpoint(ep),'This notification provider is unsupported. In-app alerts remain on.');
  const id=await digest(ep);
  if(body.remove)await sql(db,'DELETE FROM admin_devices WHERE account_id=? AND id=?',user.identity,id).run();
  else{
   const count=await sql(db,'SELECT count(*) AS n FROM admin_devices WHERE account_id=? AND id<>?',user.identity,id).first();
   check(count.n<6,'Please remove a device first.');
   await sql(db,`INSERT INTO admin_devices(id,account_id,endpoint,active_until,origin)
    SELECT ?,account_id,?,?,? FROM account_roles WHERE account_id=? AND role='admin'
    ON CONFLICT(id) DO UPDATE SET account_id=excluded.account_id,active_until=excluded.active_until,origin=excluded.origin`,id,ep,clock()+30*86400000,env.APP_ORIGIN,user.identity).run();
  }
  return reply({ok:true});
 }
 fail(404,'Unknown request.');
}
export async function route(req,env,ctx){
 try{return await processRequest(req,env,ctx)}catch(err){
  if(err.status)return reply({error:err.message},err.status);
  return reply({error:'Unable to complete this request. Retry shortly.'},503);
 }
}
export default {
 fetch(req,env,ctx){
  const url=new URL(req.url);
  const expected=env.SITE_WORKER;
  const valid=url.protocol==='https:'&&!url.port&&expected&&url.hostname.split('.').length===4&&url.hostname.startsWith(expected+'.')&&url.hostname.endsWith('.workers.dev');
  if(!env.APP_ORIGIN&&!valid)return reply({error:'Unknown host.'},403);
  return route(req,{DB:env.DB,AUTH_PEPPER:env.AUTH_PEPPER,RELEASE_ID:env.RELEASE_ID,APP_ORIGIN:env.APP_ORIGIN||url.origin},ctx);
 },
 scheduled(_event,env,ctx){ctx.waitUntil(maintain(env))}
};

