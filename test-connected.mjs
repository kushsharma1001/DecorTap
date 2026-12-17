// Test the customer and planner front ends through their real request handlers.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import logic from './test-dom.cjs';
import {route} from './server/api.mjs';
import {random} from './server/push.mjs';
import {sqlite} from './server/sqlite.mjs';
const scripts=['catalogue','app','bridge','planner','customer','network'].map(s=>readFileSync(new URL('./dist/'+s+'.js',import.meta.url),'utf8')).join('\n');
const origin='http://127.0.0.1:8765',env={DB:sqlite(),APP_ORIGIN:origin,AUTH_PEPPER:random()};
const email='planner@example.test',key=random();
function profile(){
 let sid='',next='';
 const pending=[];
 const fetch=async(url,opts={})=>{
  if(url==='/catalogue.template')return new Response(readFileSync(new URL('./dist/catalogue.template',import.meta.url)));
  const req=new Request(origin+url,{...opts,headers:{...opts.headers,Origin:origin,Cookie:sid}});
  const result=await route(req,env,{waitUntil(p){pending.push(p)}});
  await Promise.all(pending.splice(0));
  const cookie=result.headers.get('Set-Cookie');if(cookie)sid=cookie.split(';')[0];
  return result;
 };
 return async(hash='',form={})=>{
  const location={hash,pathname:'/',protocol:'http:',hostname:'127.0.0.1',replace(p){next=p}};
  const user=logic.setup(scripts,false,{location,fetch,crypto,form,TextEncoder});
  user.run('window.location=location');
  await user.ready;return user;
 };
}
async function signIn(open,role,email,key){
 const session=await open(role==='planner'?'#planner':'#home',{role,email,username:email,key});
 await session.run(`(async()=>{
  assert.ok(workspace.innerHTML.includes('loginForm'));
  assert.equal(pendingRole,form.role);
  if(form.role==='customer')actions.accessMode('invite');
  const target={id:'loginForm',fields:form,querySelector(){return {}},elements:{key:{value:form.key}}};
  for(const cb of workspace.listeners.submit)await cb({preventDefault(){},target});
  assert.equal(target.elements.key.value,'');
 })()`);
 const next=await open(role==='planner'?'#inbox':'#home');
 next.run("assert.ok(viewer);assert.ok(viewer.email)");
 return next;
}
try{
 const p=profile(),a=profile(),b=profile();
 const setup=await p();
 const proof=await setup.run("passwordProof('test_planner',"+JSON.stringify(key)+")");
 await setup.run("api('register',"+JSON.stringify({username:'test_planner',name:'Test Planner',email,phone:'+919888877777',proof})+")");
 const idOfPlanner=(await setup.run("api('catalogue')")).viewer.accountId;
 env.DB.prepare("UPDATE account_roles SET role='admin' WHERE account_id=?").bind(idOfPlanner).run();
 const planner=await signIn(p,'planner',email,key);
 planner.run("assert.equal(activePage,'inbox');assert.ok(account);actions.customerAccounts();assert.ok(content.innerHTML.includes('Customer email'))");
 const aliceKey=await planner.run(`(async()=>{
  const target={id:'accessForm',fields:{email:'a@example.test',mode:'add'},querySelector(){return {}}};
  for(const cb of panel.listeners.submit)await cb({preventDefault(){},target});
  assert.equal(panelMode,'accountCreated');
  const key=content.innerHTML.match(/dtc_[a-zA-Z0-9_-]{43}/)[0];shut();
  await saveProduct({...lookup.goldchair,price:175});
  return key;
 })()`);
 const bobKey=(await planner.run("api('customers',{email:'b@example.test',mode:'add'})")).key;
 const alice=await signIn(a,'customer','a@example.test',aliceKey);
 const bob=await signIn(b,'customer','b@example.test',bobKey);
 const id=await alice.run(`(async()=>{
  assert.equal(account,null);assert.equal(lookup.goldchair.price,175);
  plan.lines=['Haldi','Shaadi','Sangeet'].map(fn=>({name:'Chair',qty:10,fn,id:'goldchair',notes:'Ivory',link:'',photo:''}));
  plan.functions.Haldi={date:'2028-01-02',venue:'Garden'};
  plan.functions.Shaadi={date:'2028-01-03',venue:'Courtyard'};
  persist();enquiryDialog();
  const target={id:'requestForm',fields:{name:'Sample couple',contact:'a@example.test',city:'Jaipur',sendEvent:['Haldi','Shaadi']},querySelector(){return {}}};
  for(const cb of panel.listeners.submit)await cb({target,preventDefault(){}});
  assert.equal(panelMode,'received');assert.equal(pendingEnquiry.items.length,2);assert.equal(plan.lines.length,3);
  return pendingEnquiry.id;
 })()`);
 await bob.run("assert.rejects(api('studio'),/Planner/)");
 const other=await b('#submissions');
 other.run("assert.ok(content.innerHTML.includes('No submissions yet'));assert.equal(plan.lines.length,0)");
 await assert.rejects(bob.run("api('submissions/"+id+"')"),/unavailable/);
 await planner.run(`(async()=>{
  await pollAlerts();assert.equal(unread.length,1);assert.equal(studio.inbox.length,1);
  const entry=studio.inbox[0];assert.equal(entry.client.name,'Sample couple');assert.equal(ticketSum(entry),3500);
  assert.equal(entry.submittedBy,'a@example.test');
  openTicket(entry.id);assert.ok($('#deskPage').innerHTML.includes('Garden'));assert.ok(!$('#deskPage').innerHTML.includes('Sangeet'));
  await updateTicket({fields:{stage:'In discussion',internal:'INTERNAL_MESSAGE'}});
  const quote=newQuotation(entry);quote.stage='Ready';await saveQuotation(quote);
  assert.equal(studio.inbox[0].stage,'Quoted');assert.equal(studio.quotes.length,1);
  await markRead();assert.equal(unread.length,0);
 })()`);
 const receipt=await a('#submissions');receipt.run("assert.ok(content.innerHTML.includes('Quoted'));assert.ok(!content.innerHTML.includes('INTERNAL_MESSAGE'))");
 const html=await planner.run("onlineExport(studio.changes)");
 assert.ok(!html.includes('INTERNAL_MESSAGE')&&!html.includes('Sample couple')&&!html.includes('dtc_'));
 const exported=logic.setup(logic.extract(html),true);
 exported.run("assert.equal(lookup.goldchair.price,175);assert.equal(customerCopy,true);assert.equal(typeof studio,'undefined')");
 await alice.run('logout()');const loggedOut=await a();
 loggedOut.run("assert.ok(workspace.innerHTML.includes('loginForm'));assert.equal(viewer,null)");
 await planner.run('logout()');
 console.log('Passed separate sign-ins, planner-created account, event selection, inbox and alert, customer isolation, quote status, private export and logout.');
}finally{env.DB.close()}
