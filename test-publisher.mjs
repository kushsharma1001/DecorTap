// The publisher runs in an isolated temporary home with a simulated Wrangler.
// No subprocess can invoke Cloudflare or use the actual publishing profile.
import assert from 'node:assert/strict';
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
 rl.createInterface=()=>({question:q=>{
  if(q.includes('Choose 1, 2 or 3'))return choice;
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
   assert.equal(option('--name'),row.name);assert.ok(args.includes('--json'));
   if(command==='deployments'){
    assert.equal(sub,'status');
    return result({versions:[{version_id:active,percentage:mode==='split'?50:100}]});
   }
   if(sub==='list')return result([{id:active,number:3},{id:other,number:mode==='draft'?4:2}]);
   assert.equal(sub,'view');assert.equal(args[3],active);
   const bindings=[
    {name:'DB',type:'d1',id:mode==='bad-binding'?other:row.uuid},
    {name:'SITE_WORKER',type:'plain_text',text:row.name},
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
  assert.equal(cfg.name,target.name);assert.equal(cfg.account_id,account);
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
  version=cfg.vars;fs.writeFileSync('version',JSON.stringify(version));
  return {status:0,stdout:'https://'+cfg.name+'.test.workers.dev\n'};
 };
 cp.spawn=cmd=>{assert.equal(cmd,'explorer.exe');return {on(){return this},unref(){}}};
 syncBuiltinESMExports();
 const {default:worker}=await import('./server/api.mjs');
 globalThis.fetch=async(url,opts)=>{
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
   const add=(name,id)=>workers.push({id,name,subdomain:{enabled:mode!=='disabled',url:'https://'+name+'.test.workers.dev'}});
   if(mode==='multiple'&&page===1)add('decor-tap-abcdef6789','b'.repeat(32));
   else if(version&&mode!=='absent-worker'){
    add(version.SITE_WORKER,mode==='replaced'||mode==='mid-change'&&inventoryReads>1?'9'.repeat(32):'a'.repeat(32));
    if(mode==='duplicate-worker')add(version.SITE_WORKER,'b'.repeat(32));
   }
   const pages=mode==='multiple'?2:1;
   const total=mode==='incomplete'?4:pages>1?2:workers.length;
   return Response.json({success:true,result:workers,result_info:{page,total_count:total,total_pages:pages}});
  }
  assert.equal(parsed.origin,'https://'+version.SITE_WORKER+'.test.workers.dev');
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
 function run(mode,calls,pass=false,choice='1'){
  writeFileSync(local('trace'),'');
  const p=spawnSync(process.execPath,['--input-type=module','-e','await ('+simulation.toString()+')()'],{
   cwd:dir,encoding:'utf8',timeout:12000,env:{...process.env,HOME:dir,USERPROFILE:dir,TEST_MODE:mode,TEST_OPTION:choice,NODE_OPTIONS:''}});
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
