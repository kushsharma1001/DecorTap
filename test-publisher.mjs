// The publisher runs in an isolated temporary home with a simulated Wrangler.
// No subprocess can invoke Cloudflare or use the actual publishing profile.
import assert from 'node:assert/strict';
import {address,allowedWorkerURL} from './server/site-address.mjs';
import {prefix} from './tools/change-address.mjs';
const originalName='decor-tap-b4eee47759',previousName='wedding',targetName='weddings';
const [originalURL,previousURL,targetURL]=[originalName,previousName,targetName].map(address);
import {siteState} from './tools/release.mjs';
import {DatabaseSync} from 'node:sqlite';
import {spawnSync} from 'node:child_process';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import fs,{cpSync,existsSync,mkdirSync,mkdtempSync,readFileSync,rmSync,writeFileSync} from 'node:fs';

async function simulation(){
 const {default:fs}=await import('node:fs'),{default:os}=await import('node:os');
 const {default:cp}=await import('node:child_process'),{default:rl}=await import('node:readline/promises');
 const {syncBuiltinESMExports}=await import('node:module');
 const {DatabaseSync}=await import('node:sqlite'),{default:assert}=await import('node:assert/strict');
 const mode=process.env.TEST_MODE,account='c'.repeat(32);
 os.homedir=()=>process.cwd();
 for(const stream of [process.stdin,process.stdout])Object.defineProperty(stream,'isTTY',{value:true});
 Object.defineProperty(process,'platform',{value:'win32'});
 const choice=process.env.TEST_OPTION;
 const previousName='wedding',targetName=process.env.TEST_TARGET;
 const targetURL='https://'+targetName+'.decortap.workers.dev';
 const answers=JSON.parse(process.env.TEST_ANSWERS);
 const domain=process.env.TEST_ADDRESS==='yes'?'decortap':'test';
 const route=name=>'https://'+name+'.'+domain+'.workers.dev';
 const liveName=()=>fs.existsSync('renamed')?read('renamed'):fs.existsSync('singular')?previousName:read('remote').name;
 if(choice==='4')globalThis.setTimeout=fn=>{queueMicrotask(fn)};

 rl.createInterface=()=>({question:q=>{
  if(q.includes('Choose 1, 2'))return choice;
  if(q.includes('Enter a new prefix'))return answers.shift()??'';
  if(q.includes('Type MOVE'))return mode==='cancel-move'?'':'MOVE';
  if(q.includes('CREATE NEW SITE'))return mode==='cancel'?'':'CREATE NEW SITE';
  if(q.includes('Select the number'))return mode==='cancel-site'?'':mode==='multiple'?'2':'1';
  if(q.includes('SIGNED IN'))return mode==='cancel-signin'?'':'SIGNED IN';
  if(q.includes('account number'))return '1';
  throw Error('Unexpected prompt');
 },close(){}});
 const result=o=>({status:0,stdout:JSON.stringify(o),stderr:''});
 const read=p=>JSON.parse(fs.readFileSync(p,'utf8'));
 const trace=s=>fs.appendFileSync('trace',s+'\n');
 let version=fs.existsSync('version')?read('version'):null;
 const active='66666666-7777-4888-9999-aaaaaaaaaaaa';
 const other='11111111-aaaa-4bbb-9ddd-abcdef123456';
 const testAuth='do-not-log-this-placeholder';
 let inventoryReads=0;
 cp.spawnSync=(_,args)=>{
  const [cli,command,sub]=args;
  assert.ok(cli.endsWith('wrangler.js'));
  const option=k=>args[args.indexOf(k)+1];
  trace(command==='d1'?sub+(sub==='execute'?(args.includes('--file')?'-file':'-read'):''):command);
  if(command==='whoami')return result({accounts:[{id:mode==='wrong-account'?'d'.repeat(32):account}]});
  assert.equal(process.env.CLOUDFLARE_ACCOUNT_ID,account);
  if(command==='auth'){
   assert.deepEqual(args.slice(1),['auth','token','--json']);
   if(mode==='bad-auth')return {status:1,stderr:testAuth};
   return result({type:'oauth',token:testAuth});
  }
  if(command==='versions'||command==='deployments'){
   const row=read('remote');
   assert.equal(option('--name'),liveName());assert.ok(args.includes('--json'));
   if(command==='deployments'){
    assert.equal(sub,'status');
    return result({versions:[{version_id:active,percentage:mode==='split'?50:100}]});
   }
   if(sub==='list')return result([{id:active,number:3},{id:other,number:mode==='draft'?4:2}]);
   assert.equal(sub,'view');assert.equal(args[3],active);
   const bindings=[
    {name:'DB',type:'d1',id:mode==='bad-binding'?other:row.uuid},
    {name:'SITE_WORKER',type:'plain_text',text:version.SITE_WORKER},
    ...(version.SITE_DATABASE?[{name:'SITE_DATABASE',type:'plain_text',text:mode==='changed-d1-name'?'decor-tap-0000000000':version.SITE_DATABASE}]:[]),
    ...(version.MOVE_TO?[{name:'MOVE_TO',type:'plain_text',text:mode==='bad-target'?'https://example.test':version.MOVE_TO}]:[]),
    {name:'RELEASE_ID',type:'plain_text',text:mode==='wrong-release'?'a'.repeat(24):version.RELEASE_ID}
   ];
   if(mode!=='lost-secret')bindings.push({name:'AUTH_PEPPER',type:mode==='bad-secret'?'plain_text':'secret_text'});
   return result({id:active,number:3,resources:{bindings}});
  }
  if(command==='d1'&&sub==='list'){
   if(mode==='invalid-list')return result({});
   if(!fs.existsSync('remote')||mode==='missing')return result([]);
   const row=read('remote');
   if(mode==='mismatch')row.uuid=crypto.randomUUID();
   if(mode==='wrong-name')row.name='different';
   return result(mode==='ambiguous'?[row,row]:[row]);
  }
  if(command==='d1'&&sub==='create'){
   fs.writeFileSync('remote',JSON.stringify({name:args[3],uuid:crypto.randomUUID()}),{flag:'wx'});
   return result({});
  }
  const cfg=read(option('--config')),target=read('remote');
  assert.deepEqual(cfg.secrets,{required:['AUTH_PEPPER']});
  assert.ok(!JSON.stringify(cfg).includes(testAuth));
  assert.equal(cfg.name,liveName());assert.equal(cfg.account_id,account);
  assert.deepEqual(cfg.d1_databases,[{binding:'DB',database_id:target.uuid,database_name:target.name}]);
  if(command==='d1'&&sub==='execute'){
   assert.ok(args.includes('--remote'));
   const db=new DatabaseSync('data.sqlite');
   try{
    if(args.includes('--command')){
     const query=option('--command');assert.match(query,/^SELECT /);
     return result([{success:true,results:db.prepare(query).all()}]);
    }
    if(mode==='failed-import')return {status:1};
    db.exec(fs.readFileSync(option('--file'),'utf8'));
    return mode==='lost-reply'?{status:1}:result({});
   }finally{db.close()}
  }
  assert.equal(command,'deploy');
  assert.ok(args.includes('--no-x-provision'));
  const state=read('.decor-tap-web-publish/deployment.json');
  assert.equal(args.includes('--secrets-file'),!state.url);
  if(!state.url){
   assert.equal(read(option('--secrets-file')).AUTH_PEPPER,state.pepper);
   fs.writeFileSync('worker-secret',state.pepper);
  }else assert.equal(fs.existsSync('.decor-tap-web-publish/deploy-secrets.json'),false);
  if(mode==='deploy-error')return {status:1};
  if(choice==='4'){
   assert.equal(cfg.name,liveName());assert.equal(cfg.vars.MOVE_TO,targetURL);
   assert.equal(cfg.vars.SITE_DATABASE,target.name);
   assert.notEqual(cfg.name,targetName);
  }else assert.equal(cfg.vars.MOVE_TO,undefined);
  assert.equal(cfg.vars.SITE_WORKER,cfg.name);
  version=cfg.vars;fs.writeFileSync('version',JSON.stringify(version));
  return {status:0,stdout:route(cfg.name)+'\n'};
 };
 cp.spawn=cmd=>{assert.equal(cmd,'explorer.exe');return {on(){return this},unref(){}}};
 syncBuiltinESMExports();
 const {default:worker}=await import('./server/api.mjs');
 globalThis.fetch=async(url,opts)=>{
  const settings={logpush:false,observability:{enabled:true,head_sampling_rate:0.5},tags:['preserved'],tail_consumers:[{name:'consumer'}],subdomain:{enabled:true,previews_enabled:false}};
  if(opts.method==='GET'&&url==='https://api.cloudflare.com/client/v4/accounts/'+account+'/workers/workers/'+'a'.repeat(32)){
   assert.equal(opts.headers.Authorization,'Bearer '+testAuth);
   assert.equal(opts.redirect,'error');
   const meta={...settings,id:'a'.repeat(32),name:liveName(),created_on:'2026-01-01',references:{}};
   meta.subdomain.url=route(liveName());
   if(mode==='wrong-id-at-write')meta.id='d'.repeat(32);
   if(mode==='incomplete-at-write')delete meta.tags;
   return Response.json({success:true,result:meta});
  }
  if(opts.method==='PATCH'){
   trace('patch');
   assert.equal(choice,'4');
   assert.equal(url,'https://api.cloudflare.com/client/v4/accounts/'+account+'/workers/workers/'+'a'.repeat(32));
   assert.equal(opts.headers.Authorization,'Bearer '+testAuth);
   assert.equal(opts.redirect,'error');
   assert.deepEqual(JSON.parse(opts.body),{name:targetName,...settings});
   assert.equal(read('.decor-tap-web-publish/deployment.json').workerId,'a'.repeat(32));
   assert.equal(liveName(),version.SITE_WORKER);assert.equal(version.MOVE_TO,targetURL);
   assert.equal(read('.decor-tap-web-publish/deployment.json').url,route(liveName()));
   if(mode==='denied')return Response.json({success:false,errors:[{code:10000}]},{status:403});
   fs.writeFileSync('renamed',JSON.stringify(targetName));
   if(mode==='lost-patch')throw Error('Connection lost');
   if(mode==='crash')process.exit(1);
   return Response.json({success:true,result:{id:'a'.repeat(32),name:targetName}});
  }
  assert.equal(opts.method||'GET','GET');
  const parsed=new URL(url),path=parsed.pathname;
  if(parsed.hostname==='api.cloudflare.com'){
   assert.equal(opts.headers.Authorization,'Bearer '+testAuth);
   assert.equal(opts.redirect,'error');
   assert.equal(path,'/client/v4/accounts/'+account+'/workers/workers');
   ++inventoryReads;
   const page=Number(parsed.searchParams.get('page'));
   if(mode==='api-error')return new Response('',{status:403});
   const workers=[];
   const add=(name,id)=>workers.push({id,name,subdomain:{enabled:mode!=='disabled',url:route(name)}});
   if(mode==='multiple'&&page===1)add('decor-tap-abcdef6789','b'.repeat(32));
   else if(version&&mode!=='absent-worker'){
    add(liveName(),mode==='replaced'||mode==='mid-change'&&inventoryReads>1?'9'.repeat(32):'a'.repeat(32));
    if(mode==='duplicate-worker')add(liveName(),'b'.repeat(32));
    if(mode==='retry-label')add('busy','4'.repeat(32));
    if(mode==='occupied'||mode==='taken-during-confirmation'&&inventoryReads>1||mode==='disabled-conflict'){
     add(targetName,'5'.repeat(32));
     if(mode==='disabled-conflict')workers.at(-1).subdomain.enabled=false;
    }
   }
   const pages=mode==='multiple'?2:1;
   const total=mode==='incomplete'?4:pages>1?2:workers.length;
   return Response.json({success:true,result:workers,result_info:{page,total_count:total,total_pages:pages}});
  }
  assert.equal(parsed.origin,route(liveName()));
  assert.equal(opts.headers,undefined);
  if(mode==='unhealthy')return new Response('',{status:503});
  if(!path.startsWith('/api/'))return new Response(fs.readFileSync(path==='/network.js'?'dist/network.js':'dist/index.html'));
  const db=new DatabaseSync('data.sqlite',{readOnly:true});
  const DB={prepare(query){
   assert.match(query,/^SELECT /i);
   return {all(){return {results:db.prepare(query).all()}}};
  }};
  try{return await worker.fetch(new Request(url),{...version,DB,AUTH_PEPPER:fs.readFileSync('worker-secret','utf8')},{})}
  finally{db.close()}
 };
 await import('./publish.mjs');
}
const dir=mkdtempSync(join(tmpdir(),'Decor Tap & publisher-'));
try{
 const profile=join(dir,'.decor-tap-web-publish'),cli=join(profile,'node_modules','wrangler','bin');
 mkdirSync(cli,{recursive:true});writeFileSync(join(cli,'wrangler.js'),'');writeFileSync(join(cli,'..','package.json'),JSON.stringify({version:'4.175.0'}));
 const local=name=>join(dir,name),state=join(profile,'deployment.json');
 for(const file of ['publish.mjs','drizzle','tools','server','dist/network.js','dist/index.html'])cpSync(file,local(file),{recursive:true});
 let moveTest=false;
 function run(mode,calls,pass=false,choice='1',target='weddings',answers=[target]){
  writeFileSync(local('trace'),'');
  const p=spawnSync(process.execPath,['--input-type=module','-e','await ('+simulation.toString()+')()'],{
   cwd:dir,encoding:'utf8',timeout:12000,env:{...process.env,HOME:dir,USERPROFILE:dir,TEST_MODE:mode,TEST_OPTION:choice,TEST_ANSWERS:JSON.stringify(answers),TEST_TARGET:target,TEST_ADDRESS:moveTest?'yes':'no',NODE_OPTIONS:''}});
  const log=p.stdout+p.stderr;
  assert.ok(!log.includes('do-not-log-this-placeholder'));
  for(const label of ['Update Existing Website','Recover Existing Website','Create New Website'])assert.ok(log.includes(label),log);
  assert.equal(p.status,pass?0:1,mode+' '+log);
  assert.equal(readFileSync(local('trace'),'utf8').trim().split('\n').filter(Boolean).join(' '),calls,mode+' '+log);
  assert.equal(existsSync(local('decor-tap.deploy.json')),false);
  for(const f of ['deploy-secrets.json','setup.sql'])assert.equal(existsSync(join(profile,f)),false);
  if(pass&&choice==='2')assert.ok(log.includes('Recovery complete')&&!log.includes('Your website is live.'),log);
  if(pass&&['1','3'].includes(choice))assert.ok(log.includes('Your website is live.'),log);
  return log;
 }
 run('exit','',true,'');
 run('cancel','',false,'3');
 run('absent-worker','whoami auth',false,'2');
 run('missing-settings','');
 const initial='whoami auth list list create list execute-file';
 const probe='auth deployments versions versions list',update='whoami '+probe+' deploy';
 const preflight='whoami '+probe;
 const recovery=preflight+' '+probe;
 run('new',initial+' deploy',true,'3');
 const original=readFileSync(state),saved=JSON.parse(original);
 assert.deepEqual(Object.keys(saved).sort(),['account','db','pepper','url','worker']);
 assert.equal(readFileSync(local('worker-secret'),'utf8'),saved.pepper);
 const db=new DatabaseSync(local('data.sqlite'));
 db.exec(`INSERT INTO customer_accounts VALUES ('x','@client','sample',1),('y','@owner','sample',1);
 INSERT INTO self_profiles VALUES ('x','Client','sample'),('y','Planner','sample');
 INSERT INTO customer_contacts VALUES('x','client@example.test','12345678'),('y','planner@example.test','87654321');
 INSERT INTO account_roles(account_id,role) VALUES('x','customer'),('y','admin');
 INSERT INTO customer_sessions VALUES('digest','x',123456);
 INSERT INTO records(bucket,id,doc,updated) VALUES('products','p','{"price":300}',1),('inbox','a','{}',1),('quotes','b','{}',1);
 INSERT INTO customer_submissions(ticket,customer,fingerprint,snapshot) VALUES('a','x','abc','{}');
 INSERT INTO pictures VALUES('pic','private','jpeg','a');`);
 db.close();
 const before=readFileSync(local('data.sqlite'));
 // Even a future SQL file must have no effect on an existing site.
 writeFileSync(local('drizzle/9999_test_only.sql'),'THIS MUST NEVER RUN;');
 for(let i=0;i<2;i++){
  const log=run('update',update,true);
  assert.ok(log.includes('APP UPDATE ONLY')&&!log.includes(saved.pepper));
  assert.deepEqual(readFileSync(state),original);
  assert.deepEqual(readFileSync(local('data.sqlite')),before);
 }
 run('deploy-error',update);
 for(const mode of ['mismatch','missing','wrong-name','ambiguous','invalid-list'])run(mode,preflight);
 run('wrong-account','whoami');
 assert.deepEqual(readFileSync(state),original);
 for(const broken of ['{',JSON.stringify({...saved,db:undefined}),JSON.stringify({...saved,url:undefined}),JSON.stringify({...saved,setup:'creating'})]){
  writeFileSync(state,broken);run('broken','');
 }
 rmSync(state);run('missing-settings','');
 // A fresh PC can reconnect even when public links remain in the ZIP folder.
 run('cancel-site','whoami auth',false,'2');
 run('cancel-signin',preflight,false,'2');
 run('mid-change',preflight+' auth',false,'2');
 run('bad-auth','whoami auth',false,'2');
 run('disabled','whoami auth',false,'2');
 run('duplicate-worker','whoami auth',false,'2');
 run('incomplete','whoami auth',false,'2');
 run('api-error','whoami auth',false,'2');
 run('split','whoami auth deployments',false,'2');
 for(const mode of ['draft','lost-secret','bad-secret'])run(mode,'whoami auth deployments versions versions',false,'2');
 for(const mode of ['missing','mismatch','bad-binding','unhealthy','wrong-release'])run(mode,preflight,false,'2');
 run('lost-settings','',false,'3');
 rmSync(local('Website-links.txt'));
 run('lost-settings','whoami auth',false,'3');
 run('absent-worker','whoami auth list',false,'3');
 assert.equal(existsSync(state),false);
 assert.deepEqual(readFileSync(local('data.sqlite')),before);
 console.log('Existing deployment passed. Repeated updates and failed deploys left the populated SQLite database byte-for-byte unchanged.');
 console.log('Missing configuration, malformed settings, mismatched account, missing D1 and replacement IDs all stopped safely.');
 const log=run('multiple',recovery,true,'2');
 const restored=readFileSync(state),identity=JSON.parse(restored);
 assert.ok(log.includes(saved.url)&&!log.includes(saved.pepper));
 assert.equal(existsSync(local('Website-links.txt')),false);
 assert.deepEqual(identity,{account:saved.account,worker:saved.worker,db:saved.db,url:saved.url,mode:'existing-only',workerId:'a'.repeat(32)});
 assert.deepEqual(readFileSync(local('data.sqlite')),before);
 run('replaced','whoami auth');
 run('lost-secret','whoami auth deployments versions versions');
 run('already-saved','',false,'3');run('already-saved','',false,'2');
 run('update',update,true);run('update',update,true);
 assert.deepEqual(readFileSync(state),restored);
 assert.equal(readFileSync(local('worker-secret'),'utf8'),saved.pepper);
 assert.deepEqual(readFileSync(local('data.sqlite')),before);
 writeFileSync(state,'{damaged');
 run('recover-broken',recovery,true,'2');
 const backup=fs.readdirSync(profile).find(f=>f.endsWith('.bak'));
 assert.ok(backup);assert.equal(readFileSync(join(profile,backup),'utf8'),'{damaged');
 assert.deepEqual(readFileSync(state),restored);
 console.log('Recovery passed with multiple pages and websites, no secret in the recovered file, no deployment, no database writes and successful later updates.');
 moveTest=true;
 const write=(name,value)=>writeFileSync(local(name),JSON.stringify(value));
 const read=name=>JSON.parse(readFileSync(local(name),'utf8'));
 const source={...saved,worker:originalName,url:originalURL};
 const setSource=profile=>{
  rmSync(local('renamed'),{force:true});
  write('remote',{name:originalName,uuid:saved.db});
  write('version',{SITE_WORKER:originalName,RELEASE_ID:'3'.repeat(24)});
  writeFileSync(state,JSON.stringify(profile));
 };
 const workerId='a'.repeat(32),pinned={...source,workerId};
 const twice=preflight+' '+probe,ready=twice+' deploy '+probe+' auth patch',finish=ready+' '+probe;
 const during={SITE_WORKER:originalName,MOVE_TO:targetURL};
 for(const url of [originalURL,targetURL])assert.ok(allowedWorkerURL(new URL(url),during));
 for(const url of [previousURL,'https://weddings.other.workers.dev',targetURL+'.example.test',targetURL+':8443',originalURL.replace('https','http')])
  assert.equal(allowedWorkerURL(new URL(url),during),false);
 assert.equal(allowedWorkerURL(new URL(originalURL),{SITE_WORKER:targetName}),false);
 run('wrong-site','',false,'4');
 setSource(source);
 for(const mode of ['occupied','disabled-conflict'])run(mode,'whoami auth',false,'4');
 run('cancel-move',preflight,false,'4');
 run('taken-during-confirmation',preflight+' auth',false,'4');
 run('mid-change',preflight+' auth',false,'4');
 run('mismatch',preflight,false,'4');run('bad-binding',preflight,false,'4');
 run('lost-secret','whoami auth deployments versions versions',false,'4');
 run('deploy-error',twice+' deploy',false,'4');
 assert.deepEqual(JSON.parse(readFileSync(state)),source);
 run('denied',ready,false,'4');
 assert.deepEqual(JSON.parse(readFileSync(state)),pinned);
 assert.ok(!existsSync(local('renamed')));
 const retry=twice+' '+probe+' auth patch';
 for(const m of ['wrong-id-at-write','incomplete-at-write'])run(m,twice+' '+probe+' auth',false,'4');
 run('crash',retry,false,'4');
 assert.ok(existsSync(local('renamed')));
 assert.deepEqual(JSON.parse(readFileSync(state)),pinned);
 run('replaced','whoami auth',false,'4');
 run('bad-target','whoami auth deployments versions versions',false,'4');
 run('resume',twice,true,'4');
 const moved=JSON.parse(readFileSync(state));
 assert.deepEqual(moved,{...pinned,worker:targetName,url:targetURL,databaseName:originalName});
 assert.throws(()=>siteState({...moved,databaseName:targetName}));
 assert.throws(()=>siteState({...moved,workerId:undefined}));
 assert.throws(()=>siteState({...moved,url:'https://weddings.other.workers.dev'}));
 const duplicate=run('same-name','whoami auth',false,'4');
 assert.match(duplicate,/already your address/);
 assert.ok(duplicate.includes('4. Change Website Address'));
 run('update',update,true);
 assert.equal(read('version').MOVE_TO,undefined);
 run('update',update,true);
 assert.deepEqual(JSON.parse(readFileSync(state)),moved);
 assert.ok(readFileSync(local('Website-links.txt'),'utf8').includes(targetURL+'/planner'));
 assert.ok(readFileSync(local('Website-links.txt'),'utf8').includes('D1 database        '+originalName));
 rmSync(state);
 run('new-machine',recovery,true,'2');
 const safe={...moved,mode:'existing-only'};delete safe.pepper;
 assert.deepEqual(JSON.parse(readFileSync(state)),safe);
 run('update',update,true);
 for(const scenario of ['success','lost-patch']){
  setSource({...source,pepper:undefined,mode:'existing-only',workerId});
  const log=run(scenario,finish,true,'4');
  assert.ok(log.includes('Address change complete')&&log.includes(targetURL)&&!log.includes(saved.pepper));
  assert.deepEqual(JSON.parse(readFileSync(state)),safe);
  rmSync(state);run('recover-just-moved',recovery,true,'2');
  assert.deepEqual(JSON.parse(readFileSync(state)),safe);
  run('update',update,true);
 }
 assert.equal(readFileSync(local('worker-secret'),'utf8'),saved.pepper);
 assert.deepEqual(readFileSync(local('data.sqlite')),before);
 const fromSingular={...pinned,worker:previousName,url:previousURL,databaseName:originalName};
 const singularMove={SITE_WORKER:previousName,MOVE_TO:targetURL};
 for(const url of [previousURL,targetURL])assert.equal(allowedWorkerURL(new URL(url),singularMove),true);
 for(const url of [originalURL,'https://wedding.other.workers.dev','https://weddings.other.workers.dev'])
  assert.equal(allowedWorkerURL(new URL(url),singularMove),false);
 assert.equal(allowedWorkerURL(new URL(previousURL),{SITE_WORKER:targetName}),false);
 assert.equal(allowedWorkerURL(new URL(targetURL),{SITE_WORKER:previousName}),false);
 assert.equal(allowedWorkerURL(new URL(previousURL),{SITE_WORKER:previousName,MOVE_TO:previousURL}),false);
 setSource(pinned);
 write('version',{SITE_WORKER:originalName,MOVE_TO:previousURL,RELEASE_ID:'3'.repeat(24)});
 run('v9-stage-at-original',finish,true,'4');
 assert.deepEqual(JSON.parse(readFileSync(state)),moved);
 for(const scenario of ['v9-just-moved','v9-updated','v9-interrupted','v9-recovered']){
  setSource(scenario==='v9-interrupted'?pinned:fromSingular);
  write('singular',true);
  const vars=scenario==='v9-updated'?{SITE_WORKER:previousName}:{SITE_WORKER:originalName,MOVE_TO:previousURL};
  write('version',{...vars,RELEASE_ID:'4'.repeat(24)});
  if(scenario==='v9-recovered'){
   rmSync(state);run('recover-singular',recovery,true,'2');
   assert.deepEqual(JSON.parse(readFileSync(state)),{...safe,worker:previousName,url:previousURL});
   run('update-singular',update,true);
  }
  run('occupied','whoami auth',false,'4');
  const log=run(scenario,finish,true,'4');
  assert.ok(log.includes('From    '+previousURL)&&log.includes('To      https://weddings.decortap.workers.dev'));
  assert.deepEqual(JSON.parse(readFileSync(state)),scenario==='v9-recovered'?safe:moved);
  assert.equal(read('version').SITE_WORKER,previousName);
  if(scenario==='v9-just-moved'){
   rmSync(state);run('recover-after-singular',recovery,true,'2');
   assert.deepEqual(JSON.parse(readFileSync(state)),safe);
  }
  run('update',update,true);
  assert.equal(read('version').SITE_WORKER,'weddings');
  assert.equal(read('version').MOVE_TO,undefined);
  assert.deepEqual(readFileSync(local('data.sqlite')),before);
  assert.equal(readFileSync(local('worker-secret'),'utf8'),saved.pepper);
  rmSync(local('singular'));
 }
 console.log('Both the original and singular addresses passed, including stages from the previous publisher, interrupted moves and recovery.');
 const max='a'.repeat(63);
 for(const item of ['a','0','9-9','x--y',' JAIPUR-2027 ',max])assert.equal(prefix(item),item.toLowerCase().trim());
 const bad=['a'.repeat(64),'#party','foo.bar','bad name','-a','a-','a_b','https://events.decortap.workers.dev','a/b','a@b','café','K'];
 for(const item of bad)assert.equal(prefix(item),'');
 assert.equal(prefix(''),'');
 const unchanged=readFileSync(state);
 const badLog=run('cancel-label','whoami auth',false,'4','unused',[...bad,'']);
 assert.ok(badLog.includes('Enter only the prefix'));assert.deepEqual(readFileSync(state),unchanged);
 // Start at a real v10 layout, with an active transition marker and no
 // SITE_DATABASE variable yet. Consecutive renames require no interim updates.
 write('version',{SITE_WORKER:'wedding',MOVE_TO:targetURL,RELEASE_ID:'8'.repeat(24)});
 const firstName='jaipur-2027';
 const freshLog=run('retry-label',finish,true,'4',firstName,['busy','weddings','-bad','JAIPUR-2027']);
 assert.match(freshLog,/busy is already in use/);assert.match(freshLog,/already your address/);
 assert.ok(freshLog.includes('To      https://jaipur-2027.decortap.workers.dev'));
 run('changed-d1-name',preflight,false,'1');
 run('cancel-move',preflight,false,'4','events',['events','']);
 const visit=name=>{
  const cfg=JSON.parse(readFileSync(state));
  assert.equal(cfg.worker,name);assert.equal(cfg.url,address(name));assert.equal(cfg.workerId,workerId);
  assert.equal(cfg.db,saved.db);assert.equal(cfg.databaseName??cfg.worker,originalName);
  assert.equal(read('renamed'),name);
  assert.equal(readFileSync(local('worker-secret'),'utf8'),saved.pepper);
  assert.deepEqual(readFileSync(local('data.sqlite')),before);
  const links=readFileSync(local('Website-links.txt'),'utf8');
  for(const path of ['/planner','/register'])assert.ok(links.includes(address(name)+path));
 };
 visit(firstName);
 for(const name of ['events',previousName,max,'a',originalName,'party-2']){
  const prior=read('renamed');
  const result=run('another-name',finish,true,'4',name);
  assert.ok(result.includes('From    '+address(prior))&&result.includes('To      '+address(name)));
  visit(name);
 }
 rmSync(state);run('dynamic-recovery',recovery,true,'2');visit('party-2');
 run('update',update,true);visit('party-2');
 run('update',update,true);
 run('crash',ready,false,'4','go');
 run('resume',twice,true,'4','go');visit('go');
 run('lost-patch',finish,true,'4','garden-9');visit('garden-9');
 run('update',update,true);visit('garden-9');
 rmSync(state);run('recover-updated-dynamic',recovery,true,'2');visit('garden-9');
 console.log('Dynamic prefixes passed, including invalid and duplicate input, repeated renames, returning to the original name, recovery, updates and restart.');
 console.log('Address change passed. Verified conflicts, refusal, cancellation, lost replies, interrupted rename, stale IDs, both profile types, recovery, updates and an unchanged database.');
 moveTest=false;
 rmSync(local('renamed'));
 rmSync(local('drizzle/9999_test_only.sql'));
 for(const mode of ['failed-import','lost-reply','deploy-error']){
  for(const file of ['remote','data.sqlite','Website-links.txt','.decor-tap-web-publish/deployment.json','version'])rmSync(local(file),{force:true});
  run(mode,initial+(mode==='deploy-error'?' deploy':''),false,'3');
  const retry=mode==='deploy-error'?'':mode==='lost-reply'?' execute-read':' execute-read execute-file';
  run('retry','whoami auth list'+retry+' deploy',true,'3');
  run('update',update,true);
 }
 console.log('First publication and interrupted setup retries passed, including a lost response after SQL import. Cloudflare was simulated.');
}finally{rmSync(dir,{recursive:true,force:true})}
