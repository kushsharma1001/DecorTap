"use strict";
// Planner sessions use 'account'. The customer identity comes from the server,
// including when the owner uses the customer journey for review.
let viewer=null;
icons.person='<circle cx="12" cy="7.3" r="4"/><path d="M4 21v-2a6 6 0 0 1 6-6h4a6 6 0 0 1 6 6v2"/>';
function userNav(){
 $('#accountHelp p').textContent='Sign in to share selected events and see their status in My account. Drafts stay in this browser. Submitted plans are saved to your account and shared with the planner.';

 const accountButton=btn('mySubmissions',icon('person',20)+'<span>'+(viewer?'My account':'Sign in')+'</span>','planner-link','aria-label="Customer account and submissions" title="Customer account and submissions"');
 $('.userActions').insertAdjacentHTML('afterbegin',accountButton);
 $('footer .wrap').insertAdjacentHTML('beforeend',btn('mySubmissions','My submissions','')+(viewer?.planner?prBtn('studioPage','Planner dashboard','inbox',''):''));
}
function loginCustomer(){signInPage()}
function accountHeading(){
 return `<div class="buyer-heading"><div class="buyer-mark">${icon('person',22)}</div>
 <div><strong>${h(viewer.name||'Customer account')}</strong><small>${h([viewer.username?'@'+viewer.username:'',viewer.email].filter(Boolean).join(' · '))}</small></div>
 ${btn('customerLogout','Sign out','text-action')}</div>
 ${viewer.username?btn('accountSettings',icon('person',17)+' Account settings','btn outline wide account-link'):''}`;
}
const estimateLabel=(total,custom)=>custom?(total?money(total)+' + custom items':'Quote needed'):money(total);
const receiptStage=s=>stageTag(s==='New'?'Received':s);
async function mySubmissions(before=''){
 if(!viewer)return loginCustomer();
 const first=!before;
 const page=before?'?before='+encodeURIComponent(before):'';
 popup('My submissions',accountHeading()+'<p class="hint" role="status">Loading submissions…</p>','','history');
 let list;
 try{list=await api('submissions'+page)}
 catch(e){
  if(panelMode==='history')popup('My submissions',accountHeading()+hint(e.message),btn('mySubmissions','Retry','btn primary'),'history');
  return;
 }
 if(panelMode!=='history')return;
 const entries=list.entries.map(t=>prBtn('receipt',
   `<span class="pair"><b>${h(t.occasion)}</b>${receiptStage(t.stage)}</span>
   <span class="receipt-events">${t.events.map(h).join(' · ')}</span>
   <span class="pair"><small>${shortDate(t.created)} · ${countLabel(t.count,'selection')}</small>
   <strong>${estimateLabel(t.subtotal,t.custom)}</strong></span>`,t.id,'receipt-row')).join('');
 const pages=(first?'':btn('mySubmissions','Latest','text-action'))+(list.next?prBtn('mySubmissions','Older submissions',String(list.next),'text-action'):'');
 popup('My submissions',`${accountHeading()}
 ${entries?'<p class="hint">Open a submission to see each event and its estimate.</p>'+entries:
 '<div class="empty">'+icon('plan',32)+'<h3>No submissions yet</h3><p>Choose décor for an event, then share it from My plan.</p></div>'}
 <div class="pair">${pages}</div>`,
 (viewer.planner?btn('plannerInbox',icon('inbox',17)+'Planner inbox','btn outline small'):'')+btn('plan','My plan','btn primary'),'history');
}
async function openReceipt(id){
 if(!viewer)return loginCustomer();
 const {submission:t}=await api('submissions/'+encodeURIComponent(id));
 const fullEstimate=estimateLabel(ticketSum(t),t.items.some(i=>i.rate==null));
 popup('Submission details',`<div class="stack">
 <section class="receipt-head"><div class="pair"><h3>${h(t.occasion)}</h3>${receiptStage(t.stage)}</div>
 <p class="hint">${shortDate(t.created)} · ${h(t.id)}</p>
 <p class="wrapany">${h(t.client.name)} · ${h(t.client.contact)}</p>
 ${t.client.notes?hint(t.client.notes):''}</section>
 ${enquiryItems(t)}
 <div class="summary pair"><strong>Estimate</strong><strong>${fullEstimate}</strong></div>
 </div>`,btn('mySubmissions','My submissions','text-action')+btn('close','Done','btn primary'),'receipt');
}
async function plannerInbox(){
 if(!viewer?.planner)return;
 shut();setSection('inbox');await openLogin();
}
Object.assign(actions,{
 mySubmissions:safely(mySubmissions),receipt:safely(openReceipt),plannerInbox:safely(plannerInbox),
 customerLogout:safely(async()=>{
  await logout();
 })
});

