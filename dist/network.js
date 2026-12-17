"use strict";
let account=null,unread=[],lastAlert=0,polling=false,subscription=null,expiresTimer,requestPending=false;
const isStoredPhoto=v=>typeof v==='string'&&/^\/api\/photo\/[a-zA-Z0-9_-]{43}$/.test(v);
icons.bell='<path d="M5 10a7 7 0 0 1 14 0v4l2 4H3l2-4zm5 11h4M12 3V1"/>';
icons.signOut='<path d="M10 3H4v18h6m-1-9h12m-5-5 5 5-5 5"/>';
icons.lock='<rect x="4" y="10" width="16" height="12" rx="3"/><path d="M7 10V7a5 5 0 0 1 10 0v3m-5 5v3"/>';
function setSection(name){
 if(location.hash==='#'+name&&location.pathname==='/')return;
 if(location.protocol==='file:')location.hash=name;
 else history.replaceState(null,'','/#'+name);
}
async function api(path,body){
 const options={credentials:'same-origin',cache:'no-store',redirect:'error'};
 if(body!==undefined)Object.assign(options,{method:'POST',body:JSON.stringify(body),headers:{'Content-Type':'application/json','X-Decor-Tap':'1'}});
 if(typeof viewer!=='undefined'&&viewer)options.headers={...options.headers,'X-Decor-Account':viewer.key};
 let res;
 try{res=await fetch('/api/'+path,options)}catch{throw Error('Could not reach Decor Tap. Check that the app is running and try again.')}
 const data=await res.json().catch(()=>null);
 if(res.status===401&&!['login','signin','planner-signin','recover','register','salt'].includes(path))window.location.replace('/');
 if(!res.ok||!data)throw Error(data?.error||'Could not load the requested information.');
 return data;
}
function cleanPlanner(){
 clearTimeout(expiresTimer);
 account=null;studio=freshStudio();unread=[];lastAlert=0;draft=null;selectedQuote='';selectedTicket=null;editingProduct=null;quoteDirty=false;
 for(const page of Object.keys(filterState))resetDeskSearch(page);
 $('#printable').innerHTML='';workspace.innerHTML='';shut();
}
function lockWorkspace(message=''){
 cleanPlanner();signInPage(message);
}
let pendingRole=['#inbox','#planner'].includes(location.hash)||['/inbox','/planner'].includes(location.pathname)?'planner':'customer';
let routeMode=location.pathname==='/register'||location.hash==='#register'?'register':'signin';
let recoveryToSave=null;
function accountInput(label,name,placeholder,type,limit,attrs,value=''){
 return field(label,name,value,placeholder,type,'required '+attrs).replace('maxlength="140"','maxlength="'+limit+'"');
}
function phoneInput(value=''){
 return accountInput('Phone number','phone','e.g. +91 98765 43210','tel',32,'autocomplete="tel" inputmode="tel" minlength="7"',value);
}
function contactInputs(){
 return accountInput('Email','email','you@example.com','email',160,'autocomplete="email" autocapitalize="none" spellcheck="false"')+phoneInput();
}
function checkPhoneInput(value){
 const phone=(value||'').replace(/[\s().-]/g,'');
 if(!/^\+?[0-9]{7,15}$/.test(phone)||!/[1-9]/.test(phone))throw Error('Enter a valid phone number with 7 to 15 digits.');
 return phone;
}
function checkContactInput(values){
 if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(values.email||''))throw Error('Enter a valid email address.');
 checkPhoneInput(values.phone);
}
function checkNewPassword(value){
 if(value.length<12||value.length>128||!value.trim())throw Error('Use 12 to 128 characters for your password.');
}
function passwordInput(label,name,newPassword=false,placeholder='Your password'){
 const purpose=newPassword?'new-password':'current-password';
 return `<div class="pw-field">
 ${accountInput(label,name,newPassword?'At least 12 characters':placeholder,'password',128,`autocomplete="${purpose}" minlength="${newPassword?12:1}"`)}
 ${btn('revealPassword','Show','text-action','aria-pressed="false" aria-label="Show '+h(label.toLowerCase())+'"')}</div>`;
}

