"use strict";
// Shared catalogue and enquiry format. The exported customer copy ends at this file.
const customerCopy=typeof catalogueOnly!=='undefined';
const originProducts=new Map(products.map(d=>[d.id,{...d}]));
const originalPics=new Set(products.map(d=>d.id));
const downloadFile=(filename,mime,data)=>{
 const link=document.createElement('a'),url=URL.createObjectURL(new Blob([data],{type:mime}));
 link.href=url; link.download=filename;
 (panel.open?panel:document.body).append(link);link.click();link.remove();
 setTimeout(()=>URL.revokeObjectURL(url),30000);
};
function applyCatalogue(changes){
 for(const old of products)delete lookup[old.id];
 products.splice(0,products.length,...Array.from(originProducts.values(),d=>({...d})));
 for(const d of products)lookup[d.id]=d;
 for(const change of changes){
  let d=lookup[change.id];
  if(!d){d={};products.unshift(d);lookup[change.id]=d}
  Object.assign(d,change);
 }
 collections.forEach((set,index)=>{
  const [name,...ids]=sets[index],parts=ids.map(id=>lookup[id]),main=parts[0];
  Object.assign(set,{...main,id:'set-'+main.id,name,image:main.id,photo:main.photo||'',hidden:!!main.hidden,scope:main.scope||null,
   description:main.description+' Choose which products to include below.',unit:'collection',parts,
   price:parts.reduce((sum,p)=>sum+p.price,0)});
 });
}
function reconcilePlans(){
 for(const [o,p] of Object.entries(state.plans)){
  p.saved=p.saved.filter(id=>lookup[id]&&available(lookup[id],o));
  for(const line of p.lines){
   if(line.id==='custom')continue;
   const d=lookup[line.id];
   if(d&&available(d,o)){line.name=d.name;continue}
   line.id='custom';line.notes=[line.notes,'This selection is no longer in the catalogue. Please confirm availability.'].filter(Boolean).join('\n');
  }
 }
}
function enterShop(changes){
 applyCatalogue(changes);
 reconcilePlans();header();reset();
}
const isPhoto=value=>typeof value==='string'&&value.length<2600000&&/^data:image\/jpeg;base64,[A-Za-z0-9+/]+=*$/.test(value);
const token=()=>typeof crypto!=='undefined'&&crypto.randomUUID?crypto.randomUUID().replaceAll('-','').toUpperCase():uid().toUpperCase();
const tidy=(x,n=150)=>typeof x==='string'?x.trim().slice(0,n):'';
function captureEnquiry(client,chosen=null){
 const include=name=>!chosen||chosen.has(name);
 const now=new Date().toISOString();
 return {format:'decor-tap-enquiry-1',id:'EN-'+token(),created:now,occasion,
  client:{name:client.name,contact:client.contact,city:client.city,budget:client.budget||'',notes:client.notes||''},
  events:groups().filter(g=>g.entries.length&&include(g.f)).map(g=>({name:g.f,details:g.details,date:g.meta.date||'',venue:g.meta.venue||''})),
  items:plan.lines.filter(l=>include(l.fn)).map(l=>{
   const d=lookup[l.id];
   return {name:l.name,product:l.id,fn:l.fn,qty:l.qty,rate:d?d.price:null,unit:d?.unit||'item',
    detail:specifics(l).join('\n'),photo:l.photo||''};
  })};
}
const readyGroups=()=>groups().filter(g=>g.entries.length);
const requestButton=()=>btn('requestQuote',icon('plan',18)+(customerCopy?'Prepare enquiry file':'Share with planner'),'btn primary');
let pendingEnquiry,attempt;
function groupPicker(){
 return `<fieldset class="send-events"><legend>Events to share</legend>
 ${readyGroups().map(g=>`<label class="send-row">
 <input type="checkbox" name="sendEvent" value="${h(g.f)}" checked>
 <span><strong>${h(g.f)}</strong><small>${[dateText(g.meta.date),g.meta.venue,g.entries.length+' selection'+(g.entries.length===1?'':'s')].filter(Boolean).map(h).join(' · ')}</small></span>
 <strong>${g.entries.some(l=>l.id==='custom')?(g.subtotal?money(g.subtotal)+' + custom':'Quote needed'):money(g.subtotal)}</strong></label>`).join('')}
 </fieldset>`;
}
function selectionSummary(selection){
 const picks=readyGroups().filter(g=>selection.has(g.f));
 const custom=picks.some(g=>g.entries.some(l=>l.id==='custom'));
 const count=picks.reduce((n,g)=>n+g.entries.length,0);
 const n=picks.length,total=picks.reduce((sum,g)=>sum+g.subtotal,0);
 if(!n)return 'Select at least one event to continue.';
 return `<div class="pair"><strong>${n} event${n===1?'':'s'} · ${count} selection${count===1?'':'s'}</strong><strong>${custom?(total?money(total)+' + custom':'Quote needed'):money(total)}</strong></div>`;
}
function updateSelection(form){
 const names=new Set(new FormData(form).getAll('sendEvent'));
 $('#selectionSummary').innerHTML=selectionSummary(names);
 form.querySelector('button[type="submit"]').disabled=!names.size;
}
panel.addEventListener('change',e=>{
 if(e.target.name==='sendEvent'&&e.target.form?.id==='requestForm')updateSelection(e.target.form);
});
function accountLabel({username,email}){
 if(!username)return email;
 return username.startsWith('#')||username.includes('@')?username:'@'+username;
}
function enquiryDialog(){
 const i=plan.info;
 const live=!customerCopy&&!demoMode;
 if(live&&!viewer){loginCustomer();return}
 const intro=customerCopy?'Download the selected events and share the file with your planner.':demoMode?'Preview only. Use sample details.':'Only checked events, their reference photos and the details below will reach your planner.';
 popup(customerCopy?'Prepare enquiry':'Share with planner',`<div class="stack"><p class="intro">${intro}</p>
 ${groupPicker()}<div class="summary" aria-live="polite" id="selectionSummary">${selectionSummary(new Set(readyGroups().map(g=>g.f)))}</div>
 ${live?`<p class="hint wrapany">Submitting as <strong>${h(accountLabel(viewer))}</strong></p>`:''}
 ${field('Name for this enquiry','name',i.name||(live?viewer.name:''),'Name or couple’s names','text','required autocomplete="name"')}
 ${field('Contact phone or email for this enquiry','contact',i.phone||(live?(viewer.phone||viewer.email):''),'How can we reach you?','text','required')}
 <div class="columns">${field('City','city',i.city,'City') }${field('Budget (₹)','budget',i.budget,'Optional','number','min="0" max="999999999"')}</div>
 ${notes('Additional details',i.notes,'Your preferences or questions')}
 </div>`,btn('review','Back','text-action')+`<button type="submit" class="btn primary">${customerCopy?'Download enquiry':(demoMode?'Save test enquiry':'Submit enquiry')}</button>`,'request','requestForm');
}
const validContact=s=>/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s)||(/^[+\d()\s.-]+$/.test(s)&&/^\d{7,16}$/.test(s.replace(/\D/g,'')));
function enquiryDownload(e){
 downloadFile('Decor-Tap-'+e.id+'.json','application/json',JSON.stringify(e));
}
Object.assign(actions,{requestQuote:enquiryDialog,enquiryFile(){if(pendingEnquiry)enquiryDownload(pendingEnquiry)}});
panel.addEventListener('submit',async e=>{
 const f=e.target;
 if(f.id!=='requestForm')return;
 e.preventDefault();
 const v=formObject(f);
 if(!v.name||!validContact(v.contact)){
  const el=f.elements[!v.name?'name':'contact'];
  el.setCustomValidity(!v.name?'Enter a name.':'Enter a phone number or email address.');el.reportValidity();return;
 }
 const chosen=new Set(new FormData(f).getAll('sendEvent'));
 const enq=captureEnquiry(v,chosen);
 if(!enq.items.length){inform('Please select at least one event.');return}
 const fingerprint=JSON.stringify([enq.occasion,enq.client,enq.events,enq.items]);
 if(attempt&&attempt.fingerprint===fingerprint){enq.id=attempt.id;enq.created=attempt.created}
 else attempt={fingerprint,id:enq.id,created:enq.created};
 const button=f.querySelector('button[type="submit"]');button.disabled=true;
 try{
  if(!customerCopy)await receiveRequest(enq);
  plan.info={...plan.info,name:v.name,phone:v.contact,city:v.city,budget:v.budget,notes:v.notes};
  persist();
  pendingEnquiry=enq;attempt=null;
  if(customerCopy)enquiryDownload(enq);
  popup(customerCopy?'Enquiry ready':demoMode?'Test enquiry saved':'Enquiry received',`<div class="stack"><p><b>${h(enq.id)}</b></p>
  <div class="sent-groups">${enq.events.map(g=>`<div class="pair"><b>${h(g.name)}</b><span>${enq.items.filter(i=>i.fn===g.name).length} selected</span></div>`).join('')}</div>
  <p>${customerCopy?'Send the downloaded JSON file to your planner. No data has been sent automatically.':(demoMode?'This sample appears in the demo dashboard until you close or reload this file.':'Your planner has received your selections. Track the status in My submissions.')}</p>
  ${btn('enquiryFile',icon('download',18)+' Download enquiry file','btn outline wide')}</div>`,
  btn('close','Done','text-action')+(customerCopy?'':demoMode?btn('openInbox','View enquiry','btn outline',`data-id="${enq.id}"`):btn('mySubmissions','My submissions','btn primary')),'received');
 }catch(error){button.disabled=false;inform(error.message)}
});

