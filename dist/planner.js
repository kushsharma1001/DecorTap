"use strict";
const workspace=document.createElement('div');
workspace.id='planner';
const demoMode=false;
const freshStudio=()=>({rev:0,changes:[],inbox:[],quotes:[],profile:{brand:'Decor Tap',contact:'',address:'',terms:''}});
let studio=freshStudio(),saving=false,activePage='products',draft=null,editingProduct,selectedTicket,quoteDirty=false;
const findTicket=id=>studio.inbox.find(t=>t.id===id);
const findQuote=id=>studio.quotes.find(q=>q.id===id);
const statusList=['New','In discussion','Quoted','Confirmed','Closed'];
const quoteStages=['Draft','Ready','Sent','Accepted','Declined'];
const studioIcons={
 box:'<path d="m3 7 9-5 9 5v10l-9 5-9-5zM3 7l9 5 9-5m-9 5v10M7.5 4.5l9 5"/>',
 inbox:'<path d="M3 14 6 4h12l3 10v6H3zM3 14h5l2 3h4l2-3h5"/>',
 quote:'<path d="M5 2h10l4 4v16H5zm9 0v6h5M8 12h8m-8 4h6"/>',
 profile:'<path d="M3 10v11h18V10M2 10l2-7h16l2 7q-2 4-5 0-2 4-5 0-2 4-5 0-3 4-5 0Zm7 11v-6h6v6"/>',
 window:'<rect x="2" y="4" width="20" height="15" rx="2"/><path d="M2 9h20M6 6.5h.2m3 0h.2"/>',
 upload:'<path d="M12 15V3M7 8l5-5 5 5M4 16v5h16v-5"/>',
 overflow:'<path d="M5 12h.1m6.9 0h.1m6.9 0h.1" stroke-width="3.6"/>',
 image:'<rect x="2" y="4" width="20" height="16" rx="2"/><path d="m3 17 5-5 4 4 3-3 6 6"/><circle cx="16" cy="9" r="2"/>'
};
Object.assign(icons,studioIcons);
async function commit(changes){
 if(saving)throw Error('Please wait for the previous save.');
 saving=true;
 const next={...studio,...changes,rev:studio.rev+1};
 try{
  if(!demoMode)await storeShared(next);studio=next;
  if(changes.changes){applyCatalogue(studio.changes);reconcilePlans();persist();header();reset()}
 }finally{saving=false}
}
function safely(fn){
 return async(...args)=>{try{await fn(...args)}catch(err){inform(err.message||'Unable to save changes.')}};
}
const keyAttr=id=>`data-id="${h(id)}"`;
const prBtn=(action,label,id,cls='btn outline small')=>btn(action,label,cls,keyAttr(id));
const slim=(action,label,id)=>prBtn(action,label,id,'text-action');
const photoOf=p=>p?`<img alt="" src="${pic(p)}" loading="lazy">`:'';
const countLabel=(n,unit)=>n+' '+unit+(n===1?'':'s');
const newCount=()=>studio.inbox.filter(e=>e.stage==='New').length;
const selectors=[['products','box','Products'],['inbox','inbox','Enquiries'],['quotes','quote','Quotations'],['profile','profile','Business details']];
const filterState={products:{term:'',kind:'',visibility:''},inbox:{term:'',stage:'',eventName:''},quotes:{term:'',stage:''}};

