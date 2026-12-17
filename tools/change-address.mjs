// Migration is separate from ordinary publishing. Never deploy by target name
// until the original immutable Worker ID is already serving that address.
import {originalName,previousName,previousURL,targetName,targetURL,isSourceSite} from '../server/site-address.mjs';
import {siteState,verify,workerID} from './release.mjs';
import {listSites,matchSite,inspectSite,workerToken} from './existing-site.mjs';

export const canMove=s=>isSourceSite(s)&&!!s.db&&!s.setup;
const stopped=msg=>{throw Error(msg)};
const destination=s=>siteState({...s,worker:targetName,url:targetURL,databaseName:originalName});

async function current(saved,run){
 if(!canMove(saved))stopped('Address change requires the original Decor Tap website.');
 const sites=await listSites(saved.account,run);
 let source=sites.find(s=>s.worker===saved.worker);
 // A v9 rename might have finished on Cloudflare before the local URL was
 // saved. Require its pinned Worker ID before accepting the singular route.
 if(!source&&saved.worker===originalName&&workerID(saved.workerId))
  source=sites.find(s=>s.worker===previousName&&s.workerId===saved.workerId);
 const target=sites.find(s=>s.worker===targetName);
 if(source&&target)stopped('The name weddings is already in use in this account. The publisher will not overwrite it.');
 if(!source&&!(target&&workerID(saved.workerId)&&target.workerId===saved.workerId))
  stopped('Cannot confirm the original Worker ID. Check Workers & Pages. Do not create a new site.');
 const expected=!source?destination(saved):source.worker===saved.worker?saved:
  siteState({...saved,worker:previousName,url:previousURL,databaseName:originalName});
 const checked=await inspectSite(matchSite(sites,expected),run);
 if(checked.state.db!==saved.db)stopped('The original D1 ID has changed. Publishing stopped.');
 return checked;
}

// Cloudflare's Edit Worker schema lists several required properties even
// for PATCH. Copy current writable values, excluding read-only IDs, URLs,
// references and timestamps. Never send defaults for missing live settings.
async function renameBody(url,token,state){
 let data;
 try{
  const r=await fetch(url,{method:'GET',headers:{Authorization:'Bearer '+token},
   redirect:'error',cache:'no-store',signal:AbortSignal.timeout(20000)});
  if(r.ok)data=await r.json();
 }catch{}
 const w=data?.result;
 if(!data?.success||w?.id!==state.workerId||w.name!==state.worker||w.subdomain?.enabled!==true||
    (w.subdomain.url&&![state.url,state.url+'/'].includes(w.subdomain.url)))
  stopped('Could not reconfirm the original Worker by its ID. No rename requested. Check Cloudflare and retry option 4.');
 const {logpush,observability,tags,tail_consumers}=w;
 if(typeof logpush!=='boolean'||!observability||typeof observability!=='object'||Array.isArray(observability)||
    !Array.isArray(tags)||!tags.every(t=>typeof t==='string')||!Array.isArray(tail_consumers)||
    !tail_consumers.every(t=>typeof t?.name==='string')||
    (w.subdomain.previews_enabled!==undefined&&typeof w.subdomain.previews_enabled!=='boolean'))
  stopped('Cannot safely preserve the current Worker settings. No rename requested. Check Workers & Pages.');
 return {name:targetName,logpush,observability,tags,tail_consumers:tail_consumers.map(t=>({name:t.name})),
  subdomain:{enabled:true,previews_enabled:w.subdomain.previews_enabled}};
}

async function rename(state,run){
 // PATCH the verified resource by immutable ID. No writes to D1, secrets,
 // account subdomain, DNS, other Workers or their routes.
 if(!canMove(state)||!workerID(state.workerId))stopped('Invalid original Worker.');
 const token=workerToken(state.account,run);
 const url='https://api.cloudflare.com/client/v4/accounts/'+state.account+'/workers/workers/'+state.workerId;
 const body=await renameBody(url,token,state);
 let response;
 try{
  response=await fetch(url,{
   method:'PATCH',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},
   body:JSON.stringify(body),redirect:'error',cache:'no-store',signal:AbortSignal.timeout(30000)
  });
 }catch{
  console.log('Cloudflare did not return a reply. Checking the address without repeating the rename.');
  return;
 }
 const data=await response.json().catch(()=>null);
 if(!response.ok||data?.success!==true){
  const code=data?.errors?.[0]?.code;
  const detail=Number.isSafeInteger(code)?', code '+code:'';
  stopped('Cloudflare did not confirm the rename (HTTP '+response.status+detail+'). Check Worker edit access and the name weddings. Keep your settings. Retry option 4.');
 }
 if(data.result?.id!==state.workerId||data.result?.name!==targetName)
  stopped('Unexpected rename response. Check the Worker in Cloudflare. Keep your settings and retry option 4.');
}

async function waitForSite(state,run,moved,release){
 let reason='';
 for(let n=0;n<6;n++){
  if(n)await new Promise(resolve=>setTimeout(resolve,Math.min(8000,1200*2**(n-1))));
  try{
   const live=await current(state,run);
   if(live.state.url!==(moved?targetURL:state.url))throw Error('Waiting for the Worker address.');
   if(live.release!==release||live.moveTo!==targetURL)throw Error('Waiting for the verified release.');
   if(!await verify(live.state.url,release))throw Error('Waiting for the sign-in and registration pages.');
   return live;
  }catch(e){reason=e.message}
 }
 stopped('Could not verify the '+(moved?'new':'original')+' address. '+reason+' Keep your settings and retry option 4 after checking Cloudflare.');
}

export async function changeAddress({saved,run,prompt,stage,save,checkLocal}){
 const first=await current(saved,run);
 const moved=first.state.url===targetURL;
 const pinned=siteState({...saved,workerId:first.state.workerId,
  ...(!moved&&first.state.worker!==saved.worker?{worker:previousName,url:previousURL,databaseName:originalName}:{})});
 console.log('\n'+(moved?'The same Worker already has its new name. Reconnecting this PC.':'One-time address change'));
 console.log('From    '+pinned.url+'\nTo      '+targetURL);
 console.log('Same D1 database   '+originalName+' (ID ending '+saved.db.slice(-8)+')');
 console.log('The old link will stop working. Submit browser-only drafts first. Users will need to sign in again.');
 if((await prompt('Type MOVE to continue or press Enter to cancel.'))!=='MOVE')stopped('Cancelled. No changes made.');
 checkLocal();
 const checked=await current(pinned,run);
 if(first.version!==checked.version||first.release!==checked.release||first.state.url!==checked.state.url)
  stopped('The active website changed during confirmation. Restart the publisher.');
 if(!moved){
  let release=checked.release;
  if(checked.moveTo!==targetURL){
   console.log('1 / 3   Preparing the existing Worker to recognise the new address...');
   release=stage(pinned);
  }else console.log('1 / 3   The existing Worker is ready for the address change.');
  await waitForSite(pinned,run,false,release);
  // Persist the ID before the single PATCH. A lost reply, power failure or
  // interrupted verification can be resumed without guessing the new identity.
  if(!saved.workerId||saved.url!==pinned.url)save(pinned);
  checkLocal();
  console.log('2 / 3   Renaming the verified Worker to weddings...');
  await rename(pinned,run);
  console.log('3 / 3   Confirming the new address, Worker ID and original D1 binding...');
  await waitForSite(pinned,run,true,release);
 }else if(!await verify(targetURL,checked.release)){
  stopped('The new site is still activating. Keep your settings and retry option 4.');
 }
 const result=destination(pinned);
 save(result);
 return result;
}