function signInPage(message=''){
 hideStore(true);shut();document.title='Decor Tap · Account';
 workspace.classList.add('auth-page');
 const planner=pendingRole==='planner',create=routeMode==='register',reset=routeMode==='recover',invited=routeMode==='invite';
 const disabled=location.protocol==='file:';
 const title=planner?'Admin sign-in':create?'Create your account':reset?'Reset password':invited?'Private invitation':'Welcome back';
 const username=`<div class="field username-field">
  <div class="username-label"><label for="signupUsername">Username</label>
   ${btn('useMyEmail','Use my email','text-action','aria-controls="signupUsername"')}</div>
  <input id="signupUsername" name="username" type="text" required maxlength="160" placeholder="A name, hashtag or email" autocomplete="username" autocapitalize="none" autocorrect="off" spellcheck="false" aria-describedby="usernameTip">
 </div>
 <p id="usernameTip" class="hint">Try a wedding hashtag like <strong>#abhiwedsdiya</strong>. Your planner will see your username with each enquiry.</p>`;
 const identifier=accountInput('Email or username','username','Enter your email or username','text',160,'autocomplete="username" autocapitalize="none" spellcheck="false"');
 const email=accountInput('Email','email','you@example.com','email',160,'autocomplete="username" autocapitalize="none" spellcheck="false"');
 const modeButton=(id,title)=>prBtn('accessMode',title,id,'text-action');
 const fullName=accountInput('Full name','name','Your full name','text',100,'autocomplete="name" minlength="2"');
 const secret=invited?'Sign-in key':reset?'New password':'Password';
 workspace.innerHTML=`<div class="auth-shell${create?' signup-shell':''}">
 <div class="auth-picture"><img src="${pic(originProducts.get('blush'))}" alt="A rose-covered mandap overlooking the lake"><div class="auth-emblem"><span class="brand">${bootLogo}</span></div></div>
 <div class="auth-body"><div class="auth-content">
 <h1>${title}</h1>
 ${disabled?hint('Please use the hosted website or open Start Decor Tap from the extracted folder.'):
 `<p>${planner?'Manage your catalogue, enquiries and quotations.':create?'All five fields are required. Sign in with your email or username.':reset?'Use the recovery code you saved when you registered.':invited?'Use the email and private key provided by your planner.':'Plan each celebration and check your submissions.'}</p>
 ${planner||create||reset||invited?'':`<div class="new-account"><span>New to Decor Tap?</span>${modeButton('register','Create account')}</div>`}
 <form id="loginForm" method="post" class="stack">
 ${create?fullName+contactInputs()+username:invited?email:identifier}
 ${reset?field('Recovery code','recovery','','Paste your code','password','required autocomplete="off" spellcheck="false"'):''}
 ${passwordInput(secret,'key',create||reset,invited?'Private key':'Your password')}
 <p id="loginError" role="alert">${h(message)}</p>
 <button class="btn primary wide" type="submit">${create?'Create account':reset?'Reset password':'Sign in'}</button>
 </form>
 <div class="access-links">
 ${planner?modeButton('signin','Customer sign-in'):create||reset||invited?modeButton('signin','Back to sign-in'):modeButton('recover','Forgot password?')+modeButton('planner','Planner sign-in')}
 </div>
 ${planner?modeButton('recover','Forgot password?'):create||reset||invited?'':modeButton('invite','Have a private invitation?')}
 `}
 </div></div></div>`;
 window.scrollTo(0,0);
}
let isSigningIn=false;
actions.accessMode=mode=>{
 if(isSigningIn)return;
 pendingRole=mode==='planner'?'planner':'customer';
 routeMode=mode==='planner'?'signin':mode;
 history.replaceState(null,'',mode==='register'?'/register':pendingRole==='planner'?'/planner':'/');
 signInPage();
};
actions.useMyEmail=(_,button)=>{
 if(isSigningIn)return;
 const {email,username}=button.form.elements;
 if(!email.reportValidity())return;
 username.value=email.value.trim();
 username.dataset.linked='yes';
 $('#loginError').textContent='';
 username.focus();
 username.select();
};
// Keep a copied email up to date until the customer types a custom username.
workspace.addEventListener('input',({target})=>{
 if(routeMode!=='register'||target.form?.id!=='loginForm')return;
 const {email,username}=target.form.elements;
 if(target===username)delete username.dataset.linked;
 if(target===email&&username.dataset.linked)username.value=email.value.trim();
});
actions.revealPassword=(_,button)=>{
 const el=button.closest('.pw-field').querySelector('input'),visible=el.type==='password';
 el.type=visible?'text':'password';button.textContent=visible?'Hide':'Show';button.setAttribute('aria-pressed',String(visible));
 button.setAttribute('aria-label',button.textContent+' '+el.closest('label').textContent.trim().toLowerCase());
};
async function passwordProof(username,password){
 const {salt}=await api('salt',{identifier:username});
 return deriveProof(salt,password);
}
async function deriveProof(salt,password){
 if(!crypto.subtle)throw Error('Secure browser access is required. Use the HTTPS site.');
 const enc=new TextEncoder();
 const material=await crypto.subtle.importKey('raw',enc.encode(password.normalize('NFC')),'PBKDF2',false,['deriveBits']);
 const bytes=await crypto.subtle.deriveBits({name:'PBKDF2',salt:enc.encode(salt),hash:'SHA-256',iterations:600000},material,256);
 return Array.from(new Uint8Array(bytes),n=>n.toString(16).padStart(2,'0')).join('');
}
function showRecovery(username,code){
 recoveryToSave={username,code};
 const area=$('.auth-content');
 area.innerHTML=`<h1>Save your recovery code</h1>
 <p>Keep this code in a safe place. You will need it to reset the password for <b>${h(username)}</b>. This code is shown once.</p>
 <label class="field">Recovery code<textarea id="newKey" readonly rows="2" spellcheck="false">${h(code)}</textarea></label>
 <div class="access-links">${btn('copyKey','Copy code','btn outline small')+btn('recoveryFile','Save as file','btn outline small')}</div>
 ${btn('enterCatalogue','Continue to catalogue','btn primary wide')}`;
}
actions.recoveryFile=()=>{
 if(recoveryToSave)downloadFile('Decor-Tap-Recovery.txt','text/plain','Decor Tap account\n'+location.origin+'\nUsername: '+recoveryToSave.username+'\nRecovery code: '+recoveryToSave.code+'\nKeep this private. A reset replaces this code.\n');
};
actions.enterCatalogue=()=>{recoveryToSave=null;window.location.replace('/customer')};
workspace.addEventListener('submit',async ev=>{
 const form=ev.target;
 if(form.id!=='loginForm')return;
 ev.preventDefault();
 if(isSigningIn)return;
 const button=form.querySelector('[type="submit"]'),original=button.textContent;
 button.disabled=true;isSigningIn=true;button.textContent='Please wait…';
 try{
  const values=formObject(form);
  let result;
  if(routeMode==='invite'){
   result=await api('login',{email:values.email,key:values.key,role:pendingRole});
  }else{
   const password=form.elements.key.value;
   if(routeMode!=='signin')checkNewPassword(password);
   if(routeMode==='register'){
    if(!values.name||values.name.length<2||!/\p{L}/u.test(values.name))throw Error('Enter your full name.');
    checkContactInput(values);
   }
   const username=(values.username||'').toLowerCase().normalize('NFC');
   if(routeMode==='register'){
    if(username.includes('@')){
     if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(username))throw Error('Enter a complete email address or try a hashtag like #abhiwedsdiya.');
    }else{
     const word=username.replace(/^#/,'');
     if(!/^[\p{L}\p{N}][\p{L}\p{N}\p{M}._-]*$/u.test(word))throw Error('Try a name, a hashtag like #abhiwedsdiya or your email. Leave out spaces.');
     if([...word].length>64)throw Error('Use up to 64 characters after the optional #, or use your email.');
    }
   }
   const proof=await passwordProof(username,password);
   result=await api(pendingRole==='planner'?'planner-signin':routeMode,routeMode==='register'
    ?{username,proof,name:values.name,email:values.email,phone:values.phone}
    :{identifier:username,proof,recovery:values.recovery});
  }
  form.elements.key.value='';
  if(result.recovery){showRecovery(result.username,result.recovery);return}
  // An explicit reload also handles a sign-in from a URL differing only in its fragment.
  const destination=result.planner?'/inbox':'/customer';
  window.location.replace(destination);
 }catch(error){
  $('#loginError').textContent=error.message;
  if(routeMode!=='register')form.elements.key.value='';
 }finally{
  isSigningIn=false;button.disabled=false;button.textContent=original;
 }
});
function customerAccountForm(){
 popup('Private invitations',`<div class="stack">
 <p class="intro">Customers can register on the website. To issue a separate private invitation, enter an email here. These actions apply only to invited accounts.</p>
 ${field('Customer email','email','','customer@example.com','email','required autocomplete="off"').replace('maxlength="140"','maxlength="160"')}
 ${inputSelect('Action','mode',[['Create account','add'],['Replace key','rotate'],['Disable access','disable']],'add')}
 ${hint('Replacing the key or disabling access ends all sessions for this customer. Existing enquiries stay in your inbox.')}
 </div>`,btn('close','Cancel','text-action')+'<button class="btn primary" type="submit">Continue</button>','access','accessForm');
}
actions.customerAccounts=customerAccountForm;
panel.addEventListener('submit',async e=>{
 const form=e.target;
 if(form.id!=='accessForm')return;
 e.preventDefault();
 const data=formObject(form);
 if(data.mode!=='add'&&!window.confirm((data.mode==='rotate'?'Replace the sign-in key for ':'Disable access for ')+data.email+'?'))return;
 const button=form.querySelector('button[type="submit"]');button.disabled=true;
 try{
  const {key,email}=await api('customers',data);
  popup(key?'Customer key':'Access disabled',`<div class="stack"><strong class="wrapany">${h(email)}</strong>
   ${key?`<p class="intro">Save this private key now. It is shown only once. No email has been sent.</p>
   <label class="field">Sign-in key<textarea readonly rows="2" id="newKey" spellcheck="false">${h(key)}</textarea></label>
   ${btn('copyKey','Copy key','btn outline')}
   ${hint(location.hostname==='127.0.0.1'?'For a local test, open a private window on this computer and sign in as Customer.':'Share the customer sign-in page and key through a private channel.')}`:hint('The customer can no longer sign in. Their submissions are preserved.')}</div>`,
   btn('close','Done','btn primary'),'accountCreated');
 }catch(error){button.disabled=false;inform(error.message)}
});
actions.copyKey=safely(async()=>{
 const field=$('#newKey');field.select();
 try{await navigator.clipboard.writeText(field.value);inform('Key copied')}catch{inform('Use your keyboard to copy the selected key.')}
});

