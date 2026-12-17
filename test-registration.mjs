import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {sqlite} from './server/sqlite.mjs';
import worker from './server/api.mjs';
import {siteState,newRelease,settings as releaseSettings,targets,schema,verify,getURL,databaseID} from './tools/release.mjs';
import {random} from './server/push.mjs';
import harness from './test-dom.cjs';
const root=process.cwd(),db=sqlite(),account='8'.repeat(32),uuid='12345678-1234-1234-1234-123456789abc';
const state={...newRelease(account),db:uuid};
const conf=releaseSettings(state,'build9');
const env={DB:db,...conf.vars,AUTH_PEPPER:state.pepper};
const origin='https://'+state.worker+'.myteam.workers.dev';
assert.equal(targets('{"accounts":[{"id":"'+account+'","name":"test"}]}')[0].id,account);
assert.equal(databaseID(JSON.stringify([{uuid,name:state.worker}]),state.worker),uuid);
assert.equal(getURL('Deployed\n  '+origin+'\n',state.worker),origin);
assert.equal(getURL('https://wrong.team.workers.dev',state.worker),'');
assert.ok(!JSON.stringify(conf).includes(state.pepper));
const bootSQL=schema(root);
assert.ok(!bootSQL.includes(state.pepper));
assert.deepEqual(Object.keys(siteState({...state,email:'ignored',owner:{},planner:'ignored'})).sort(),['account','db','pepper','url','worker']);
db.exec(bootSQL);db.exec(bootSQL);
assert.equal(db.prepare('SELECT count(*) n FROM account_roles').first().n,0);
const script=['catalogue','app','bridge','planner','customer','network'].map(n=>readFileSync('dist/'+n+'.js','utf8')).join('\n');
const jobs=[],ctx={waitUntil(p){jobs.push(p)}};
const dispatch=async(u,opts={})=>{
 const url=new URL(u,origin);
 if(!url.pathname.startsWith('/api/'))return new Response(readFileSync(url.pathname==='/network.js'?'dist/network.js':'dist/index.html'));
 const r=await worker.fetch(new Request(url,opts),env,ctx);
 await Promise.all(jobs.splice(0));return r;
};
assert.equal(await verify(origin,'build9',dispatch),true);
assert.equal(await verify(origin,'old',dispatch),false);
assert.equal((await dispatch('https://other.invalid/api/ready')).status,403);
function profile(ip){
 let cookie='',next='',last;
 const fetch=async(url,opts={})=>{
  const req={...opts,headers:{...opts.headers,'CF-Connecting-IP':ip,Origin:origin,Cookie:cookie}};
  const r=await dispatch(url,req);last=r.status;
  if(r.headers.get('set-cookie')){
   assert.ok(r.headers.get('set-cookie').includes('HttpOnly'));
   assert.ok(r.headers.get('set-cookie').includes('Secure'));
   cookie=r.headers.get('set-cookie').split(';')[0];
  }
  return r;
 };
 const open=async(pathname='/')=>{
  const location={pathname,protocol:'https:',hostname:new URL(origin).hostname,hash:'',origin,replace(path){next=path}};
  const app=harness.setup(script,false,{location,crypto,TextEncoder,fetch});
  app.run('window.location=location');
  await app.ready;return app;
 };
 const submit=async(mode,fields)=>{
  const app=await open(mode==='register'?'/register':mode==='admin'?'/planner':'/');
  if(mode==='recover')app.run("actions.accessMode('recover')");
  if(mode==='register')app.run(`assert.ok(workspace.innerHTML.includes('Create your account'));
   for(const label of ['Full name','Email','Phone number','Username','Password'])assert.ok(workspace.innerHTML.includes(label));
   assert.equal((workspace.innerHTML.match(/<input [^>]*required[^>]*>/g)||[]).length,5);`);
  else app.run("assert.ok(workspace.innerHTML.includes('Email or username'))");
  next='';
  const target={id:'loginForm',fields,querySelector(){return {}},elements:{key:{value:fields.key}}};
  const work=Array.from(app.dom.values()).find(e=>e.id==='planner');
  for(const handler of work.listeners.submit)await handler({target,preventDefault(){}});
  const recovery=app.run('recoveryToSave?.code');
  const err=app.run("$('#loginError').textContent");
  return {recovery,err,next,last};
 };
 const request=async(path,b)=>fetch('/api/'+path,b?{method:'POST',headers:{'Content-Type':'application/json','X-Decor-Tap':'1'},body:JSON.stringify(b)}:{});
 return {open,submit,request,cookie:()=>cookie};
}
async function edit(app,action,values){
 app.run('actions.'+action+'()');
 const html=app.run('content.innerHTML');
 assert.ok(html.includes('id="accountEditForm"'));
 assert.doesNotMatch(html,/name="(username|name)"/);
 if(action!=='completeProfile')assert.doesNotMatch(html,/name="email"/);
 const elements=Object.fromEntries(Object.entries(values).map(([key,value])=>[key,{value}]));
 for(const key of Object.keys(values))assert.ok(html.includes('name="'+key+'"'));
 const button={textContent:'Save'},error={textContent:'',focus(){}};
 const target={id:'accountEditForm',isConnected:true,elements,querySelector(s){return s==='.account-error'?error:button}};
 for(const fn of app.run('panel.listeners.submit'))await fn({target,preventDefault(){}});
 assert.equal(button.disabled,false);
 assert.equal(elements.currentPassword.value,'');
 return error.textContent;
}
try{
 const a=profile('192.0.2.1'),b=profile('192.0.2.2'),c=profile('192.0.2.3');
 const data={username:'Wedding_Tester',name:'Mira Shah',email:'Mira.Shah+event@Example.test',phone:'+91 98765 43210',key:'Secure sample '+random()};
 const base={name:data.name,username:data.username,email:data.email,phone:data.phone,proof:'1'.repeat(64)};
 for(const field of ['name','email','phone','username','proof']){
  const missing={...base};delete missing[field];
  assert.equal((await profile('test-'+field).request('register',missing)).status,400,field);
 }
 for(const [key,value] of Object.entries({name:'   ',email:'mira@invalid',phone:'123*invalid',username:'#',proof:''})){
  assert.equal((await profile('bad-'+key).request('register',{...base,[key]:value})).status,400,key);
 }
 assert.equal(db.prepare('SELECT count(*) AS n FROM customer_accounts').first().n,0);
 const created=await a.submit('register',data);assert.equal(created.last,201,created.err);assert.equal(created.recovery.length,43);
 const customer=await a.open('/customer');
 customer.run("assert.equal(viewer.name,'Mira Shah');assert.equal(viewer.planner,false);assert.equal(viewer.username,'wedding_tester');assert.equal(viewer.email,'mira.shah+event@example.test');assert.equal(viewer.phone,'+919876543210')");
 assert.equal((await a.request('studio')).status,403);
 assert.equal((await a.request('customers',{email:'a@b.test',mode:'add'})).status,403);
 const dup=await b.submit('register',{...data,email:'different@example.test',username:data.username.toLowerCase()});assert.equal(dup.last,409);
 const emailDup=await b.submit('register',{...data,username:'different',email:data.email.toUpperCase()});assert.equal(emailDup.last,409);
 assert.equal(db.prepare('SELECT count(*) AS n FROM customer_accounts').first().n,1);
 assert.equal(db.prepare('SELECT count(*) AS n FROM self_profiles').first().n,1);
 assert.equal(db.prepare('SELECT count(*) AS n FROM customer_contacts').first().n,1);
 assert.equal((await a.request('complete-profile',base)).status,409);
 assert.equal((await b.request('complete-profile',base)).status,401);
 assert.equal((await b.request('register',{role:'planner',username:'rolecheck',name:'Sample',proof:'1'.repeat(64)})).status,403);
 assert.equal((await b.request('register',{username:'no spaces',name:'A',proof:'2'.repeat(64)})).status,400);
 await customer.run(`(async()=>{
 plan.lines=['Haldi','Shaadi','Sangeet'].map(fn=>({name:'Chair',qty:9,fn,id:'goldchair',notes:'Ivory',link:'',photo:''}));
 await receiveRequest(captureEnquiry({name:'Mira',contact:'mira@example.test'},new Set(['Shaadi','Haldi'])));
 })()`);
 // A fresh database with no admins can already take enquiries.
 assert.equal(db.prepare("SELECT count(*) n FROM account_roles WHERE role='admin'").first().n,0);
 const owner=profile('192.0.2.4'),ownerLogin={name:'Test Planner',username:'planner_user',email:'test.planner@example.test',phone:'+919888877777',key:random()};
 const ownerCreated=await owner.submit('register',ownerLogin);
 assert.equal(ownerCreated.last,201);
 const ownerViewer=(await (await owner.request('catalogue')).json()).viewer;
 assert.equal(ownerViewer.planner,false);
 assert.equal((await owner.request('studio')).status,403);
 const promote=db.prepare("UPDATE account_roles SET role='admin' WHERE account_id=? AND role='customer' RETURNING role");
 assert.equal(promote.bind(ownerViewer.accountId).first().role,'admin');
 assert.equal((await owner.request('studio')).status,401);
 assert.equal((await owner.submit('admin',ownerLogin)).next,'/inbox');
 const inbox=(await (await owner.request('studio')).json()).studio.inbox;
 assert.equal(inbox.length,1);assert.equal(inbox[0].events.length,2);assert.equal(inbox[0].submittedBy,'@wedding_tester');
 const wrong=await b.submit('signin',{...data,key:'incorrect pass'});assert.equal(wrong.last,401);
 const login=await b.submit('signin',data);assert.equal(login.next,'/customer',login.err);
 const emailSession=profile('192.0.2.7');
 const badLogin=await emailSession.submit('signin',{username:data.email,key:'incorrect pass'});assert.equal(badLogin.last,401);
 const byEmail=await emailSession.submit('signin',{username:data.email.toUpperCase(),key:data.key});
 assert.equal(byEmail.next,'/customer',byEmail.err);
 const fromEmail=await (await emailSession.request('submissions')).json();
 const fromUser=await (await b.request('submissions')).json();
 assert.deepEqual(fromEmail,fromUser);assert.equal(fromEmail.entries.length,1);
 assert.equal((await emailSession.request('studio')).status,403);
 const other=await c.submit('register',{...data,username:'Other_Customer',email:'other.customer@example.test'});assert.equal(other.last,201);
 assert.equal((await c.request('submissions/'+inbox[0].id)).status,404);
 const recovery=profile('192.0.2.5');
 const change={...data,key:'Different '+random(),recovery:created.recovery};
 const changed=await recovery.submit('recover',{...change,username:data.email});assert.equal(changed.last,200,changed.err);assert.notEqual(changed.recovery,created.recovery);
 assert.equal((await b.request('submissions')).status,401);
 assert.equal((await a.request('submissions')).status,401);
 assert.equal((await a.submit('recover',change)).last,401);
 assert.equal((await a.submit('signin',data)).last,401);
 assert.equal((await a.submit('signin',change)).last,200);
 assert.equal((await emailSession.request('submissions')).status,401);
 assert.equal((await emailSession.submit('signin',{username:data.email,key:change.key})).last,200);
 assert.equal((await (await a.request('submissions')).json()).entries.length,1);
 assert.ok(!JSON.stringify(db.prepare('SELECT * FROM customer_accounts').all()).includes(data.key));
 // A password account can change its own phone or password, nothing else.
 const settings=await a.open('/submissions');
 settings.run(`assert.ok(content.innerHTML.includes('Account settings'));actions.accountSettings();
  assert.ok(content.innerHTML.includes('Mira Shah'));
  assert.ok(content.innerHTML.includes('wedding_tester'));
  assert.ok(content.innerHTML.includes('mira.shah+event@example.test'));
  assert.ok(!content.innerHTML.includes('<input'));
  assert.ok(content.innerHTML.includes('Edit phone number')&&content.innerHTML.includes('Change password'));
  plan.info.phone=viewer.phone;state.plans.Birthday.info.phone='other@example.test';`);
 const currentProof=await settings.run("passwordProof(viewer.username,"+JSON.stringify(change.key)+")");
 const phone='+91 98760 12345',normalized='+919876012345',wrongProof='0'.repeat(64),newProof='4'.repeat(64);
 const getViewer=async session=>(await (await session.request('catalogue')).json()).viewer;
 const before=await getViewer(a),separate=await getViewer(c);
 for(const [route,req] of [['change-phone',{phone,currentProof}],['change-password',{currentProof,newProof}]]){
  assert.equal((await b.request(route,req)).status,401);
  assert.equal((await owner.request(route,req)).status,403); // another user's proof is invalid
  for(const key of ['name','email','username','account_id','role','display_name','id']){
   assert.equal((await a.request(route,{...req,[key]:'another'})).status,400);
  }
  assert.equal((await a.request(route,{...req,currentProof:wrongProof})).status,403);
  assert.equal((await a.request(route,{...req,currentProof:undefined})).status,400);
 }
 assert.equal((await a.request('change-phone',{currentProof,phone:'123'})).status,400);
 assert.equal((await a.request('change-password',{currentProof,newProof:currentProof})).status,400);
 assert.equal((await a.request('change-password',{currentProof,newProof:''})).status,400);
 assert.deepEqual(await getViewer(a),before);assert.deepEqual(await getViewer(emailSession),before);
 assert.match(await edit(settings,'editPhone',{currentPassword:'no',phone}),/current password/);
 assert.match(await edit(settings,'editPhone',{currentPassword:change.key,phone:'00000000'}),/valid phone/);
 assert.equal(await edit(settings,'editPhone',{currentPassword:change.key,phone}),'');
 settings.run(`assert.equal(panelMode,'settings');assert.ok(content.innerHTML.includes('Phone number updated'));
  assert.equal(viewer.phone,'+919876012345');assert.equal(plan.info.phone,viewer.phone);
  assert.equal(state.plans.Birthday.info.phone,'other@example.test');
  enquiryDialog();assert.ok(content.innerHTML.includes(viewer.phone));`);
 const after={...before,phone:normalized};
 assert.deepEqual(await getViewer(a),after);assert.deepEqual(await getViewer(emailSession),after);
 const password=' updated '+random()+' ';
 const fields={currentPassword:change.key,newPassword:password,confirmation:password};
 assert.match(await edit(settings,'changePassword',{...fields,newPassword:'short'}),/12/);
 assert.match(await edit(settings,'changePassword',{...fields,confirmation:'mismatch'}),/match/);
 assert.match(await edit(settings,'changePassword',{...fields,currentPassword:'wrong'}),/current password/);
 assert.deepEqual(await getViewer(emailSession),after);
 const priorCookie=a.cookie();
 assert.equal(await edit(settings,'changePassword',fields),'');
 assert.notEqual(a.cookie(),priorCookie);
 settings.run("assert.ok(content.innerHTML.includes('Password changed'))");
 assert.equal((await dispatch('/api/submissions',{headers:{Cookie:priorCookie}})).status,401);
 assert.deepEqual(await getViewer(a),after);assert.equal((await emailSession.request('submissions')).status,401);
 assert.deepEqual(await getViewer(c),separate);
 assert.equal((await a.request('submissions')).status,200);
 const ticket=(await (await a.request('submissions/'+inbox[0].id)).json()).submission;
 assert.equal(ticket.client.contact,'mira@example.test');
 assert.equal((await b.submit('signin',{username:data.username,key:change.key})).last,401);
 assert.equal((await b.submit('signin',{username:data.username,key:password})).last,200);
 assert.equal((await emailSession.submit('signin',{username:data.email,key:password})).last,200);
 assert.deepEqual(await getViewer(b),after);assert.deepEqual(await getViewer(emailSession),after);
 assert.ok(!JSON.stringify(db.prepare('SELECT * FROM customer_accounts').all()).includes(password));
 const adminPass='recovered '+random();
 assert.equal((await recovery.submit('recover',{username:data.email,key:adminPass,recovery:changed.recovery})).last,200);
 assert.deepEqual(await getViewer(recovery),after);
 console.log('Passed locked identity, customer-only settings, phone updates, password checks, session rotation, both logins and preserved receipts.');
 // Exercise an upgrade from the original username-only schema.
 db.prepare('DELETE FROM customer_contacts WHERE email=?').bind('other.customer@example.test').run();
 const old=await c.open('/customer');
 old.run("assert.equal(viewer.email,'');assert.equal(viewer.username,'other_customer');actions.completeProfile();assert.ok(content.innerHTML.includes('Phone number'))");
 const first={email:data.email,phone,currentProof:await old.run("passwordProof(viewer.username,"+JSON.stringify(data.key)+")")};
 assert.equal((await c.request('complete-profile',{...first,name:'Renamed'})).status,400);
 assert.equal((await c.request('complete-profile',first)).status,409);
 const initialContact={email:'legacy@example.test',phone,currentPassword:data.key};
 assert.equal(await edit(old,'completeProfile',initialContact),'');
 assert.equal((await c.request('complete-profile',{...first,email:'changed@example.test'})).status,409);
 assert.deepEqual(await getViewer(c),{...separate,email:initialContact.email,phone:normalized});
 const legacy=profile('192.0.2.10');
 assert.equal((await legacy.submit('signin',{username:'legacy@example.test',key:data.key})).last,200);
 assert.equal((await (await legacy.request('submissions')).json()).entries.length,0);
 // Promote the first customer with a history, confirm email and username sign-in,
 // and check no existing session can inherit admin privileges.
 const impersonator=profile('192.0.2.100');
 for(const extra of [{role:'admin'},{admin:true},{planner:true},{isAdmin:true}]){
  assert.equal((await impersonator.request('register',{...base,username:'untrusted',email:'guest@example.test',...extra})).status,403);
 }
 assert.equal((await impersonator.request('login',{email:ownerLogin.email,key:ownerLogin.key,role:'planner'})).status,401);
 assert.equal((await impersonator.submit('admin',{username:'legacy@example.test',key:data.key})).last,401);
 const oldViewer=await getViewer(recovery);
 const accountPage=await recovery.open('/submissions');
 accountPage.run("actions.accountSettings();assert.ok(content.innerHTML.includes(viewer.accountId));assert.ok(content.innerHTML.includes('Copy ID'))");
 assert.equal(oldViewer.planner,false);
 assert.equal((await recovery.request('studio')).status,403);
 assert.equal((await recovery.request('change-phone',{role:'admin',phone:normalized,currentProof})).status,400);
 assert.equal((await recovery.request('commit',{role:'admin'})).status,403);
 assert.equal((await recovery.request('customers',{mode:'add',role:'admin'})).status,403);
 assert.throws(()=>db.prepare("UPDATE account_roles SET role='superuser' WHERE account_id=?").bind(oldViewer.accountId).run());
 assert.equal(promote.bind('not-an-account').first(),null);
 assert.equal(promote.bind(oldViewer.accountId).first().role,'admin');
 assert.equal(promote.bind(oldViewer.accountId).first(),null);
 assert.equal((await recovery.request('studio')).status,401);
 assert.equal((await recovery.request('submissions')).status,401);
 assert.equal((await legacy.request('studio')).status,403);
 assert.equal((await recovery.submit('admin',{username:data.email,key:adminPass})).next,'/inbox');
 assert.equal((await b.submit('signin',{username:data.username,key:adminPass})).next,'/inbox');
 assert.deepEqual(await getViewer(b),{...oldViewer,planner:true});
 assert.equal((await (await b.request('submissions')).json()).entries.length,1);
 const dashboard=await b.open('/inbox');
 dashboard.run("assert.ok(content);assert.ok(viewer.planner);assert.equal(activePage,'inbox');assert.ok(workspace.innerHTML.includes('Mira Shah · Admin'));actions.accountSettings()");
 assert.equal(await edit(dashboard,'editPhone',{phone:data.phone,currentPassword:adminPass}),'');
 const newAdminPass=random();
 assert.equal(await edit(dashboard,'changePassword',{currentPassword:adminPass,newPassword:newAdminPass,confirmation:newAdminPass}),'');
 assert.equal((await recovery.request('studio')).status,401);
 db.exec(bootSQL);
 assert.equal((await b.request('studio')).status,200);
 assert.equal((await recovery.submit('admin',{username:data.email,key:newAdminPass})).next,'/inbox');
 db.prepare("UPDATE account_roles SET role='customer' WHERE account_id=?").bind(oldViewer.accountId).run();
 assert.equal((await b.request('studio')).status,401);
 assert.equal((await recovery.request('alerts')).status,401);
 assert.equal((await recovery.submit('admin',{username:data.email,key:newAdminPass})).last,401);
 assert.equal((await recovery.submit('signin',{username:data.username,key:newAdminPass})).next,'/customer');
 assert.equal((await recovery.request('studio')).status,403);
 assert.equal((await (await recovery.request('submissions')).json()).entries.length,1);
 assert.equal((await owner.request('studio')).status,200);
 db.prepare('DELETE FROM account_roles WHERE account_id=?').bind(oldViewer.accountId).run();
 assert.equal((await recovery.request('studio')).status,401);
 db.exec(bootSQL);
 assert.equal(db.prepare('SELECT role FROM account_roles WHERE account_id=?').bind(oldViewer.accountId).first().role,'customer');
 console.log('Passed fresh install without admins, database promotion and revocation, stable history and password changes, role checks and repeat deployment.');
 console.log('Passed all mandatory fields, duplicate email and username protection, email and username login, original accounts and recovery.');
 // New handles must use the same salt for registration, both logins and recovery.
 const sample=await profile('ui').open('/register');
 sample.run(`{
  assert.ok(workspace.innerHTML.includes('#abhiwedsdiya'));
  assert.ok(workspace.innerHTML.includes('Use my email'));
  assert.ok(workspace.innerHTML.includes('aria-describedby="usernameTip"'));
  assert.match(workspace.innerHTML,/name="username"[^>]*maxlength="160"/);
  const email={value:'',reportValidity(){return !!this.value}};
  const username={value:'example',dataset:{},focus(){},select(){}};
  const form=email.form=username.form={id:'loginForm',elements:{email,username}};
  actions.useMyEmail(null,{form});
  assert.equal(username.value,'example');
  email.value='email@example.test';
  actions.useMyEmail(null,{form});
  assert.equal(username.value,email.value);
  const input=target=>workspace.listeners.input.forEach(f=>f({target}));
  email.value='fix@example.test';input(email);
  assert.equal(username.value,email.value);
  username.value='#custom';input(username);
  email.value='later@example.test';input(email);
  assert.equal(username.value,'#custom');
 }`);
 for(const [i,username] of ['#','##two','a#b','#two words','@prefix','a@bad','a@b@c.test','#admin','support','!test','a'.repeat(65),'#'+'a'.repeat(65)].entries()){
  const blocked=profile('invalid-'+i);
  assert.equal((await blocked.request('register',{...base,username,email:'invalid@example.test'})).status,400,username);
  const attempt=await blocked.submit('register',{...data,username,email:'invalid@example.test'});
  assert.ok(attempt.err&&!attempt.recovery,username);
 }
 const longMail='x'.repeat(64)+'@'+'z'.repeat(60)+'.'+'a'.repeat(29)+'.test';
 assert.equal(longMail.length,160);
 const cases=[
  ['#AbhiWedsDiya','abhi@example.test'],['pair+one@example.test','Pair+one@Example.test'],
  ['long.email+as.a.username@example.test','invitee@example.test'],['#अभिऔरदिया','couple@example.test'],
  ['A','short@example.test'],['#'+'z'.repeat(64),'long@example.test'],[longMail,longMail],
  ['our_very.long-wedding.username.2027','regular@example.test']
 ];
 for(const [i,[username,email]] of cases.entries()){
  const p=profile('new-'+i),key=random(),fresh=profile('fresh-'+i);
  const setup=await p.submit('register',{...data,username,email,key});
  assert.equal(setup.last,201,setup.err);assert.equal(setup.recovery.length,43);
  const profileData=await getViewer(p);
  assert.equal(profileData.username,username.toLowerCase().normalize('NFC'));
  assert.equal(profileData.email,email.toLowerCase());
  assert.equal(profileData.planner,false);
  const session=await p.open('/customer');
  const displayed=session.run('accountLabel(viewer)');
  assert.equal(displayed,(username.startsWith('#')||username.includes('@')?'':'@')+profileData.username);
  if(username.toLowerCase()===email.toLowerCase())assert.equal(session.run('accountHeading()').split(displayed).length,2);
  for(const identifier of new Set([username.toUpperCase(),email.toUpperCase()])){
   const browser=profile('login-'+i);
   const result=await browser.submit('signin',{username:identifier,key});
   assert.equal(result.next,'/customer',result.err);assert.deepEqual(await getViewer(browser),profileData);
  }
  if(i<=2){
   await session.run(`(async()=>{
    plan.lines=[{name:'Chair',qty:5,fn:'Haldi',id:'goldchair',notes:'',link:'',photo:''}];
    enquiryDialog();assert.ok(content.innerHTML.includes('<strong>'+accountLabel(viewer)+'</strong>'));
    await receiveRequest(captureEnquiry({name:'Test',contact:'reply@example.test'},new Set(['Haldi'])));
   })()`);
   const received=(await (await owner.request('studio')).json()).studio.inbox;
   assert.ok(received.some(t=>t.submittedBy===displayed),displayed);
   const resetKey=random();
   const recovered=await fresh.submit('recover',{username:email,key:resetKey,recovery:setup.recovery});
   assert.equal(recovered.last,200,recovered.err);
   assert.equal((await p.request('submissions')).status,401);
   assert.equal((await p.submit('signin',{username,key:resetKey})).last,200);
   const changedKey=random();
   assert.equal(await edit(await p.open('/customer'),'changePassword',{currentPassword:resetKey,newPassword:changedKey,confirmation:changedKey}),'');
   assert.equal((await fresh.submit('signin',{username:email,key:changedKey})).last,200);
   assert.deepEqual(await getViewer(fresh),profileData);
  }
 }
 const countUsers=()=>db.prepare('SELECT count(*) n FROM customer_accounts').first().n;
 const numUsers=countUsers();
 for(const [i,[username,email]] of [
  ['#abhiwedsdiya','duplicate@example.test'],
  ['ABHI@example.test','conflict1@example.test'],
  ['conflict2',cases[2][0].toUpperCase()],
  ['PAIR+ONE@EXAMPLE.TEST','conflict3@example.test']
 ].entries()){
  const result=await profile('duplicate-'+i).submit('register',{...data,username,email});
  assert.equal(result.last,409,result.err);assert.match(result.err,/unavailable/);
  assert.equal(countUsers(),numUsers);
 }
 const simultaneous=await Promise.all([
  profile('concurrent-a').request('register',{...base,username:'winner@example.test',email:'another@example.test'}),
  profile('concurrent-b').request('register',{...base,username:'concurrent',email:'WINNER@example.test'})
 ]);
 assert.deepEqual(simultaneous.map(res=>res.status).sort(),[201,409]);
 assert.equal(countUsers(),numUsers+1);
 db.exec(bootSQL);
 assert.equal((await profile('admin-returning').submit('admin',{username:ownerLogin.email,key:ownerLogin.key})).next,'/inbox');
 console.log('Verified email shortcut, hashtags, Unicode, length boundaries, both sign-ins, reset, settings, planner labels and concurrent alias collisions.');
 console.log('Verified public registration, duplicate blocking, password sign-in, role checks, event sharing, private history, recovery and revocation.');
 console.log('Verified launcher settings, repeatable SQL and simulated health checks. No cloud calls were made.');
} finally{db.close()}
