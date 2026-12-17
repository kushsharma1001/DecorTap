// Standard, payload-free Web Push. No contact data or planner credentials leave the app.
const enc=new TextEncoder();
export const b64=arr=>btoa(String.fromCharCode(...new Uint8Array(arr))).replaceAll('+','-').replaceAll('/','_').replace(/=+$/,'');
export const random=()=>b64(crypto.getRandomValues(new Uint8Array(32)));
export const digest=async text=>b64(await crypto.subtle.digest('SHA-256',enc.encode(text)));
const part=obj=>b64(enc.encode(JSON.stringify(obj)));
export const sql=(db,q,...params)=>params.length?db.prepare(q).bind(...params):db.prepare(q);
export async function vapid(db){
 let pair=await sql(db,'SELECT * FROM push_keys WHERE id=1').first();
 if(!pair){
  const key=await crypto.subtle.generateKey({name:'ECDSA',namedCurve:'P-256'},true,['sign','verify']);
  const publicBytes=await crypto.subtle.exportKey('raw',key.publicKey);
  const privateJwk=await crypto.subtle.exportKey('jwk',key.privateKey);
  await sql(db,'INSERT OR IGNORE INTO push_keys(id,pub,priv) VALUES (1,?,?)',b64(publicBytes),JSON.stringify(privateJwk)).run();
  pair=await sql(db,'SELECT * FROM push_keys WHERE id=1').first();
 }
 return pair;
}
export function allowedEndpoint(endpoint){
 try{
  if(typeof endpoint!=='string'||endpoint.length>3072)return false;
  const u=new URL(endpoint);
  return u.protocol==='https:'&&!u.username&&!u.password&&!u.port&&!u.hash&&u.pathname.length>5&&
   ['fcm.googleapis.com','updates.push.services.mozilla.com','web.push.apple.com','push.services.mozilla.com'].includes(u.hostname);
 }catch{return false}
}
export async function sendPush(endpoint,pair,subject,send=fetch){
 if(!allowedEndpoint(endpoint))return 410;
 const audience=new URL(endpoint).origin;
 const header=part({typ:'JWT',alg:'ES256'}),payload=part({aud:audience,exp:Math.floor(Date.now()/1000)+3600,sub:subject});
 const key=await crypto.subtle.importKey('jwk',JSON.parse(pair.priv),{name:'ECDSA',namedCurve:'P-256'},false,['sign']);
 const sig=await crypto.subtle.sign({name:'ECDSA',hash:'SHA-256'},key,enc.encode(header+'.'+payload));
 const jwt=header+'.'+payload+'.'+b64(sig);
 const response=await send(endpoint,{method:'POST',redirect:'error',signal:AbortSignal.timeout(6000),
  headers:{TTL:'3600',Urgency:'normal',Authorization:'vapid t='+jwt+', k='+pair.pub},body:new Uint8Array(0)});
 return response.status;
}
export async function flushNotifications(env,send=fetch){
 const db=env.DB,time=Date.now();
 const jobs=(await sql(db,`SELECT o.*,s.endpoint,s.origin FROM admin_outbox o JOIN admin_devices s ON s.id=o.recipient JOIN account_roles r ON r.account_id=s.account_id WHERE r.role='admin' AND next_try<=? AND active_until>? ORDER BY next_try LIMIT 8`,time,time).all()).results;
 if(!jobs.length)return;
 const pair=await vapid(db);
 await Promise.all(jobs.map(async j=>{
  const lock=await sql(db,'UPDATE admin_outbox SET next_try=?,tries=tries+1 WHERE ticket=? AND recipient=? AND next_try<=?',time+60000*Math.min(30,2**j.tries),j.ticket,j.recipient,time).run();
  if(!lock.meta.changes)return;
  let status;
  try{status=await sendPush(j.endpoint,pair,j.origin,send)}catch{status=0}
  if([404,410].includes(status))await sql(db,'DELETE FROM admin_devices WHERE id=?',j.recipient).run();
  if((status>=200&&status<300)||j.tries>=5)await sql(db,'DELETE FROM admin_outbox WHERE ticket=? AND recipient=?',j.ticket,j.recipient).run();
 }));
}
export async function maintain(env){
 const now=Date.now(),db=env.DB;
 await db.batch(['DELETE FROM limits WHERE until_time<=?','DELETE FROM customer_sessions WHERE expires<=?','DELETE FROM admin_devices WHERE active_until<=?'].map(q=>sql(db,q,now)));
 await flushNotifications(env);
}
