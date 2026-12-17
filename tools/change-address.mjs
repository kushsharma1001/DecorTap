// Migration is separate from ordinary publishing. Never deploy by target name
// until the original immutable Worker ID is already serving that address.
import {accountDomain,accountSite,address,validLabel} from '../server/site-address.mjs';
import {d1Name,siteState,verify,workerID} from './release.mjs';
import {listSites,matchSite,inspectSite,workerToken} from './existing-site.mjs';

export const canMove=s=>accountSite(s)&&!!s.db&&!s.setup;
const stopped=msg=>{throw Error(msg)};
function atName(saved,worker,workerId){
 const database=d1Name(saved);
 return siteState({...saved,worker,workerId,url:address(worker),databaseName:worker===database?undefined:database});
}
function locate(sites,saved){
 if(!canMove(saved))stopped('Recover your existing Decor Tap website first.');
 // A completed rename can precede a local save. Resume by the pinned ID,
 // never by adopting an unrelated Worker that happens to own the requested name.
 const source=sites.find(s=>saved.workerId?s.workerId===saved.workerId:s.worker===saved.worker);
 if(!accountSite(source))stopped('Cannot confirm the original Worker ID and address. Check Workers & Pages. Do not create a new site.');
 return matchSite(sites,atName(saved,source.worker,source.workerId));
}
const occupied=(sites,source,name)=>sites.some(s=>s.worker===name&&s.workerId!==source.workerId);
export function prefix(input){
 const value=input.trim();
 if(!/^[a-zA-Z0-9-]+$/.test(value)||!validLabel(value.toLowerCase()))return '';
 return value.toLowerCase();
}
async function chooseName(sites,source,saved,prompt){
 console.log('\nCurrent address   '+source.url);
 const changed=source.worker!==saved.worker;
 if(changed)console.log('The saved address is out of date. Enter '+source.worker+' to reconnect to the verified Worker.');
 console.log('Choose the part before .'+accountDomain+' (for example events or jaipur-2027).');
 console.log('Use 1 to 63 letters, digits or hyphens. A hyphen cannot come first or last.');
 for(;;){
  const input=await prompt('Enter a new prefix or press Enter to cancel.');
  if(!input.trim())stopped('Cancelled. No changes made.');
  const name=prefix(input);
  if(!name){console.log('Enter only the prefix, without a URL, spaces, dots or other symbols. Check the length and hyphens.');continue}
  if(name===source.worker&&!changed){console.log('That is already your address. Choose a different prefix.');continue}
  if(occupied(sites,source,name)){console.log('The name '+name+' is already in use. Try another prefix.');continue}
  return name;
 }
}
async function current(saved,run,targetName,inventory){
 const sites=inventory||await listSites(saved.account,run);
 const source=locate(sites,saved);
 if(occupied(sites,source,targetName))stopped('The name '+targetName+' is now in use. No other Worker will be overwritten.');
 const checked=await inspectSite(source,run);
 if(checked.state.db!==saved.db||d1Name(checked.state)!==d1Name(saved))stopped('The original D1 database has changed. Publishing stopped.');
 return checked;
}

// Cloudflare's Edit Worker schema lists several required properties even
// for PATCH. Copy current writable values, excluding read-only IDs, URLs,
// references and timestamps. Never send defaults for missing live settings.
async function renameBody(url,token,state,targetName){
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

async function rename(state,run,targetName){
 // PATCH the verified resource by immutable ID. No writes to D1, secrets,
 // account subdomain, DNS, other Workers or their routes.
 if(!canMove(state)||!workerID(state.workerId)||!validLabel(targetName)||targetName===state.worker)stopped('Invalid original Worker.');
 const token=workerToken(state.account,run);
 const url='https://api.cloudflare.com/client/v4/accounts/'+state.account+'/workers/workers/'+state.workerId;
 const body=await renameBody(url,token,state,targetName);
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
  stopped('Cloudflare did not confirm the rename (HTTP '+response.status+detail+'). Check Worker edit access and the name '+targetName+'. Keep your settings. Retry option 4.');
 }
 if(data.result?.id!==state.workerId||data.result?.name!==targetName)
  stopped('Unexpected rename response. Check the Worker in Cloudflare. Keep your settings and retry option 4.');
}

async function waitForSite(state,run,moved,release,targetName){
 const targetURL=address(targetName);
 let reason='';
 for(let n=0;n<6;n++){
  if(n)await new Promise(resolve=>setTimeout(resolve,Math.min(8000,1200*2**(n-1))));
  try{
   const live=await current(state,run,targetName);
   if(live.state.url!==(moved?targetURL:state.url))throw Error('Waiting for the Worker address.');
   if(live.release!==release||live.moveTo!==targetURL||live.marker!==state.worker)throw Error('Waiting for the verified release.');
   if(!await verify(live.state.url,release))throw Error('Waiting for the sign-in and registration pages.');
   return live;
  }catch(e){reason=e.message}
 }
 stopped('Could not verify the '+(moved?'new':'original')+' address. '+reason+' Keep your settings and retry option 4 after checking Cloudflare.');
}

export async function changeAddress({saved,run,prompt,stage,save,checkLocal}){
 const sites=await listSites(saved.account,run);
 const source=locate(sites,saved);
 const targetName=await chooseName(sites,source,saved,prompt);
 const targetURL=address(targetName);
 const first=await current(saved,run,targetName,sites);
 const pinned=atName(saved,source.worker,source.workerId);
 const moved=pinned.url===targetURL;
 const result=atName(pinned,targetName,pinned.workerId);
 console.log('\n'+(moved?'The same Worker already has this address. Reconnecting this PC.':'Review the address change'));
 console.log('From    '+(moved?saved.url:pinned.url)+'\nTo      '+targetURL);
 console.log('Same D1 database   '+d1Name(pinned)+' (ID ending '+saved.db.slice(-8)+')');
 if(!moved)console.log('The old link will stop working. Save browser-only drafts first. Users will need to sign in again.');
 if((await prompt('Type MOVE to continue or press Enter to cancel.'))!=='MOVE')stopped('Cancelled. No changes made.');
 checkLocal();
 const checked=await current(pinned,run,targetName);
 if(first.version!==checked.version||first.release!==checked.release||first.state.url!==checked.state.url)
  stopped('The active website changed during confirmation. Restart the publisher.');
 if(!moved){
  let release=checked.release;
  if(checked.moveTo!==targetURL||checked.marker!==pinned.worker){
   console.log('1 / 3   Preparing the existing Worker to recognise the new address...');
   release=stage(pinned,targetURL);
  }else console.log('1 / 3   The existing Worker is ready for the address change.');
  await waitForSite(pinned,run,false,release,targetName);
  // Persist the ID before the single PATCH. A lost reply, power failure or
  // interrupted verification can be resumed without guessing the new identity.
  if(!saved.workerId||saved.url!==pinned.url)save(pinned);
  checkLocal();
  console.log('2 / 3   Renaming the verified Worker to '+targetName+'...');
  await rename(pinned,run,targetName);
  console.log('3 / 3   Confirming the new address, Worker ID and original D1 binding...');
  await waitForSite(pinned,run,true,release,targetName);
 }else if(!await verify(targetURL,checked.release)){
  stopped('The new site is still activating. Keep your settings and retry option 4.');
 }
 save(result);
 return result;
}