function sessionBar(){
 workspace.classList.remove('auth-page');
 return `<div class="session-line">
 ${viewer?.planner&&viewer.username?
 btn('accountSettings',icon('person',17)+'<span>'+h(viewer.name)+' · Admin</span>'+icon('edit',15),'who text-action','aria-label="Admin account settings" title="Account settings"'):
 `<div class="who">${icon('lock',16)}<span>${demoMode?'Demo · temporary sample data':h(account?.email)}</span></div>`}
 <div class="session-actions">${btn('alerts',icon('bell',19)+'<span>Alerts</span><b id="unreadCount">'+(unread.length||'')+'</b>','btn outline small','aria-label="Enquiry notifications"')}
 ${btn('logout',icon('signOut',18)+(demoMode?'Exit demo':'Sign out'),'text-action')}</div></div>
 <div id="syncIssue" role="status" hidden></div>`;
}
function studioDiff(before,after){
 const result=[];
 for(const bucket of ['changes','quotes','inbox']){
  if(before[bucket]===after[bucket])continue;
  const old=new Map(before[bucket].map(r=>[r.id,r]));
  for(const doc of after[bucket]){
   const prev=old.get(doc.id);
   if(doc!==prev&&(!prev||JSON.stringify(doc)!==JSON.stringify(prev)))result.push({bucket,id:doc.id,doc,create:!prev});
   old.delete(doc.id);
  }
  for(const id of old.keys())result.push({bucket,id,remove:true});
 }
 if(before.profile!==after.profile)result.push({bucket:'profile',id:'profile',doc:after.profile});
 return result;
}
async function storeShared(next){
 if(!account)throw Error('Please sign in.');
 const ops=studioDiff(studio,next);
 if(!ops.length){next.rev=studio.rev;return}
 const result=await api('commit',{rev:studio.rev,ops});
 if(!account)throw Error('Session ended.');
 next.rev=result.rev;
 for(const entry of result.saved){
  if(entry.bucket==='profile')next.profile=entry.doc;
  else next[entry.bucket]=next[entry.bucket].map(x=>x.id===entry.id?entry.doc:x);
 }
}
async function receiveRequest(enq){
 if(requestPending)throw Error('Your submission is already in progress.');
 requestPending=true;
 try{
  if(!demoMode){await api('enquiries',enq);if(account)await pollAlerts().catch(()=>{});return}
  await addLocalEnquiry(enq);
  unread.unshift({seq:++lastAlert,ticket:enq.id,created:Date.now()});
 }finally{requestPending=false}
}
function startSession(result){
 account={email:result.email,expires:result.expires};
 studio=result.studio;
 enterShop(studio.changes);
 clearTimeout(expiresTimer);
 expiresTimer=setTimeout(()=>window.location.reload(),Math.max(0,result.expires-Date.now()));
}
async function openLogin(){
 if(location.protocol==='file:'){signInPage();return}
 const target=location.hash==='#inbox'||location.pathname==='/inbox'?'inbox':'products';
 try{
  const result=await api('studio');
  startSession(result);showStudio(target);
  pollAlerts().catch(()=>{});checkSubscription().catch(()=>{});
 }catch(err){signInPage(err.message.startsWith('Sign in')?'':err.message)}
}
async function logout(){
 if(!leaveEditor())return;
 if(!demoMode){
  await api('logout',{endpoint:subscription?.endpoint||''});
  try{localStorage.removeItem('dt-device-user')}catch{}
  try{await subscription?.unsubscribe()}catch{}
  subscription=null;
 }
 cleanPlanner();viewer=null;window.location.replace('/');
}
function refreshAlertsBadge(){
 if($('#unreadCount'))$('#unreadCount').textContent=unread.length===30?'30+':unread.length||'';
 const inboxBtn=$('.rail-link[data-id="inbox"]');
 if(inboxBtn)inboxBtn.innerHTML=icon('inbox',21)+'Enquiries'+(newCount()?`<span class="rail-count">${newCount()}</span>`:'');
}
function syncIssue(message){
 const el=$('#syncIssue');
 if(el){el.hidden=!message;el.textContent=message}
}
async function pollAlerts(){
 if(!account||demoMode||polling||saving||document.hidden)return;
 polling=true;
 try{
  const a=await api('alerts');if(!account)return;
  const latest=a.unread[0]?.seq||0;
  const fresh=latest>lastAlert;
  unread=a.unread;
  const changed=studio.rev!==a.rev;
  const incoming=unread.some(n=>!findTicket(n.ticket));
  const busy=quoteDirty||panel.open||!!$('#ticketStatus')||!!$('#profileForm')||!!$('#quotationForm');
  if((changed||incoming)&&!saving){
   const old=studio.rev;
   const data=await api('studio');
   if(saving||!account||old!==studio.rev)return;
   if(!changed&&!data.studio.inbox.some(e=>unread.some(n=>e.id===n.ticket)))return;
   if(busy&&data.studio.rev!==old){
    syncIssue('The shared workspace changed. Finish reviewing your edits, then refresh before saving.');
   }else{
    studio=data.studio;applyCatalogue(studio.changes);
    if(!busy&&!workspace.hidden&&$('#tableBody')){const y=window.scrollY;showStudio(activePage);window.scrollTo(0,y)}
   }
  }
  if(!changed)syncIssue('');
  refreshAlertsBadge();
  if(fresh&&!workspace.hidden)inform(unread.length===1?'New customer enquiry received':unread.length+' unread enquiries');
  lastAlert=Math.max(lastAlert,latest);
 }catch(err){if(account)syncIssue('Updates paused. Decor Tap will reconnect automatically.')}
 finally{polling=false}
}
function showAlerts(){
 const list=unread.map(n=>{
  const t=findTicket(n.ticket);
  return prBtn('viewNotice',`<span><b>${h(t?.client.name||'New enquiry')}</b><small>${h(t?.occasion||'Customer request')} · ${new Date(n.created).toLocaleString('en-IN',{dateStyle:'medium',timeStyle:'short'})}</small></span>${icon('inbox',20)}`,n.ticket,'notice-row');
 }).join('');
 const supports='serviceWorker' in navigator&&'PushManager' in window&&'Notification' in window;
 popup('Enquiry alerts',`<div class="stack"><p class="intro">New enquiries appear here automatically. Your read status is personal to your account.</p>
 <section class="alert-box"><b>Browser notifications</b>
 ${hint(demoMode?'Available after you sign in to the full app.':!supports?'This browser supports dashboard alerts only.':subscription?'Enabled on this device. Alerts contain no customer details.':'Receive a notification when a new enquiry arrives, even with the dashboard tab closed. Your browser may need to stay running.')}
 ${!demoMode&&supports?btn('togglePush',subscription?'Turn off on this device':'Enable on this device','btn outline small'):''}</section>
 <div class="pair"><b>Unread</b>${unread.length?btn('readAlerts','Mark all read','text-action'):''}</div>
 <div>${list||hint('You’re all caught up.')}</div></div>`,btn('allEnquiries','View enquiries','btn primary wide'),'alerts');
}
async function markRead(){
 if(!unread.length)return;
 if(!demoMode)await api('read',{through:unread[0].seq});
 unread=[];refreshAlertsBadge();showAlerts();
}
async function checkSubscription(){
 if(!('serviceWorker' in navigator)||!('PushManager' in window)||demoMode||!account)return;
 const reg=await navigator.serviceWorker.getRegistration('/');
 const existing=reg&&await reg.pushManager.getSubscription();
 if(existing&&localStorage.getItem('dt-device-user')===viewer.key){
  subscription=existing;
  await api('subscription',{endpoint:subscription.endpoint});
 }
}
async function togglePush(){
 if(demoMode||!account)return;
 if(subscription){
  await api('subscription',{endpoint:subscription.endpoint,remove:true});
  await subscription.unsubscribe();subscription=null;localStorage.removeItem('dt-device-user');
 }else{
  if(await Notification.requestPermission()!=='granted')throw Error('Permission declined. Dashboard alerts remain on.');
  await navigator.serviceWorker.register('/sw.js');
  const reg=await Promise.race([navigator.serviceWorker.ready,new Promise((_,reject)=>setTimeout(()=>reject(Error('Browser notifications are unavailable. Dashboard alerts remain on.')),10000))]);
  const {key}=await api('push-key');
  const bytes=Uint8Array.from(atob(key.replaceAll('-','+').replaceAll('_','/')+'='.repeat((4-key.length%4)%4)),c=>c.charCodeAt(0));
  const old=await reg.pushManager.getSubscription();if(old)await old.unsubscribe();
  const sub=await reg.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:bytes});
  try{await api('subscription',{endpoint:sub.endpoint})}catch(err){await sub.unsubscribe();throw err}
  subscription=sub;localStorage.setItem('dt-device-user',viewer.key);
 }
 showAlerts();
}
async function getText(url){
 const res=await fetch(url);if(!res.ok)throw Error('Unable to load the offline catalogue assets.');return res.text();
}
async function photoData(url){
 const res=await fetch(url);if(!res.ok)throw Error('A catalogue image is unavailable.');
 const blob=await res.blob();
 return new Promise((ok,no)=>{const rd=new FileReader();rd.onload=()=>ok(rd.result);rd.onerror=no;rd.readAsDataURL(blob)});
}
async function onlineExport(changes){
 const template=await getText('/catalogue.template');
 const safe=JSON.stringify(changes).replaceAll('<','\\u003c');
 return template.replace('/*CATALOGUE_CHANGES*/[]',()=>safe).replace('decor-portable-session','decor-'+uid());
}
Object.assign(actions,{
 logout:safely(logout),alerts:showAlerts,togglePush:safely(togglePush),readAlerts:safely(markRead),
 allEnquiries(){resetDeskSearch('inbox');showStudio('inbox')},
 viewNotice:safely(async id=>{
  if(!leaveEditor())return;
  if(!demoMode){const result=await api('studio');studio=result.studio;applyCatalogue(studio.changes)}
  if(!findTicket(id)){shut();inform('This enquiry is no longer available.');return}
  openTicket(id);
 })
});
async function boot(){
 document.body.append(workspace);
 if(location.protocol==='file:'){signInPage();return}
 const target=['/inbox','/planner','/submissions'].includes(location.pathname)?location.pathname.slice(1):location.hash.slice(1);
 try{
  const response=await api('catalogue');
  viewer=response.viewer;
  if(!viewer){signInPage();return}
  useAccountStorage(viewer.key);
  userNav();enterShop(response.changes);hideStore(false);
 }catch{
  workspace.hidden=true;$('.hero-copy button').disabled=true;$('#grid').innerHTML='<div class="empty">The catalogue is unavailable. Refresh to try again.</div>';$('#heroView').hidden=true;inform('Could not connect to the database.');return;
 }
 if(target==='planner'||target==='inbox'){
  if(!viewer)signInPage();
  else if(!viewer.planner)popup('Planner access',hint('You are signed in as a customer. Only the planner can see all enquiries.'),btn('mySubmissions','My submissions','btn primary'),'customer');
  else{setSection(target);await openLogin()}
 }else if(target==='submissions'){setSection('home');await mySubmissions()}
 setInterval(pollAlerts,20000);
 document.addEventListener('visibilitychange',()=>{if(!document.hidden)pollAlerts()});
 window.addEventListener('pageshow',ev=>{if(ev.persisted)location.reload()});
}
boot().catch(()=>{signInPage('Unable to start the app. Please reload.')}).finally(()=>document.body.classList.remove('connecting'));

