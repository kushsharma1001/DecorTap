// Cloudflare discovery and identity checks. This module has no create, deploy,
// SQL or filesystem operations. All calls to the account API are GET requests.
import {parseJSON,databaseID,d1Name,workerID,workerName,validID,siteState} from './release.mjs';
import {acceptsMove,generatedName,accountSite,validLabel} from '../server/site-address.mjs';

const ensure=(v,msg)=>{if(!v)throw Error(msg)};
function one(rows,test,label){
 const matches=Array.isArray(rows)?rows.filter(test):[];
 ensure(matches.length===1,'Cannot uniquely identify '+label+'. Check the original site in Cloudflare.');
 return matches[0];
}
function metadata(run,args){
 const res=run(args,{quiet:true,allowFailure:true});
 ensure(res.ok,'Unable to read '+args.slice(0,2).join(' ')+'. Check your Cloudflare access and Wrangler 4 installation.');
 return parseJSON(res.raw);
}

// Use Wrangler's existing browser login. Never prompt for, print, persist or
// forward Cloudflare credentials to any Worker (including the chosen site).
export function workerToken(account,run){
 ensure(typeof account==='string'&&/^[a-f0-9]{32}$/i.test(account),'Invalid Cloudflare account.');
 const auth=metadata(run,['auth','token','--json']);
 ensure(['oauth','api_token'].includes(auth?.type)&&typeof auth.token==='string'&&auth.token.length>0,
  'Use Wrangler browser sign-in for this Cloudflare account.');
 return auth.token;
}
export async function listSites(account,run,send=fetch){
 const token=workerToken(account,run);
 const api=async path=>{
  let r;
  try{
   r=await send('https://api.cloudflare.com/client/v4/accounts/'+account+'/workers/'+path,{
    method:'GET',headers:{Authorization:'Bearer '+token},redirect:'error',cache:'no-store',signal:AbortSignal.timeout(20000)});
  }catch{throw Error('Could not contact Cloudflare to inspect Workers. Check your connection and retry.')}
  ensure(r.ok,'Cloudflare could not list Workers (HTTP '+r.status+'). Check the account and its Workers read access.');
  const data=await r.json().catch(()=>null);
  ensure(data?.success===true,'Cloudflare returned an incomplete response. Please retry.');
  return data;
 };
 const ids=new Set(),names=new Set(),sites=[];
 let total,domain;
 for(let page=1;page<=500;page++){
  const {result:rows,result_info:info}=await api('workers?per_page=50&page='+page);
  ensure(Array.isArray(rows),'Missing Worker list.');
  if(info?.page!=null)ensure(info.page===page,'Unexpected Worker page. Please retry.');
  if(info?.total_count!=null){
   ensure(Number.isSafeInteger(info.total_count)&&info.total_count>=0&&(total===undefined||total===info.total_count),'Worker list changed. Please retry.');
   total=info.total_count;
  }
  for(const row of rows){
   ensure(workerID(row?.id)&&typeof row.name==='string'&&!ids.has(row.id)&&!names.has(row.name),'Duplicate or invalid Worker details. Please retry.');
   ids.add(row.id);names.add(row.name);
   // Include all valid labels, even disabled routes, when checking availability.
   if(!workerName(row.name)){
    if(validLabel(row.name.toLowerCase()))sites.push({account,worker:row.name.toLowerCase(),workerId:row.id,url:''});
    continue;
   }
   let url='';
   if(row.subdomain?.enabled===true){
    let address=row.subdomain.url;
    if(!address){
     domain??=(await api('subdomain')).result?.subdomain;
     ensure(typeof domain==='string'&&/^[a-z0-9-]{1,63}$/.test(domain),'Unable to verify the workers.dev address.');
     address='https://'+row.name+'.'+domain+'.workers.dev';
    }
    ensure(typeof address==='string'&&/^https:\/\/[a-z0-9-]{1,63}\.[a-z0-9-]{1,63}\.workers\.dev\/?$/.test(address)
     &&address.startsWith('https://'+row.name+'.'),'Unexpected Worker address. Publishing stopped.');
    url=new URL(address).origin;
   }
   sites.push({account,worker:row.name,workerId:row.id,url});
  }
  const done=info?.total_pages!=null?page>=info.total_pages:total!==undefined?ids.size>=total:rows.length<50;
  if(done){
   ensure(total===undefined||total===ids.size,'Incomplete Worker list. Please retry.');
   return sites;
  }
  ensure(rows.length>0,'Missing Worker page. Please retry.');
 }
 throw Error('Could not verify the complete Worker list.');
}

