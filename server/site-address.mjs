// The database keeps its original name through either change of address.
export const originalName='decor-tap-b4eee47759';
export const previousName='wedding';
export const targetName='weddings';
const address=name=>'https://'+name+'.decortap.workers.dev';
export const originalURL=address(originalName);
export const previousURL=address(previousName);
export const targetURL=address(targetName);
export const isRenamed=name=>name===previousName||name===targetName;
export const matchesAddress=site=>!isRenamed(site.worker)||site.url===address(site.worker);
export const isSource=name=>name===originalName||name===previousName;
export const isSourceSite=site=>isSource(site?.worker)&&site.url===address(site.worker);

// A previous release can still have MOVE_TO set to the singular address.
// Only the exact two endpoints of the active move are valid during rollout.
export function acceptsMove(name,to,origin){
 const known=name===originalName&&to===previousURL||isSource(name)&&to===targetURL;
 return known&&(origin===address(name)||origin===to);
}
export function allowedWorkerURL(url,env){
 const name=env.SITE_WORKER;
 if(env.MOVE_TO!==undefined)return acceptsMove(name,env.MOVE_TO,url.origin);
 if(isRenamed(name))return url.origin===address(name);
 return url.protocol==='https:'&&!url.port&&!!name&&url.hostname.split('.').length===4&&
  url.hostname.startsWith(name+'.')&&url.hostname.endsWith('.workers.dev');
}
