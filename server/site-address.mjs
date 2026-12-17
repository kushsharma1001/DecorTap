// Public routes only. A Worker rename never changes the account subdomain.
export const accountDomain='decortap.workers.dev';
export const validLabel=name=>typeof name==='string'&&/^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(name);
export const generatedName=name=>typeof name==='string'&&/^decor-tap-[a-f0-9]{10}$/.test(name);
export const address=name=>'https://'+name+'.'+accountDomain;
export const accountSite=site=>validLabel(site?.worker)&&site.url===address(site.worker);
export function acceptsMove(name,to,origin){
 if(!validLabel(name)||typeof to!=='string')return false;
 const next=to.slice(8).split('.')[0];
 return validLabel(next)&&next!==name&&to===address(next)&&(origin===address(name)||origin===to);
}
export function allowedWorkerURL(url,env){
 const name=env.SITE_WORKER;
 if(env.MOVE_TO!==undefined)return acceptsMove(name,env.MOVE_TO,url.origin);
 if(!validLabel(name))return false;
 if(!generatedName(name)||env.SITE_DATABASE!==undefined)return url.origin===address(name);
 // Original installations may use the generated address in another account.
 return url.protocol==='https:'&&!url.port&&url.hostname.split('.').length===4&&
  url.hostname.startsWith(name+'.')&&url.hostname.endsWith('.workers.dev');
}