export function matchSite(sites,saved){
 const site=one(sites,s=>s.account===saved.account&&s.worker===saved.worker,'the saved Worker');
 ensure(site.url&&site.url===saved.url,'The original website address is missing, disabled or changed. Publishing stopped.');
 ensure(!saved.workerId||saved.workerId===site.workerId,'The Worker ID has changed. Publishing stopped.');
 return site;
}

// Require the active version to be the latest unambiguous version. A staged
// version or split deployment requires review before inheriting credentials.
export async function inspectSite(site,run,send=fetch){
 const {worker,account,workerId,url}=site;
 ensure(workerName(worker)&&workerID(workerId)&&url,'Choose an enabled Decor Tap website.');
 const read=args=>metadata(run,[...args,'--name',worker,'--json']);
 const current=read(['deployments','status']);
 const active=current?.versions;
 ensure(Array.isArray(active)&&active.length===1&&active[0]?.percentage===100&&validID(active[0]?.version_id),
  'The Worker needs a single active version serving all traffic. Check Deployments in Cloudflare.');
 const id=active[0].version_id;
 const versions=read(['versions','list']);
 const detail=read(['versions','view',id]);
 ensure(detail?.id===id&&Number.isSafeInteger(detail.number)&&Array.isArray(versions)&&versions.length>0&&
  versions.some(v=>v?.id===id&&v.number===detail.number)&&
  versions.every(v=>Number.isSafeInteger(v?.number)&&(v.id===id||v.number<detail.number)),
  'There is a newer draft or an unmatched Worker version. Check Deployments in Cloudflare before continuing.');
 const binding=(name,type)=>{
  const b=one(detail.resources?.bindings,x=>x?.name===name,'the '+name+' binding');
  ensure(b.type===type,'Unexpected '+name+' binding type. Publishing stopped.');
  return b;
 };
 const marker=binding('SITE_WORKER','plain_text').text;
 const moving=detail.resources.bindings.some(x=>x?.name==='MOVE_TO');
 const moveTo=moving?binding('MOVE_TO','plain_text').text:undefined;
 if(moving){
  ensure(acceptsMove(marker,moveTo,url)&&new URL(url).hostname.split('.')[0]===worker,
   'Unrecognised address change. Publishing stopped.');
 }else ensure(marker===worker,'The Worker identity does not match Decor Tap.');
 // Old fixed-address releases did not store a separate database marker.
 const legacy=worker==='wedding'||worker==='weddings';
 const marked=detail.resources.bindings.some(x=>x?.name==='SITE_DATABASE');
 const database=marked?binding('SITE_DATABASE','plain_text').text:legacy?'decor-tap-b4eee47759':worker;
 ensure(generatedName(database)&&(!marked&&database===worker||accountSite(site)),
  'The Worker has no recognised Decor Tap database identity.');
 const release=binding('RELEASE_ID','plain_text').text;
 ensure(typeof release==='string'&&/^[a-f0-9]{24}$/.test(release),'Unknown Decor Tap release.');
 binding('AUTH_PEPPER','secret_text');
 const db=binding('DB','d1').id;
 ensure(validID(db),'Invalid Worker database binding.');
 const listed=metadata(run,['d1','list','--json']);
 ensure(databaseID(JSON.stringify(listed),database)===db,'The Worker binding and D1 database ID do not match. Publishing stopped.');
 const state=siteState({account,worker,db,url,mode:'existing-only',workerId,
  databaseName:worker!==database?database:undefined});
 let health;
 try{
  const r=await send(url+'/api/ready',{method:'GET',redirect:'error',cache:'no-store',signal:AbortSignal.timeout(15000)});
  if(r.ok)health=await r.json();
 }catch{}
 ensure(health?.service==='decor-tap'&&health.registration===true&&health.release===release,
  'The live Decor Tap site did not pass its health and release checks. Verify the address and try again.');
 return {state,version:id,release,moveTo,marker};
}

export async function verifyExisting(saved,run,send=fetch){
 const site=matchSite(await listSites(saved.account,run,send),saved);
 const checked=await inspectSite(site,run,send);
 ensure(checked.state.db===saved.db&&d1Name(checked.state)===d1Name(saved),'The original D1 database ID has changed. Publishing stopped.');
 return checked;
}
