import {randomBytes} from 'node:crypto';
import {readFileSync,readdirSync} from 'node:fs';
import {join} from 'node:path';
// Only site identifiers and a random service secret persist between deployments.
export function newRelease(account){
 return {account,worker:'decor-tap-'+randomBytes(5).toString('hex'),pepper:randomBytes(32).toString('base64url')};
}
export function siteState({account,worker,pepper,db,url}){
 if(!/^[0-9a-f]{32}$/i.test(account)||!/^decor-tap-[0-9a-f]{10}$/.test(worker)||!/^[A-Za-z0-9_-]{43}$/.test(pepper))throw Error('Invalid deployment configuration. Restore your original site settings.');
 if(url&&getURL(url,worker)!==url)throw Error('Invalid saved site URL.');
 return {account,worker,pepper,db,url};
}
export function settings(state,id){
 return {
  name:state.worker,main:'server/api.mjs',compatibility_date:'2026-04-01',
  compatibility_flags:['nodejs_compat'],workers_dev:true,preview_urls:false,
  account_id:state.account,
  assets:{directory:'./dist',run_worker_first:['/api/*'],not_found_handling:'single-page-application'},
  vars:{SITE_WORKER:state.worker,RELEASE_ID:id},
  d1_databases:[{binding:'DB',database_name:state.worker,database_id:state.db,migrations_dir:'drizzle'}],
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
export function databaseID(raw,worker){
 const data=parseJSON(raw);
 const row=(Array.isArray(data)?data:data.result||[]).find(d=>d.name===worker);
 const id=row?.uuid||row?.id;
 if(id&&!/^[\da-f-]{36}$/i.test(id))throw Error('Unexpected database ID.');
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