const hint=t=>`<p class="hint">${h(t)}</p>`;
const sectionHead=(title,subtitle,controls='')=>`<div class="studio-head"><div><h2>${h(title)}</h2>${subtitle?hint(subtitle):''}</div><div class="studio-actions">${controls}</div></div>`;
const areaField=(label,name,value,placeholder='',rows=3)=>`<label class="field">${h(label)}<textarea name="${name}" rows="${rows}" maxlength="3000" placeholder="${h(placeholder)}">${h(value)}</textarea></label>`;
const inputSelect=(label,name,opts,value)=>`<label class="field">${h(label)}${select(name,opts,value)}</label>`;
const shortDate=stamp=>new Date(stamp).toLocaleDateString('en-IN',{day:'numeric',month:'short',year:'numeric'});
const tag=(label,variant='')=>`<span class="studio-tag ${variant}">${h(label)}</span>`;
const stageTag=v=>tag(v,['Archived','Declined','Closed'].includes(v)?'grey':['New','Draft'].includes(v)?'honey':'');
const dateOffset=days=>{const d=new Date();d.setDate(d.getDate()+days);return [d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-')};
const standalone=true;
const combinedSource=demoMode&&document.currentScript?document.currentScript.textContent:'';
const bootLogo=$('.brand').innerHTML;
function hideStore(hide){
 for(const sel of ['.skip','.mast','#shop','footer'])$(sel).hidden=hide;
 workspace.hidden=!hide;
 document.body.classList.toggle('in-planner',hide);
 document.title=hide?'Decor Tap — Planner dashboard':'Decor Tap — Event décor planner';
}
function leaveEditor(){
 if(quoteDirty&&!window.confirm('Discard unsaved changes to this quotation?'))return false;
 quoteDirty=false;return true;
}
function customerView(){
 if(!leaveEditor())return;
 shut();enterShop(studio.changes);hideStore(false);workspace.innerHTML='';setSection('home');
 window.scrollTo(0,0);
}
function showStudio(page='products',detail='',skipCheck=false){
 if(!account)return signInPage();
 if(!skipCheck&&!leaveEditor())return;
 setSection('planner');
 shut();hideStore(true);activePage=page;
 const nav=selectors.map(([key,ico,title])=>prBtn('studioPage',icon(ico,21)+title+(key==='inbox'&&newCount()?`<span class="rail-count">${newCount()}</span>`:''),key,'rail-link'+(key===page?' current':''))).join('');
 workspace.innerHTML=`<aside class="rail"><div class="rail-mark"><span class="brand">${bootLogo}</span><span>Planner dashboard</span></div>
 <div class="rail-menu" role="navigation" aria-label="Planner dashboard">${nav}</div>
 <div class="rail-end"><div class="storage">${icon('window',17)}${demoMode?'Demo session':'Shared database'}</div>
 ${btn('customerView',icon('window',18)+'Customer view','btn light small')}</div></aside>
 <div class="studio-area"><div class="studio-mobile">${btn('customerView',icon('window',17)+'Customer view','btn outline small')}</div>
 ${sessionBar()}<div id="deskPage"></div></div>`;
 const el=$('#deskPage');
 if(detail)el.innerHTML=detail;
 else if(page==='profile')el.innerHTML=profilePage();
 else{el.innerHTML=listPage(page);drawRows()}
 window.scrollTo(0,0);
}
function listPage(page){
 const product=page==='products',inbox=page==='inbox',state=filterState[page];
 const ctl=product?((standalone?btn('exportShop',icon('download',17)+'Export catalogue','btn outline small'):'')+btn('newProduct',icon('plus',18)+'Add product','btn primary small')):
  inbox?btn('customerAccounts',icon('person',17)+'Invite customer','btn outline small')+btn('importTicket',icon('upload',17)+'Import enquiry','btn outline small')+btn('newTicket',icon('plus',18)+'New enquiry','btn primary small')+`<input type="file" hidden id="enquiryImport" accept=".json,application/json">`:
  btn('newQuote',icon('plus',18)+'New quotation','btn primary small');
 const active=products.filter(d=>!d.hidden).length;
 const title=product?'Products':inbox?'Enquiries':'Quotations';
 const subtitle=product?active+' active · '+(products.length-active)+' archived':inbox?countLabel(studio.inbox.length,'customer brief')+' · '+newCount()+' new':studio.quotes.length+' total · '+studio.quotes.filter(q=>q.stage==='Draft').length+' in draft';
 const selects=product?select('kind',[['All categories',''],...categories.slice(1).map((c,i)=>[c,String(i+1)])],state.kind,'aria-label="Category"')+select('visibility',[['All statuses',''],'Active','Archived'],state.visibility,'aria-label="Visibility"'):
  (inbox?select('eventName',[['All events',''],...new Set(studio.inbox.flatMap(t=>t.events.map(e=>e.name)))],state.eventName,'aria-label="Filter by event"'):'')+
  select('stage',[['All statuses',''],...(inbox?statusList:quoteStages)],state.stage,'aria-label="Status"');
 return sectionHead(title,subtitle,ctl)+`<div class="studio-table">
 <div class="list-tools"><label class="searchbox">${icon('search',19)}<input type="search" id="listSearch" value="${h(state.term)}" placeholder="Search ${title.toLowerCase()}" aria-label="Search ${title.toLowerCase()}"></label>${selects}</div>
 <div id="tableBody"></div></div>
 ${product?hint(standalone?'Changes appear in the customer catalogue. Export a copy for offline browsing.':'Changes appear in Customer view. Use the standalone review for customer catalogue exports.'):inbox?hint('New customer enquiries appear automatically. You can also import a Decor Tap enquiry file.'):hint('Use the status menu to track each quotation. Downloading a quotation does not send it.') }`;
}
const hasWords=(text,q)=>text.toLowerCase().includes(q.trim().toLowerCase());
function drawRows(){
 const s=filterState[activePage];
 let rows='',titles=[],kind='';
 if(activePage==='products'){
  kind='product';titles=['Product','Category','Price','Status','Actions'];
  const chosen=products.filter(p=>(!s.kind||String(p.kind)===s.kind)&&(!s.visibility||s.visibility===(p.hidden?'Archived':'Active'))&&hasWords([p.name,p.fn,p.description,p.occasion,categories[p.kind]].join(' '),s.term));
  rows=chosen.map(p=>`<div class="desk-row">
   ${prBtn('editProduct',photoOf(p)+`<span><b>${h(p.name)}</b><small>${h(p.fn||p.occasion||'All occasions')}</small></span>`,p.id,'row-link')}
   <span class="cell-category">${h(categories[p.kind])}</span>
   ${prBtn('editRate',`<span><b>${money(p.price)}</b><small>per ${h(p.unit)}</small></span>`,p.id,'click-price')}
   ${stageTag(p.hidden?'Archived':'Active')}
   <div class="table-actions">${ibtn('editProduct','edit','Edit '+p.name,keyAttr(p.id),'round')}${ibtn('productOptions','overflow','More actions for '+p.name,keyAttr(p.id),'round')}</div></div>`).join('');
 }else if(activePage==='inbox'){
  kind='ticket';titles=['Customer','Occasion','Estimate','Status','Actions'];
  rows=studio.inbox.filter(e=>(!s.eventName||e.events.some(v=>v.name===s.eventName))&&(!s.stage||e.stage===s.stage)&&hasWords([e.client.name,e.client.city,e.client.contact,e.submittedBy,e.occasion,e.id,...e.events.map(v=>v.name)].join(' '),s.term)).map(e=>`<div class="desk-row">
  ${prBtn('ticket',`<span><b>${h(e.client.name)}</b><small>${h(e.client.city)||shortDate(e.created)} · ${h(e.id)}</small></span>`,e.id,'row-link')}
  <span>${h(e.occasion)}<small>${e.events.length?e.events.map(v=>h(v.name)).join(' · '):shortDate(e.created)}</small></span>
  <span>${e.items.length?money(ticketSum(e)):'To quote'}${e.items.some(i=>i.rate==null)?'<small>+ custom items</small>':''}</span>
  ${stageTag(e.stage)}
  <div class="table-actions">${slim('ticket','View',e.id)}</div></div>`).join('');
 }else{
  kind='quotation';titles=['Quotation','Valid until','Total','Status','Actions'];
  rows=studio.quotes.filter(q=>(!s.stage||s.stage===q.stage)&&hasWords([q.client,q.title,q.contact,q.number].join(' '),s.term)).map(q=>`<div class="desk-row">
  ${prBtn('previewQuote',`<span><b>${h(q.client)}</b><small>${h(q.number)} · ${h(q.title)}</small></span>`,q.id,'row-link')}
  <span>${dateText(q.valid)||'Open'}</span><b>${cash(calcQuote(q).total)}</b>${stageTag(q.stage)}
  <div class="table-actions">${slim('previewQuote','View',q.id)}${ibtn('editQuote','edit','Edit quotation',keyAttr(q.id),'round')}</div></div>`).join('');
 }
 const anyFilter=Object.values(s).some(Boolean);
 $('#tableBody').className='table-'+kind;
 $('#tableBody').innerHTML=rows?`<div class="desk-row desk-labels">${titles.map(t=>'<span>'+t+'</span>').join('')}</div>${rows}`:
  `<div class="empty">${icon(kind==='ticket'?'inbox':'quote',34)}<h3>${anyFilter?'No matching results':kind==='ticket'?'Your enquiry inbox is ready':'Create your first quotation'}</h3>
   <p>${anyFilter?'Try another search or clear your filters.':kind==='ticket'?'Add a brief, import an enquiry or try a sample wedding request.':'Prepare an itemised quote from an enquiry or start with a blank quotation.'}</p>
   ${anyFilter?btn('resetDeskSearch','Clear filters'):kind==='ticket'?btn('demoTicket','Try a sample enquiry','btn primary'):btn('newQuote','New quotation','btn primary')}</div>`;
}
function resetDeskSearch(page=activePage){
 Object.keys(filterState[page]).forEach(k=>filterState[page][k]='');
}
function profilePage(){
 const p=studio.profile;
 return sectionHead('Business details','New quotations will use these defaults.')+`<form class="studio-panel stack" id="profileForm">
 ${field('Business name','brand',p.brand,'Decor Tap','text','required')}
 ${field('Phone or email','contact',p.contact,'Shown on the quotation')}
 ${areaField('Address or business information','address',p.address,'Optional address, registration number or website',2)}
 ${areaField('Default terms','terms',p.terms,'Add payment milestones, inclusions, exclusions or cancellation terms.',5)}
 <div class="studio-actions"><button class="btn primary">Save details</button></div></form>`;
}
// Product updates keep the original ID, even when an item is archived.
function backToProducts(id){
 const top=window.scrollY||0;
 showStudio('products');
 const card=$('#tableBody .row-link[data-id="'+id+'"]');
 if(card){window.scrollTo(0,top);card.focus({preventScroll:true})}
}
function productScope(p){
 return p.scope||Object.keys(occasions).filter(o=>legacyScope(p,o));
}
function showProduct(id=''){
 const p=id?lookup[id]:{id:'own-'+uid(),name:'',kind:1,price:'',unit:'setup',description:'',colors:[],fn:'',occasion:'',photo:'',scope:Object.keys(occasions)};
 editingProduct={...p,isNew:!id,loading:false};
 const units=['setup','chair','piece','set','pair','roll','system','riser','table','day','hour','metre','sq ft'];
 const check=(k,v,active,label)=>`<label class="chip"><input type="checkbox" name="${k}" value="${v}" ${active?'checked':''}><span>${label}</span></label>`;
 popup(id?'Edit product':'Add product',`<div class="stack">
 <div class="product-upload"><div id="productPhoto"></div><label class="field">Product image<input id="uploadImage" type="file" accept="image/jpeg,image/png,image/webp"><small>JPG, PNG or WebP up to 16 MB</small></label></div>
 ${field('Product name','productName',p.name,'e.g. Ivory floral arch','text','required')}
 ${inputSelect('Category','kind',categories.slice(1).map((c,i)=>[c,String(i+1)]),String(p.kind))}
 <div class="columns">${rateField(p.price)}${inputSelect('Per','unit',units,p.unit)}</div>
 <fieldset><legend>Show for</legend><div class="chipset">${Object.keys(occasions).map(o=>check('scope',o,productScope(p).includes(o),o)).join('')}</div></fieldset>
 ${inputSelect('Suggested function','suggested',[['Any function',''],...Object.keys(occasions).flatMap(o=>occasions[o].functions.map(f=>[o+' · '+f,o+'|'+f]))],p.fn?p.occasion+'|'+p.fn:'')}
 ${areaField('Description','description',p.description,'Describe the setup and what is included.')}
 <fieldset><legend>Colour filters</legend><div class="chipset">${Object.keys(swatches).map(c=>check('colours',c,p.colors.includes(c),`<i style="background:${swatches[c]}"></i>${c}`)).join('')}</div></fieldset>
 </div>`,btn('close','Cancel','text-action')+`<button class="btn primary" id="saveProduct">${id?'Save changes':'Add product'}</button>`,'product','productForm');
 renderProductPhoto();
}
function rateField(value){return field('Price (₹)','price',value,'0','number','required min="0" max="9999999" step="1"')}
function renderProductPhoto(){
 const p=editingProduct;
 const src=p.photo||(originalPics.has(p.id)?pic(originProducts.get(p.id)):'');
 $('#productPhoto').innerHTML=p.loading?'Preparing…':(src?`<img alt="Product preview" src="${src}">`:icon('image',32))+(p.photo?btn('resetPhoto',originalPics.has(p.id)?'Use original':'Remove photo','text-action'):'');
 $('#saveProduct').disabled=p.loading;
 $('#uploadImage').disabled=p.loading;
}
async function uploadImage(input){
 const f=input.files[0];if(!f)return;
 input.value='';
 if(!['image/jpeg','image/png','image/webp'].includes(f.type)||f.size>16*1024*1024)throw Error('Choose a JPG, PNG or WebP up to 16 MB.');
 const p=editingProduct,url=URL.createObjectURL(f);p.loading=true;renderProductPhoto();
 try{
  const img=new Image();img.src=url;await img.decode();
  if(!img.naturalWidth||!img.naturalHeight)throw Error();
  const scale=Math.min(1,1200/Math.max(img.naturalWidth,img.naturalHeight));
  const canvas=document.createElement('canvas');
  canvas.width=Math.max(1,Math.round(img.naturalWidth*scale));canvas.height=Math.max(1,Math.round(img.naturalHeight*scale));
  const ctx=canvas.getContext('2d');
  ctx.fillStyle='#fff';ctx.fillRect(0,0,canvas.width,canvas.height);ctx.drawImage(img,0,0,canvas.width,canvas.height);
  const src=canvas.toDataURL('image/jpeg',.82);
  if(!isPhoto(src)||src.length>1600000)throw Error();p.photo=src;
 }catch{throw Error('Unable to prepare this image. Try a smaller JPG.')}
 finally{p.loading=false;URL.revokeObjectURL(url);if(p===editingProduct&&panelMode==='product')renderProductPhoto()}
}
function productPatch(p){
 const {id,name,kind,price,unit,description,colors,occasion,fn,hidden,photo,scope}=p;
 return {id,name,kind,price,unit,description,colors,occasion,fn,hidden:!!hidden,photo:photo||'',scope:scope||productScope(p)};
}
async function saveProduct(p){
 const patch=productPatch(p);
 if(!patch.name||!patch.scope.length||!Number.isInteger(p.price)||p.price<0||p.price>9999999)throw Error('Add a name, a valid price and at least one occasion.');
 if(p.fn&&!patch.scope.includes(p.occasion))throw Error('Choose a suggested function that matches the selected occasions.');
 if(!originalPics.has(p.id)&&!isPhoto(p.photo)&&!isStoredPhoto(p.photo))throw Error('Choose a product image first.');
 await commit({changes:[...studio.changes.filter(c=>c.id!==p.id),patch]});
}
async function storeProduct(f){
 const v=formObject(f),fd=new FormData(f),p=editingProduct;
 if(p.loading)return;
 const [o='',fn='']=v.suggested.split('|');
 await saveProduct({...p,name:v.productName,kind:Number(v.kind),scope:fd.getAll('scope'),colors:fd.getAll('colours'),photo:p.photo,occasion:o,fn,price:+v.price,unit:v.unit,description:v.description});
 if(p.isNew){resetDeskSearch('products');showStudio('products')}else backToProducts(p.id);inform(p.isNew?'Product added':'Product updated');
}
function editRate(id){
 editingProduct=lookup[id];
 popup('Update price',`<div class="stack"><div class="quick-price">${photoOf(editingProduct)}<b>${h(editingProduct.name)}</b></div>
 ${rateField(editingProduct.price)}${hint('Per '+editingProduct.unit+'. This changes the customer catalogue and its collections. Saved enquiries and quotations keep their original rates.')}</div>`,
 btn('close','Cancel','text-action')+'<button class="btn primary">Update price</button>','rate','rateForm');
}
function productOptions(id){
 const d=lookup[id];
 popup(d.name,`<div class="stack"><img class="option-photo" alt="" src="${pic(d)}">
 ${prBtn('editProduct','Edit product',id)}${prBtn('editRate','Update price',id)}
 ${prBtn('toggleProduct',d.hidden?'Restore product':'Archive product',id)}
 ${hint('Archiving hides this product and any collection that contains it. A customer selection already in your local plan becomes a custom request. Existing enquiries stay intact.')}</div>`,'','productOps');
}
function portableCatalogue(source,template,changes){
 const mark='/*PLANNER_ONLY*/',pos=source.indexOf(mark);
 if(pos<0)throw Error('Open the portable review HTML file to export a catalogue.');
 const safe=JSON.stringify(changes).replace(/</g,'\\u003c').replace(/\u2028/g,'\\u2028').replace(/\u2029/g,'\\u2029');
 const core=source.slice(0,pos).replace("'use strict';","'use strict'; const catalogueOnly=true,publicKey='decor-catalogue-"+uid()+"';");
 const script=core+'\nenterShop('+safe+');\n})();';
 return template.replace('<!--CUSTOMER_JS-->',()=>'<script>'+script+'<'+('/script>'));
}
async function exportShop(){
 const updates=studio.changes.flatMap(c=>c.hidden?(originalPics.has(c.id)?[{id:c.id,hidden:true}]:[]):[{...c}]);
 for(const item of updates)if(isStoredPhoto(item.photo))item.photo=await photoData(item.photo);
 const html=demoMode?portableCatalogue(combinedSource,publicPageMarkup,updates):await onlineExport(updates);
 downloadFile('Decor-Tap-Catalogue.html','text/html',html);
 inform('Customer catalogue prepared');
}

// Import an explicit subset of the enquiry format. Private planner fields never come from a file.
function parseEnquiry(raw){
 const invalid=()=>{throw Error('Choose a valid Decor Tap enquiry JSON file.')};
 if(!raw||typeof raw.id!=='string'||typeof raw.occasion!=='string'||raw.format!=='decor-tap-enquiry-1'||!/^EN-[A-Z0-9]{6,32}$/.test(raw.id)||!Object.hasOwn(occasions,raw.occasion)||
    !Array.isArray(raw.items)||raw.items.length>300||!Array.isArray(raw.events)||raw.events.length>100||!tidy(raw.client?.name))invalid();
 const c=raw.client;
 const client={name:tidy(c.name),contact:tidy(c.contact),city:tidy(c.city),budget:bounded(c.budget,999999999)?Number(c.budget):'',notes:tidy(c.notes,3000)};
 const events=raw.events.map(e=>{
  if(!e||!tidy(e.name)||!Array.isArray(e.details))invalid();
  return {name:tidy(e.name),venue:tidy(e.venue),date:/^\d{4}-\d\d-\d\d$/.test(e.date)?e.date:'',details:e.details.slice(0,12).map(d=>tidy(d,1600))};
 });
 const items=raw.items.map(i=>{
  if(!i||!tidy(i.name)||!Number.isInteger(i.qty)||i.qty<1||i.qty>10000||(i.rate!=null&&!bounded(i.rate,9999999))||(i.photo&&!isPhoto(i.photo)))invalid();
  const d=products.find(d=>d.id===i.product);
  return {name:tidy(i.name),fn:tidy(i.fn)||raw.occasion,qty:i.qty,rate:i.rate==null?null:Number(i.rate),unit:tidy(i.unit,40),detail:tidy(i.detail,3000),photo:i.photo||'',product:d?.id||'custom',productPhoto:d?.photo||''};
 });
 return {id:raw.id,client,events,items,occasion:raw.occasion,stage:'New',internal:'',created:new Date().toISOString()};
}
function bounded(n,max){return n!==''&&n!=null&&Number.isFinite(+n)&&+n>=0&&+n<=max}
const ticketSum=e=>e.items.reduce((sum,i)=>sum+i.qty*(i.rate||0),0);
async function addLocalEnquiry(raw){
 const entry=parseEnquiry(raw);
 if(findTicket(entry.id))throw Error('This enquiry is already in your inbox.');
 await commit({inbox:[entry,...studio.inbox]});return entry;
}
async function importTicket(file){
 if(!file)return;
 if(file.size>25*1024*1024)throw Error('Choose a file smaller than 25 MB.');
 let data;try{data=JSON.parse(await file.text())}catch{throw Error('Choose a Decor Tap enquiry file in JSON format.')}
 const entry=await addLocalEnquiry(data);resetDeskSearch('inbox');openTicket(entry.id);
}
function ticketForm(){
 popup('New enquiry',`<div class="stack">
 ${field('Customer name','name','','Full name','text','required') }
 ${field('Phone or email','contact','','Contact details','text','required')}
 ${inputSelect('Occasion','occasion',Object.keys(occasions),'Wedding')}
 <div class="columns">${field('City','city') }${field('Budget (₹)','budget','','Optional','number','min="0" max="999999999"')}</div>
 ${field('Function','fn','','e.g. Sangeet')}
 <div class="columns">${field('Date','date','','','date') }${field('Venue','venue')}</div>
 ${areaField('Requirements','notes','','List the products, quantities and any special requests.',4)}</div>`,
 btn('close','Cancel','text-action')+'<button class="btn primary">Save enquiry</button>','newEnquiry','ticketForm');
}
function manualEntry(v){
 return {format:'decor-tap-enquiry-1',id:'EN-'+token(),client:v,occasion:v.occasion,
  events:[{name:v.fn||v.occasion,venue:v.venue,date:v.date,details:[dateText(v.date),v.venue].filter(Boolean)}],items:[]};
}
async function demoTicket(){
 const raw=manualEntry({name:'Anaya & Kabir · Sample',contact:'sample@example.com',city:'Jaipur',budget:'180000',occasion:'Wedding',fn:'Haldi',notes:'Daytime garden setup for 80 guests. Please include transport in the quotation.',venue:'Garden lawn',date:dateOffset(45)});
 raw.events.push({name:'Sangeet',date:dateOffset(46),venue:'Ballroom',details:[dateText(dateOffset(46)),'Ballroom','120 guests']});
 raw.items=['marigold','goldchair','led','dj','custom'].map((id,k)=>{
  const d=lookup[id];return {product:id,name:d?.name||'Personalised welcome sign',qty:k===1?80:1,rate:d?.price??null,fn:k<2?'Haldi':'Sangeet',unit:d?.unit||'piece',detail:['Fresh marigolds','White cushions','12 × 12 ft','Three microphones','Florals to match the entrance'][k]};
 });
 const e=await addLocalEnquiry(raw);openTicket(e.id);
}
function ticketPhoto(i){
 return i.productPhoto||(originalPics.has(i.product)?pic(originProducts.get(i.product)):'');
}
function enquiryItems(e){
 return e.events.length||e.items.length?[...new Set([...e.events.map(f=>f.name),...e.items.map(i=>i.fn)])].map(fn=>{
  const event=e.events.find(f=>f.name===fn),items=e.items.filter(i=>i.fn===fn);
  const subtotal=items.reduce((sum,i)=>sum+i.qty*(i.rate||0),0),custom=items.some(i=>i.rate==null);
  return `<section class="studio-panel ticket-group"><div class="pair"><h3>${h(fn)}</h3><b>${items.length?(custom?(subtotal?money(subtotal)+' + custom':'Quote needed'):money(subtotal)):''}</b></div>${hint(event?.details?.join(' · ')||'')}
  ${items.map(i=>`<article class="line">
   ${ticketPhoto(i)?`<img src="${ticketPhoto(i)}" alt="">`:`<span class="custom-icon">${icon('edit')}</span>`}
   <div class="line-text"><div class="pair"><b>${h(i.name)}</b><b>${i.rate==null?'Quote needed':money(i.rate*i.qty)}</b></div>
   <div class="hint">Qty ${i.qty} ${i.rate!=null?' × '+money(i.rate):''}</div>
   <p>${h(i.detail)}</p>
   ${i.photo?`<p>Customer reference</p><a href="${i.photo}" download="Customer-reference.jpg"><img src="${i.photo}" class="reference" alt="Download customer reference photo"></a>`:''}</div></article>`).join('')}</section>`
 }).join(''):'';
}
function openTicket(id){
 const t=findTicket(id);if(!t)return;
 selectedTicket=id;const c=t.client;
 const quotes=studio.quotes.filter(q=>q.source===id);
 const html=prBtn('studioPage','All enquiries','inbox','text-action breadcrumb')+
 sectionHead(c.name,t.id+' · Received '+shortDate(t.created),prBtn('quoteTicket',icon('plus',17)+'Prepare quotation',id,'btn primary small'))+
 `<div class="ticket-layout"><section class="column-stack"><div class="studio-panel">
 <div class="pair"><h3>${h(t.occasion)}</h3>${stageTag(t.stage)}</div>
 ${t.submittedBy?`<p class="hint wrapany">Submitted by ${h(t.submittedBy)}</p>`:''}
 <div class="data-pairs"><p><small>Contact</small>${h(c.contact||'Not provided')}</p><p><small>City</small>${h(c.city||'Undecided')}</p>
 <p><small>Customer budget</small>${c.budget!==''?money(Number(c.budget)):'Not provided'}</p><p><small>Catalogue estimate</small>${t.items.length?money(ticketSum(t)):'To quote'}</p></div>
 ${c.notes?`<p class="preline">${h(c.notes)}</p>`:''}</div>${enquiryItems(t)}</section>
 <aside class="column-stack"><form id="ticketStatus" class="studio-panel stack">
 ${inputSelect('Enquiry status','stage',statusList,t.stage)}
 ${areaField('Private notes','internal',t.internal,'Follow-ups for your team only',4)}
 <button class="btn primary small">Save updates</button></form>
 <section class="studio-panel linked"><h3>Quotations</h3>${quotes.length?quotes.map(q=>prBtn('previewQuote',h(q.number)+' · '+cash(calcQuote(q).total),q.id,'text-action')).join(''):hint('No quotations yet.')}</section>
 ${prBtn('deleteTicket','Delete enquiry',id,'text-action remove')}</aside></div>`;
 showStudio('inbox',html);
}
async function updateTicket(f){
 const v=formObject(f),id=selectedTicket;
 await commit({inbox:studio.inbox.map(e=>e.id===id?{...e,stage:v.stage,internal:v.internal}:e)});
 openTicket(id);inform('Enquiry updated');
}
function confirmDeletion(kind,id){
 const isTicket=kind==='ticket',title=isTicket?'Delete enquiry?':'Delete quotation?';
 popup(title,`<p>${isTicket?'This removes the enquiry, customer submission, references and private notes. Saved quotations will remain.':'The saved quotation will be removed. Its enquiry will remain.'} This cannot be undone.</p>`,btn('close','Cancel')+prBtn(isTicket?'removeTicket':'removeQuote','Delete',id,'btn primary'),'delete');
}


// Keep money in paise. Round discounts and tax separately before computing the balance.
const paise=n=>Math.round((Number(n)||0)*100);
const cash=n=>'₹'+(n/100).toLocaleString('en-IN',{minimumFractionDigits:n%100===0?0:2,maximumFractionDigits:2});
const percent=(value,rate)=>Number.isSafeInteger(value)&&Number.isSafeInteger(paise(rate))?Number((BigInt(value)*BigInt(paise(rate))+5000n)/10000n):0;
const lineTotal=l=>Math.round(Number(l.qty||0)*paise(l.rate));
function calcQuote(q){
 const subtotal=q.lines.reduce((a,l)=>a+lineTotal(l),0);
 const discount=q.discountType==='%'?percent(subtotal,q.discount):paise(q.discount);
 const fees=paise(q.delivery),beforeTax=Math.max(0,subtotal-discount+fees);
 const tax=percent(beforeTax,q.tax),total=beforeTax+tax,deposit=paise(q.deposit);
 return {subtotal,fees,discount,tax,total,deposit,balance:total-deposit};
}
function billTotals(q){
 const a=calcQuote(q);
 const row=(label,value,cls='')=>`<div class="pair ${cls}"><span>${h(label)}</span><strong>${value<0?'−':''}${cash(Math.abs(value))}</strong></div>`;
 return `<div class="quote-totals">${row('Subtotal',a.subtotal)}
 ${a.discount?row('Discount'+(q.discountType==='%'?' ('+q.discount+'%)':''),-a.discount):''}
 ${a.fees?row('Transport & setup',a.fees):''}
 ${a.tax?row('Tax ('+q.tax+'%)',a.tax):''}
 ${row('Total',a.total,'q-total')}
 ${a.deposit?row('Advance received',a.deposit)+row('Balance due',a.balance,'q-balance'):''}</div>`;
}
function quoteLine(d,fn=''){
 return {product:d?.id||'',name:d?.name||'',fn,qty:1,unit:d?.unit||'item',rate:d?.price??'',detail:'',productPhoto:d?.photo||''};
}
function nextNumber(){
 const year=new Date().getFullYear();let i=1;
 while(studio.quotes.some(q=>q.number==='DT-'+year+'-'+String(i).padStart(3,'0')))i++;
 return 'DT-'+year+'-'+String(i).padStart(3,'0');
}
function newQuotation(e){
 const items=e?.items||[],client=e?.client;
 return {id:'Q-'+token(),source:e?.id||'',number:nextNumber(),stage:'Draft',client:client?.name||'',contact:client?.contact||'',address:client?.city||'',
  title:e?e.occasion+' décor':'Event décor',events:e?.events.map(v=>[v.name,dateText(v.date),v.venue].filter(Boolean).join(' · ')).join('\n')||'',
  issued:dateOffset(0),valid:dateOffset(14),company:{...studio.profile},terms:studio.profile.terms,discountType:'%',discount:0,delivery:0,tax:0,deposit:0,
  lines:items.map(i=>({name:i.name,product:i.product,productPhoto:i.productPhoto,fn:i.fn,qty:i.qty,unit:i.unit||'item',rate:i.rate??'',detail:i.detail}))};
}
function qField(label,key,value,placeholder='',type='text',attrs=''){
 return field(label,key,value,placeholder,type,attrs);
}
function lineEditor(l,i){
 const attr=`data-qindex="${i}"`;
 const control=(label,k,v,type='text',attrs='')=>qField(label,'line-'+i+'-'+k,v,'',type,attr+` data-line-key="${k}" `+attrs);
 return `<section class="edit-line"><div class="q-line-top">
  ${ticketPhoto(l)?`<img alt="" src="${ticketPhoto(l)}">`:icon('edit',20)}
  ${control('Item','name',l.name,'text','required')}
  ${control('Function','fn',l.fn)}
  ${ibtn('dropQuoteLine','trash','Remove this line',keyAttr(i),'round remove')}</div>
 <div class="q-line-prices">
  ${control('Quantity','qty',l.qty,'number','min="1" max="10000" required')}
  ${control('Unit','unit',l.unit,'text','required')}
  ${control('Rate (₹)','rate',l.rate,'number','min="0" step="0.01" max="9999999" required')}
  <div><small>Amount</small><b id="sum-${i}">${l.rate===''?'Enter rate':cash(lineTotal(l))}</b></div></div>
 <label class="field">Description<textarea rows="2" name="line-${i}-detail" data-line-key="detail" data-qindex="${i}" maxlength="3000" placeholder="Finish, dimensions, colours or inclusions">${h(l.detail)}</textarea></label></section>`;
}
function quoteSummary(){
 if(!draft)return;
 const a=calcQuote(draft);
 $('#editorTotal').innerHTML=billTotals(draft);
 const short=draft.lines.filter(l=>l.rate==='').length;
 let message='';
 if(!draft.lines.length)message='Add at least one item before saving.';
 else if(short)message=countLabel(short,'item')+(short===1?' needs':' need')+' a price.';
 else if(a.discount>a.subtotal)message='Discount exceeds the subtotal.';
 else if(a.deposit>a.total)message='Advance exceeds the total.';
 $('#quoteAlert').textContent=message;
}
function renderQuoteLines(){
 $('#quoteLines').innerHTML=draft.lines.length?draft.lines.map(lineEditor).join(''):hint('Select a product or add a custom line.');
 quoteSummary();
}
function editQuotation(q){
 const existing=findQuote(q.id);
 draft=JSON.parse(JSON.stringify(q));quoteDirty=false;
 const frm=`<form id="quotationForm">
 <div class="studio-head editor-head"><div><h2>${existing?'Edit quotation':'New quotation'}</h2>${hint(draft.number)}</div>
 <div class="studio-actions">${btn('exitQuote','Cancel','btn outline small')}<button class="btn primary small">Save & preview</button></div></div>
 <div class="ticket-layout q-layout"><div class="column-stack">
 <section class="studio-panel stack"><h3>Customer & event</h3>
 <div class="columns">${qField('Customer name','client',q.client,'Name','text','required')}${qField('Phone or email','contact',q.contact)}</div>
 <div class="columns">${qField('Event title','title',q.title,'e.g. Wedding décor','text','required')}${qField('City or address','address',q.address)}</div>
 ${areaField('Dates & venues','events',q.events,'Add the function schedule',2)}
 </section>
 <section class="studio-panel stack"><div class="pair"><h3>Line items</h3><b id="itemCount"></b></div>
 <div id="quoteLines"></div>
 <div class="quote-add">${select('pick',[['Select a product…',''],...products.filter(p=>!p.hidden).sort((a,b)=>a.name.localeCompare(b.name)).map(p=>[p.name+' · '+money(p.price),p.id])],'','aria-label="Choose a catalogue product"')}
 ${btn('addQuoteProduct',icon('plus',17)+'Product','btn outline small') }${btn('addQuoteCustom',icon('plus',17)+'Custom line','btn outline small')}</div></section>
 <section class="studio-panel stack"><h3>Terms & notes</h3>
 ${areaField('Shown to the customer','terms',q.terms,'Validity, payment schedule and inclusions',4)}
 <details><summary>Business details on this quotation</summary><div class="stack">
 ${qField('Business name','brand',q.company.brand,'','text','required') }${qField('Phone or email','companyContact',q.company.contact)}
 ${areaField('Business address','companyAddress',q.company.address,'',2)}</div></details></section>
 </div><aside class="column-stack">
 <section class="studio-panel stack">
 ${inputSelect('Status','stage',quoteStages,q.stage)}
 ${qField('Issue date','issued',q.issued,'','date','required')}
 ${qField('Valid until','valid',q.valid,'','date','required')}
 </section>
 <section class="studio-panel stack"><h3>Pricing</h3>
 <div class="columns">${inputSelect('Discount type','discountType',['%','₹'],q.discountType)}${qField('Discount','discount',q.discount,'0','number','min="0" step="0.01" max="999999999"')}</div>
 ${qField('Transport & setup (₹)','delivery',q.delivery,'0','number','min="0" step="0.01" max="999999999"')}
 ${qField('Tax (%)','tax',q.tax,'0','number','min="0" step="0.01" max="100"')}
 ${qField('Advance received (₹)','deposit',q.deposit,'0','number','min="0" step="0.01" max="999999999"')}
 ${hint('Tax applies after the discount and includes transport and setup.')}
 <div id="editorTotal"></div><p id="quoteAlert" role="status"></p>
 <button class="btn primary wide">Save & preview</button>
 </section></aside></div></form>`;
 showStudio('quotes',frm,true);renderQuoteLines();
}
function syncDraft(input){
 if(!draft||!input.name||input.name==='pick')return;
 quoteDirty=true;
 const key=input.dataset.lineKey,value=input.value;
 if(key){
  const i=+input.dataset.qindex;
  draft.lines[i][key]=value;
  $('#sum-'+i).textContent=draft.lines[i].rate===''?'Enter rate':cash(lineTotal(draft.lines[i]));
 }else if(['brand','companyAddress','companyContact'].includes(input.name)){
  draft.company[{brand:'brand',companyAddress:'address',companyContact:'contact'}[input.name]]=value;
 }else draft[input.name]=value;
 quoteSummary();
}
function addQuoteLine(d){
 if(draft.lines.length>=300){inform('This quotation has reached 300 line items.');return}
 const fn=draft.lines.at(-1)?.fn||findTicket(draft.source)?.events[0]?.name||d?.fn||'';
 draft.lines.push(quoteLine(d,fn));quoteDirty=true;renderQuoteLines();
 $('#quoteLines .edit-line:last-child input').focus();
}
function validateQuote(q){
 if(!q.client.trim()||!q.title.trim()||!q.company.brand.trim())throw Error('Enter a business name, customer name and event title.');
 if(!q.issued||!q.valid||q.issued>q.valid)throw Error('The validity date must be on or after the issue date.');
 if(!q.lines.length||q.lines.length>300)throw Error('Add between 1 and 300 line items.');
 for(const l of q.lines){
  if(!l.name.trim()||!l.unit.trim()||!bounded(l.rate,9999999)||!bounded(l.qty,10000)||Number(l.qty)<1||!Number.isInteger(Number(l.qty)))throw Error('Check each line for an item name, quantity, unit and rate.');
 }
 if(!bounded(q.discount||0,q.discountType==='%'?100:999999999)||!bounded(q.tax||0,100)||!bounded(q.delivery||0,999999999)||!bounded(q.deposit||0,999999999))throw Error('Check the pricing fields. Percentages must be between 0 and 100.');
 const calc=calcQuote(q);
 if(calc.discount>calc.subtotal)throw Error('Discount cannot exceed the subtotal.');
 if(calc.balance<0)throw Error('Advance cannot exceed the total.');
}
async function saveQuotation(q){
 validateQuote(q);
 const record=JSON.parse(JSON.stringify(q));record.updated=new Date().toISOString();
 const inbox=studio.inbox.map(e=>{
  if(e.id!==record.source||['Confirmed','Closed'].includes(e.stage))return e;
  const stage=record.stage==='Accepted'?'Confirmed':['Sent','Ready'].includes(record.stage)?'Quoted':e.stage==='New'?'In discussion':e.stage;
  return {...e,stage};
 });
 await commit({quotes:[record,...studio.quotes.filter(x=>x.id!==q.id)],inbox});
 quoteDirty=false;
}
function copyQuotation(id){
 const q=findQuote(id);
 editQuotation({...q,id:'Q-'+token(),number:nextNumber(),stage:'Draft',issued:dateOffset(0),valid:dateOffset(14),deposit:0});
 quoteDirty=true;
}
function quoteDocument(q){
 const grouped=new Map;
 for(const line of q.lines){
  const key=line.fn.trim()||'Other items';
  if(!grouped.has(key))grouped.set(key,[]);
  grouped.get(key).push(line);
 }
 return `<article class="quote-paper">
 <div class="paper-top"><div><h2>${h(q.company.brand)}</h2><p>${h(q.company.contact)}</p><p>${h(q.company.address)}</p></div>
 <div><strong>Quotation</strong><p>${h(q.number)}</p></div></div>
 <div class="paper-info"><div><small>Prepared for</small><h3>${h(q.client)}</h3><p>${h(q.contact)}</p><p>${h(q.address)}</p></div>
 <div><small>Issued</small><p>${h(dateText(q.issued))}</p><small>Valid until</small><p>${h(dateText(q.valid))}</p></div></div>
 <h3>${h(q.title)}</h3><p class="event-lines">${h(q.events)}</p>
 ${[...grouped].map(([name,rows])=>`<section class="paper-group"><div class="paper-label"><b>${h(name)}</b><b>${cash(rows.reduce((sum,l)=>sum+lineTotal(l),0))}</b></div>
 ${rows.map(line=>`<div class="paper-line">
  ${ticketPhoto(line)?`<img src="${ticketPhoto(line)}" alt="">`:''}
  <div class="paper-desc"><b>${h(line.name)}</b><p>${h(line.detail)}</p><small>${h(line.qty)} × ${cash(paise(line.rate))} per ${h(line.unit)}</small></div>
  <strong>${cash(lineTotal(line))}</strong></div>`).join('')}</section>`).join('')}
 ${billTotals(q)}${q.terms?`<section class="paper-terms"><h4>Terms & notes</h4><p>${h(q.terms)}</p></section>`:''}
 </article>`;
}
let selectedQuote='';
function previewQuotation(id){
 const q=findQuote(id);if(!q)return;
 selectedQuote=id;
 const html=prBtn('studioPage','All quotations','quotes','text-action breadcrumb')+
 sectionHead(q.number,'Quotation preview',prBtn('editQuote',icon('edit',17)+'Edit',id)+prBtn('copyQuote',icon('copy',17)+'Duplicate',id)+prBtn('printQuote',icon('print',17)+'Print / Save PDF',id,'btn primary small'))+
 `<div class="ticket-layout q-layout"><div class="paper-preview">${quoteDocument(q)}</div>
 <aside class="column-stack"><section class="studio-panel stack">
 ${inputSelect('Quotation status','previewStatus',quoteStages,q.stage)}
 ${prBtn('downloadQuote',icon('download',18)+'Download with photos',id,'btn outline wide')}
 ${hint('The HTML file opens offline. Your private notes and internal status are excluded.')}
 ${findTicket(q.source)?slim('ticket','Open original enquiry',q.source):''}
 </section>${prBtn('deleteQuote','Delete quotation',id,'text-action remove')}</aside></div>`;
 showStudio('quotes',html);
}
function printQuote(id){
 const before=document.title,q=findQuote(id);
 $('#printable').innerHTML=quoteDocument(q);document.title='Decor Tap '+q.number;
 window.print();document.title=before;
}
async function exportQuote(id){
 const q=findQuote(id),el=document.createElement('div');
 el.innerHTML=quoteDocument(q);
 for(const img of el.querySelectorAll('img')){
  if(img.src.startsWith('data:'))continue;
  if(typeof inlineImage==='function'){img.src=inlineImage(img.getAttribute('src'));continue}
  try{
   const resp=await fetch(img.src);if(!resp.ok)throw Error();
   const blob=await resp.blob();
   img.src=await new Promise((ok,fail)=>{const r=new FileReader();r.onload=()=>ok(r.result);r.onerror=fail;r.readAsDataURL(blob)});
  }catch{throw Error('Could not include an image. Retry or use Print / Save PDF.')}
 }
 const data='<!doctype html><html lang="en-IN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>'+h(q.number)+' · '+h(q.company.brand)+'</title><style>'+paperStyles+'</style></head><body style="margin:0;background:#f5f6f2">'+el.innerHTML+'</body></html>';
 downloadFile(q.number+'.html','text/html',data);
}


Object.assign(actions,{
 studioPage(id){if(account)showStudio(id||'products');else openLogin()},customerView,
 resetDeskSearch(){resetDeskSearch();showStudio(activePage)},
 newProduct(){showProduct()},editProduct:showProduct,editRate,productOptions,
 resetPhoto(){editingProduct.photo='';renderProductPhoto()},
 toggleProduct:safely(async id=>{
  const p=lookup[id];await saveProduct({...p,hidden:!p.hidden});
  showStudio('products');inform(p.hidden?'Product restored':'Product archived');
 }),
 exportShop:safely(exportShop),ticket:openTicket,openInbox:openTicket,newTicket:ticketForm,
 importTicket(){ $('#enquiryImport').click() },demoTicket:safely(demoTicket),
 deleteTicket(id){confirmDeletion('ticket',id)},deleteQuote(id){confirmDeletion('quote',id)},
 removeTicket:safely(async id=>{await commit({inbox:studio.inbox.filter(t=>t.id!==id)});showStudio('inbox')}),
 removeQuote:safely(async id=>{await commit({quotes:studio.quotes.filter(q=>q.id!==id)});showStudio('quotes')}),
 quoteTicket(id){editQuotation(newQuotation(findTicket(id)))},
 newQuote(){editQuotation(newQuotation())},editQuote(id){editQuotation(findQuote(id))},
 exitQuote(){showStudio('quotes')},previewQuote:previewQuotation,copyQuote:copyQuotation,
 dropQuoteLine(id){draft.lines.splice(+id,1);quoteDirty=true;renderQuoteLines()},
 addQuoteCustom(){addQuoteLine()},
 addQuoteProduct(){const pick=$('#quotationForm [name="pick"]');if(!pick.value){inform('Choose a product first.');pick.focus();return}addQuoteLine(lookup[pick.value]);pick.value=''},
 printQuote,downloadQuote:safely(exportQuote)
});
workspace.addEventListener('input',e=>{
 const input=e.target;
 if(input.id==='listSearch'){filterState[activePage].term=input.value;drawRows()}
 if(input.form?.id==='quotationForm')syncDraft(input);
});
workspace.addEventListener('change',safely(async e=>{
 const input=e.target;
 if(input.closest('.list-tools')){if(input.name){filterState[activePage][input.name]=input.value;drawRows()}return}
 if(input.id==='enquiryImport'){const file=input.files[0];input.value='';await importTicket(file)}
 if(input.name==='previewStatus'){
  const q=findQuote(selectedQuote);
  try{await saveQuotation({...q,stage:input.value});previewQuotation(q.id);inform('Status updated')}catch(error){input.value=q.stage;throw error}
 }
 if(input.form?.id==='quotationForm')syncDraft(input);
}));
panel.addEventListener('change',safely(async e=>{if(e.target.id==='uploadImage')await uploadImage(e.target)}));
panel.addEventListener('submit',safely(async e=>{
 const f=e.target;
 if(!['productForm','rateForm','ticketForm'].includes(f.id))return;
 e.preventDefault();
 if(f.id==='productForm')await storeProduct(f);
 else if(f.id==='rateForm'){
  await saveProduct({...editingProduct,price:Number(formObject(f).price)});
  backToProducts(editingProduct.id);inform('Price updated');
 }else{
  const v=formObject(f);
  if(!validContact(v.contact))throw Error('Enter a phone number or email address.');
  const entry=await addLocalEnquiry(manualEntry(v));resetDeskSearch('inbox');openTicket(entry.id);
 }
}));
workspace.addEventListener('submit',safely(async e=>{
 e.preventDefault();
 const f=e.target;
 if(f.id==='quotationForm'){
  for(const input of f.elements)if(input.name)syncDraft(input);
  await saveQuotation(draft);resetDeskSearch('quotes');previewQuotation(draft.id);inform('Quotation saved');
 }else if(f.id==='profileForm'){
  const profile=formObject(f);
  if(!profile.brand)throw Error('Enter your business name.');
  await commit({profile});inform('Business details saved');
 }else if(f.id==='ticketStatus')await updateTicket(f);
}));
window.addEventListener('beforeunload',e=>{if(quoteDirty||saving){e.preventDefault();e.returnValue=''}});
const paperStyles=`
.quote-paper,.quote-paper *{box-sizing:border-box}
.quote-paper{max-width:875px;margin:auto;padding:clamp(22px,4vw,54px);background:white;font:15px/1.48 Arial,sans-serif;color:#203b30;overflow-wrap:anywhere;text-align:left}
.quote-paper h2,.quote-paper h3,.quote-paper h4,.quote-paper p{margin:0;font-weight:400;letter-spacing:0;white-space:pre-line}
.quote-paper h2,.quote-paper h3{font-family:Georgia,serif}
.quote-paper h2{font-size:32px;line-height:1.1;margin-bottom:10px}
.quote-paper h3{font-size:23px;line-height:1.2;margin-bottom:6px}
.quote-paper h4{font-size:17px;margin-bottom:8px;font-weight:bold}
.quote-paper small,.quote-paper p{font-size:14px;color:#4c6157}
.quote-paper .paper-top,.quote-paper .paper-info,.quote-paper .paper-label,.quote-paper .paper-line,.quote-paper .pair{display:flex;align-items:start;justify-content:space-between;gap:14px;flex-wrap:nowrap}
.paper-top{border-bottom:2px solid #164735;padding-bottom:24px}
.paper-top strong{font:23px Georgia,serif}
.paper-top>div:last-child,.paper-info>div:last-child{text-align:right;flex-shrink:0}
.paper-info{margin:25px 0 32px}
.paper-info small{display:block;margin-bottom:3px}
.paper-info p+small{margin-top:8px}
.paper-label{padding:10px 12px;background:#ecf2eb;margin-top:20px;break-after:avoid}
.paper-line{border-bottom:1px solid #e1e7df;padding:14px 0;break-inside:avoid}
.paper-line img{width:15%;max-width:98px;aspect-ratio:1.25;object-fit:cover;border-radius:6px}
.paper-desc{flex:1;min-width:0}
.paper-desc p{margin-top:4px}
.paper-desc small{display:block;margin-top:5px}
.quote-paper .quote-totals{margin:26px 0 26px auto;max-width:340px;break-inside:avoid}
.quote-paper .quote-totals .pair{margin-top:8px}
.quote-paper .q-total{font-size:19px;border-top:1px solid #9daea4;padding-top:12px}
.quote-paper .q-balance{font-weight:bold}
.paper-terms{border-top:1px solid #e1e7df;padding-top:20px}
.paper-terms h4{break-after:avoid}
@media(max-width:540px){
 .quote-paper h2{font-size:25px}.quote-paper h3,.paper-top strong{font-size:20px}
 .quote-paper .paper-top,.quote-paper .paper-info{flex-direction:column}
 .paper-info>div:last-child,.paper-top>div:last-child{text-align:left}
 .quote-paper .paper-line{gap:8px;flex-wrap:wrap}.paper-desc{min-width:120px}
}
@media print{
 .quote-paper{padding:0;font-size:11pt;max-width:none;print-color-adjust:exact}
 .quote-paper .paper-group{margin-top:12px}
 .quote-paper .paper-line img{max-width:72px}
 .quote-paper .paper-label{border-block:1px solid #a1b8a1}
 body{background:white!important}
 @page{margin:16mm}
}`;
const paperCSS=document.createElement('style');
paperCSS.textContent=paperStyles;document.head.append(paperCSS);