// Identity fields are rendered as text. A legacy account may add a missing
// email once. The server never accepts an editable identity in settings.
function accountSettings(message=''){
 if(!viewer?.username)return;
 const details=[['Full name',viewer.name],['Email',viewer.email||'Not yet added'],['Username',viewer.username]];
 popup('Account settings',`<div class="stack">
 ${message?`<p class="account-success" role="status">${h(message)}</p>`:''}
 <section class="account-identity">
 <dl>${details.map(([label,value])=>`<div><dt>${label}</dt><dd>${h(value)}</dd></div>`).join('')}</dl>
 <p class="hint">${icon('lock',16)} Your full name, email and username are read-only once saved.</p>
 </section>
 ${viewer.email?`<div class="account-row"><div><strong>Phone number</strong><p>${h(viewer.phone)}</p></div>
 ${btn('editPhone',icon('edit',16)+' Edit','text-action','aria-label="Edit phone number"')}</div>`:
 btn('completeProfile','Add email and phone number','btn outline wide')}
 <div class="account-row"><div><strong>Password</strong><p class="hint">Use at least 12 characters.</p></div>
 ${btn('changePassword','Change password','text-action')}</div>
 <div class="account-reference">
  <div class="pair"><strong>Account ID</strong>${btn('copyAccountId',icon('copy',16)+' Copy ID','text-action')}</div>
  <code id="accountRef" dir="ltr">${h(viewer.accountId)}</code>
 </div>
 </div>`,(viewer.planner&&!workspace.hidden?'':btn('mySubmissions','My submissions','text-action'))+btn('close','Done','btn primary'),'settings');
}
function accountEditor(mode){
 if(!viewer?.username)return;
 const initial=mode==='complete-profile',password=mode==='change-password';
 if((initial&&viewer.email)||(mode==='change-phone'&&!viewer.email))return;
 const title=password?'Change password':initial?'Add contact details':'Edit phone number';
 const instructions=password?'Choose a new password for this account. Other devices will be signed out. Your recovery code will still work.':
  initial?'Add your email once to enable email sign-in. Check it carefully before saving.':
  viewer.planner?'This changes your private admin contact. Your business details on quotations stay the same.':
  'Your planner will see this number on new enquiries that use your account details. Previous submissions stay as sent.';
 popup(title,`<div class="stack">
 <p class="intro">${instructions}</p>
 ${password?'':initial?contactInputs():phoneInput(viewer.phone)}
 ${passwordInput('Current password','currentPassword')}
 ${password?passwordInput('New password','newPassword',true)+passwordInput('Confirm new password','confirmation',true):''}
 <p class="account-error" role="alert" tabindex="-1"></p></div>`,
 btn('accountSettings','Cancel','text-action')+`<button type="submit" class="btn primary">${password?'Change password':initial?'Save details':'Save number'}</button>`,
 mode,'accountEditForm');
}
Object.assign(actions,{
 accountSettings:()=>accountSettings(),
 copyAccountId:safely(async()=>{
  if(!viewer?.accountId)return;
  try{await navigator.clipboard.writeText(viewer.accountId);inform('Account ID copied')}
  catch{
   const range=document.createRange();range.selectNodeContents($('#accountRef'));
   const selection=window.getSelection();selection.removeAllRanges();selection.addRange(range);
   inform('Copy the selected account ID.');
  }
 }),
 editPhone:()=>accountEditor('change-phone'),
 changePassword:()=>accountEditor('change-password'),
 completeProfile:()=>accountEditor('complete-profile')
});
function setAccountPhone(number){
 const old=viewer.phone;
 viewer.phone=number;
 if(!old||old===number)return;
 // Keep event-specific contacts and prior submitted receipts intact.
 let changed=false;
 for(const entry of Object.values(state.plans)){
  if(typeof entry.info?.phone==='string'&&entry.info.phone.replace(/[\s().-]/g,'')===old){entry.info.phone=number;changed=true}
 }
 if(changed)persist();
}
panel.addEventListener('submit',async ev=>{
 const form=ev.target;
 if(form.id!=='accountEditForm')return;
 ev.preventDefault();
 const mode=panelMode,user=viewer;
 if(!user?.username||!['complete-profile','change-phone','change-password'].includes(mode))return;
 const button=form.querySelector('button[type="submit"]'),original=button.textContent;
 if(button.disabled)return;
 const error=form.querySelector('.account-error');
 error.textContent='';
 const fields=form.elements,currentField=fields.currentPassword;
 button.disabled=true;button.textContent='Saving…';
 try{
  const current=currentField.value,next=fields.newPassword?.value;
  if(!current)throw Error('Enter your current password.');
  const payload={};
  if(mode==='change-password'){
   checkNewPassword(next);
   if(next!==fields.confirmation.value)throw Error('The new passwords do not match.');
   if(next.normalize('NFC')===current.normalize('NFC'))throw Error('Choose a different new password.');
  }else{
   payload.phone=checkPhoneInput(fields.phone.value.trim());
   if(mode==='complete-profile'){
    payload.email=fields.email.value.trim();
    checkContactInput(payload);
   }else if(payload.phone===user.phone)throw Error('Enter a new phone number.');
  }
  const {salt}=await api('salt',{identifier:user.username});
  payload.currentProof=await deriveProof(salt,current);
  if(mode==='change-password')payload.newProof=await deriveProof(salt,next);
  if(!form.isConnected||viewer!==user)return;
  const result=await api(mode,payload);
  if(viewer!==user)return;
  if(result.email)user.email=result.email;
  if(result.phone)setAccountPhone(result.phone);
  const message=mode==='change-password'?'Password changed. Your other sessions have been signed out.':
   mode==='change-phone'?'Phone number updated.':'Contact details saved. You can now sign in with your email or username.';
  if(form.isConnected)accountSettings(message);
  else inform(message);
 }catch(err){
  if(!form.isConnected){inform(err.message);return}
  error.textContent=err.message;
  error.focus();
 }finally{
  currentField.value='';
  button.disabled=false;button.textContent=original;
 }
});
