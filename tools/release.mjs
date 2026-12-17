import {randomBytes} from 'node:crypto';
import {readFileSync,readdirSync} from 'node:fs';
import {join} from 'node:path';
import {originalName,isRenamed,matchesAddress} from '../server/site-address.mjs';
// A new installation needs a fresh secret. A recovered one only stores identifiers.
export function newRelease(account){
 return {account,worker:'decor-tap-'+randomBytes(5).toString('hex'),pepper:randomBytes(32).toString('base64url')};
}
export const validID=value=>typeof value==='string'&&/^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i.test(value);
export const workerName=name=>isRenamed(name)||typeof name==='string'&&/^decor-tap-[a-f0-9]{10}$/.test(name);
export const d1Name=state=>isRenamed(state.worker)?originalName:state.worker;
export const workerID=id=>typeof id==='string'&&(/^[a-f0-9]{32}$/i.test(id)||validID(id));
export function siteState({account,worker,pepper,db,url,setup,mode,workerId,databaseName}){
 if(typeof account!=='string'||!/^[0-9a-f]{32}$/i.test(account)||!workerName(worker))throw Error('Invalid deployment configuration.');
 if(db!==undefined&&!validID(db))throw Error('Invalid saved D1 ID. Restore your original deployment.json.');
 if(url!==undefined&&(typeof url!=='string'||!url||getURL(url,worker)!==url))throw Error('Invalid saved site URL.');
 const moved=isRenamed(worker);
 if(moved&&(!workerID(workerId)||!db||!matchesAddress({worker,url})||databaseName!==originalName||setup!==undefined))
  throw Error('Invalid settings for the saved website address.');
 if(!moved&&databaseName!==undefined)throw Error('Unexpected saved D1 name.');
 const identity=moved?{databaseName}:{};
 // The recovered format can only ever be used for updates. It is never
 // accepted by the first-publication path and contains no private key.
 if(mode!==undefined){
  if(mode!=='existing-only'||!workerID(workerId)||!db||!url||setup!==undefined||pepper!==undefined)
   throw Error('Invalid recovered configuration.');
  return {account,worker,db,url,mode,workerId,...identity};
 }
 if((workerId!==undefined&&(!workerID(workerId)||!db||!url||setup!==undefined))||typeof pepper!=='string'||!/^[A-Za-z0-9_-]{43}$/.test(pepper))
  throw Error('Invalid deployment configuration.');
 const state={account,worker,pepper,db,url,...identity};
 if(workerId!==undefined)state.workerId=workerId;
 // Only this publisher can mark a brand new installation as unfinished.
 // A legacy file without an identifier is never treated as a new installation.
 if(setup!==undefined){
  if(url!==undefined||!['creating','initializing','deploying'].includes(setup)||
     (setup==='creating')!==(db===undefined))throw Error('Inconsistent first-publish settings. Restore the original deployment.json.');
  state.setup=setup;
 }
 return state;
}
export function settings(state,id){
 if(!validID(state.db))throw Error('A verified D1 database ID is required.');
 return {
  name:state.worker,main:'server/api.mjs',compatibility_date:'2026-04-01',
  compatibility_flags:['nodejs_compat'],workers_dev:true,preview_urls:false,
  account_id:state.account,
  assets:{directory:'./dist',run_worker_first:['/api/*'],not_found_handling:'single-page-application'},
  vars:{SITE_WORKER:state.worker,RELEASE_ID:id},
  secrets:{required:['AUTH_PEPPER']},
  d1_databases:[{binding:'DB',database_name:d1Name(state),database_id:state.db}],
  triggers:{crons:['*/5 * * * *']}
 };
}
export function schema(root){
 return readdirSync(join(root,'drizzle')).filter(f=>f.endsWith('.sql')).sort()
  .map(f=>readFileSync(join(root,'drizzle',f),'utf8').replaceAll('--> statement-breakpoint','')).join('\n');
}
export function parseJSON(log){
 const clean=strip(log).trim();
 try{return JSON.parse(clean)}catch{}
 for(const match of clean.matchAll(/^[\t ]*[\[{]/gm)){
  const start=match.index,open=match[0].trim();
  const end=clean.lastIndexOf(open==='['?']':'}');
  try{return JSON.parse(clean.slice(start,end+1))}catch{}
 }
 throw Error('Could not read the result from Cloudflare. Check your account and run again.');
}
export const strip=raw=>String(raw).replace(/\x1b\[[\d;?]*[A-Za-z]/g,'');
export function targets(raw){
 const data=parseJSON(raw);
 const rows=data.accounts||data.result?.accounts||data.user?.accounts||[];
 return (Array.isArray(rows)?rows:Object.entries(rows).map(([id,name])=>({id,name}))).map(a=>({id:a.id||a.account_id||a.accountId,name:a.name||a.account_name||a.accountName})).filter(a=>/^[a-f0-9]{32}$/i.test(a.id));
}
export function databaseList(raw){
 const data=parseJSON(raw);
 const rows=Array.isArray(data)?data:data?.result;
 if(!Array.isArray(rows)||rows.some(d=>!d||typeof d.name!=='string'||!d.name))throw Error('Unable to verify the Cloudflare database list.');
 return rows;
}
export function databaseID(raw,worker){
 const rows=databaseList(raw).filter(d=>d.name===worker);
 if(!rows.length)return;
 const id=rows[0].uuid||rows[0].id;
 if(rows.length!==1||!validID(id))throw Error('Unexpected or ambiguous database ID.');
 return id;
}
export function getURL(log,worker){
 for(const s of strip(log).matchAll(/https:\/\/[a-z0-9-]+\.[a-z0-9-]+\.workers\.dev\b/ig)){
  const url=new URL(s[0]);if(url.hostname.split('.')[0]===worker)return url.origin;
 }
 return '';
}
export async function verify(origin,release,send=fetch){
 const get=path=>send(origin+path,{redirect:'error',cache:'no-store',signal:AbortSignal.timeout(10000)});
 const [health,home,inbox,customer,site,registration]=await Promise.all(['/api/ready','/','/api/studio','/api/submissions','/network.js','/register'].map(get));
 if(!health.ok||!home.ok||inbox.status!==401||customer.status!==401||!site.ok||!registration.ok)return false;
 const result=await health.json();
 return result.service==='decor-tap'&&result.registration===true&&result.release===release&&
  (await home.text()).includes('Decor Tap')&&(await site.text()).includes('passwordProof')&&(await registration.text()).includes('network.js');
}
