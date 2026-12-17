"use strict";
const $=s=>document.querySelector(s), $$=s=>Array.from(document.querySelectorAll(s));
const escapeHTML=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const h=escapeHTML;
let storageKey=typeof publicKey==='string'?publicKey:'decor-tap-plans-v1';
const blankPlan=()=>({info:{},functions:{},lines:[],saved:[]});
const fresh=()=>({occasion:'Wedding',plans:Object.fromEntries(Object.keys(occasions).map(k=>[k,blankPlan()]))});
const defaults=()=>({min:'',max:'',order:'featured',colors:[]});
let state=fresh(), persistent=true;
const hostedCatalogue=typeof location!=='undefined'&&['https:','http:'].includes(location.protocol)&&typeof catalogueOnly==='undefined';
function readPlans(){
 try{
 const old=JSON.parse(localStorage.getItem(storageKey));
 if(old&&Object.hasOwn(occasions,old.occasion)&&Object.keys(occasions).every(k=>Array.isArray(old.plans[k].lines)&&Array.isArray(old.plans[k].saved)))state=old;
 }catch{persistent=false}
}
if(!hostedCatalogue)readPlans();
else storageKey='';
function useAccountStorage(key){
 storageKey='decor-tap-accounts-'+key;
 state=fresh();readPlans();
 occasion=state.occasion;plan=state.plans[occasion];
}
let occasion=state.occasion, plan=state.plans[occasion], view='products', cats=[], fn='', search='', filters=defaults(), limit=12;
let panelMode='',returnTo='', lastFocus, timer, itemSession, removing;
const panel=$('#panel'), content=$('#content'), toast=$('#notifications');
const total=()=>plan.lines.reduce((sum,l)=>sum+(lookup[l.id]?.price||0)*l.qty,0);
const amount=l=>l.id==='custom'?'Quote needed':money(lookup[l.id].price*l.qty);
const customCount=()=>plan.lines.filter(l=>l.id==='custom').length;
const totalName=()=>customCount()?'Priced items':'Estimated total';
const functions=()=>[...new Set([...occasions[occasion].functions,...Object.keys(plan.functions),...plan.lines.map(l=>l.fn)])];
const uid=()=>Date.now().toString(36)+Math.random().toString(36).slice(2,9);
const originalHero=$('.scenery').getAttribute('src');
const pic=d=>d.photo|| (typeof assetFor==='function'?assetFor(d.image||d.id):'assets/'+(d.image||d.id)+'.webp');
const btn=(act,text,cls='btn outline',attrs='')=>`<button type="button" class="${cls}" data-act="${act}" ${attrs}>${text}</button>`;
const ibtn=(act,ic,label,attrs='',cls='round')=>btn(act,icon(ic),cls,`aria-label="${h(label)}" title="${h(label)}" ${attrs}`);
const option=(label,value,selected)=>`<option value="${h(value)}" ${selected===value?'selected':''}>${h(label)}</option>`;
const select=(name,options,value,attrs='')=>`<span class="selectbox"><select name="${name}" ${attrs}>${options.map(k=>Array.isArray(k)?option(k[0],k[1],value):option(k,k,value)).join('')}</select>${icon('down',16)}</span>`;
const field=(label,name,value='',placeholder='',type='text',attrs='')=>`<label class="field">${h(label)}<input type="${type}" name="${name}" value="${h(value)}" placeholder="${h(placeholder)}" maxlength="140" ${attrs}></label>`;
const notes=(label,value,placeholder)=>`<label class="field">${h(label)}<textarea name="notes" rows="3" maxlength="1400" placeholder="${h(placeholder)}">${h(value)}</textarea></label>`;
const formObject=form=>Object.fromEntries([...new FormData(form)].filter(([,v])=>typeof v==='string').map(([k,v])=>[k,v.trim()]));
const moneyLine=d=>money(d.price)+(d.unit==='setup'||d.unit==='collection'?'':` <small>/ ${h(d.unit)}</small>`);
function inform(text){
 clearTimeout(timer);toast.textContent=text;toast.classList.add('visible');
 timer=setTimeout(()=>toast.classList.remove('visible'),2600);
}
function persist(){
 state.occasion=occasion;if(!storageKey)return;
 try{localStorage.setItem(storageKey,JSON.stringify(state));persistent=true}catch{persistent=false}
 counts();
}
function counts(){
 $('#savedNum').textContent=plan.saved.length||'';
 $('#planNum').textContent=plan.lines.length||'';
 $('.hero-copy button').textContent=plan.lines.length?'Continue planning':'Start planning';
 $('.saved-link').setAttribute('aria-label',`Saved ideas, ${plan.saved.length}`);
}
function header(){
 $('#navigation').innerHTML=Object.keys(occasions).map(o=>btn('occasion',icon(o,21)+o,'navitem',`data-id="${o}" aria-pressed="${o===occasion}"`)).join('');
 $('#headline').textContent=occasion+' décor';
 $('#subline').textContent=occasions[occasion].line;
 const main=lookup[occasions[occasion].hero];
 const d=available(main,occasion)?main:products.find(p=>available(p,occasion))||main;
 $('#heroView').hidden=!available(d,occasion);
 $('.scenery').src=occasion==='Wedding'&&d===main&&!d.photo?originalHero:pic(d);
 $('.scenery').alt=d.description;
 $('.hero').classList.toggle('alt',occasion!=='Wedding'||!!d.photo||d!==main);
 $('#heroView').dataset.id=d.id;
 counts();
}
function navCats(){
 const offset=$('#categories').scrollLeft;
 $('#categories').innerHTML=categories.map((name,i)=>{
  if(i===8&&occasion!=='Wedding'&&!products.some(p=>p.kind===8&&available(p,occasion)))return '';
  const on=i===0?!cats.length:cats.includes(i);
  return btn('cat',icon(catIcons[i],21)+`<span>${name}</span>`,'category',`data-id="${i}" aria-pressed="${on}"`)
 }).join('');
 $('#categories').scrollLeft=offset;$('#resetCats').hidden=!cats.length;
 $('#functionFilter').innerHTML=option('All functions','',fn)+functions().map(f=>option(f,f,fn)).join('');
}
function saveButton(d,cls='save'){
 const on=plan.saved.includes(d.id);
 return btn('save',icon('heart',20,on),cls,`data-id="${d.id}" aria-pressed="${on}" aria-label="${on?'Unsave':'Save'} ${h(d.name)}"`);
}
function card(d){
 const inPlan=plan.lines.some(l=>l.id===d.id);
 return `<article class="card"><button type="button" class="open-card" data-act="look" data-id="${d.id}">
 <span class="photo"><img loading="lazy" decoding="async" src="${pic(d)}" alt="${h(d.description)}" width="754" height="498">${d.parts?`<span class="part-count">${d.parts.length} items</span>`:inPlan?'<span class="part-count">In plan</span>':''}</span>
 <span class="caption"><strong>${h(d.name)}</strong><span class="price">${moneyLine(d)}</span></span></button>
 ${saveButton(d)}${ibtn('look','plus','Customise '+d.name,'data-id="'+d.id+'"','round add')}</article>`;
}
function showGrid(){
 const matches=getMatches(occasion,view,cats,fn,search,filters);
 const active=[...filters.colors];
 if(filters.min)active.push('From '+money(Number(filters.min)));
 if(filters.max)active.push('Up to '+money(Number(filters.max)));
 if(filters.order!=='featured')active.push(filters.order==='low'?'Price low to high':'Price high to low');
 $('#tags').innerHTML=active.length?active.map(a=>`<span>${h(a)}</span>`).join('')+btn('clearFilter','Clear filters','text-action'):'';
 $('#filterNum').textContent=active.length||'';
 $$('.seg button').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.act===view)));
 $('#grid').innerHTML=matches.length?matches.slice(0,limit).map(card).join(''):`<div class="empty">${icon('search',32)}<h3>No matching ${view==='products'?'products':'collections'}</h3><p>Try another category, or tell your planner what you need.</p>${btn('reset','Show all products','btn primary')} ${btn('custom','Custom request')}</div>`;
 $('#resultCount').textContent=matches.length+' matches';
 $('#more').innerHTML=matches.length>limit?btn('more','Show more '+(view==='products'?'products':'collections')+icon('down',16)):'';
}
function refresh(){limit=12;navCats();showGrid()}
function reset(){view='products';filters=defaults();fn='';cats=[];search='';$('#search').value='';refresh()}
function browse(){shut();$('#explore').scrollIntoView({block:'start'})}
function popup(title,body,foot='',mode='',form='',cls=''){
 if(!panel.open){lastFocus=document.activeElement;panel.showModal();document.body.classList.add('locked')}
 panelMode=mode;panel.className=cls;
 panel.prepend(toast);
 const parent=form?'form':'div';
 content.innerHTML=`<${parent} class="sheet" ${form?'id="'+form+'" method="post"':''}><div class="sheet-head"><h2 id="panel-title" tabindex="-1">${h(title)}</h2>${ibtn('close','close','Close')}</div>
 <div class="sheet-body">${body}</div>${foot?`<div class="sheet-foot">${foot}</div>`:''}</${parent}>`;
 $('#panel-title').focus({preventScroll:true});
}
function shut(){
 if(!panel.open)return;
 document.body.append(toast);panel.close();document.body.classList.remove('locked');
 content.innerHTML='';panelMode='';returnTo='';
 if(lastFocus?.isConnected)lastFocus.focus({preventScroll:true});
}
function openFilters(){
 popup('Filters',`<div class="stack">
 <label class="field">Sort by${select('order',[['Featured','featured'],['Price low to high','low'],['Price high to low','high']],filters.order)}</label>
 <div class="columns">${field('Min. price (₹)','min',filters.min,'0','number','min="0" max="99999999"') }${field('Max. price (₹)','max',filters.max,'Any','number','min="1" max="99999999"')}</div>
 <fieldset><legend>Colours</legend><div class="chipset">${Object.keys(swatches).map(c=>`<label class="chip"><input type="checkbox" name="colour" value="${c}" ${filters.colors.includes(c)?'checked':''}><span><i style="background:${swatches[c]}"></i>${c}</span></label>`).join('')}</div></fieldset></div>`,
 btn('clearFilter','Reset','text-action')+'<button class="btn primary">Apply filters</button>','filters','filterForm');
}
function saved(){
 const ideas=plan.saved.map(id=>lookup[id]).filter(d=>d&&available(d,occasion));
 popup('Saved ideas',ideas.length?`<p class="intro">Your shortlist for this ${occasion.toLowerCase()}. Choose an idea to customise it.</p><div class="collection compact">${ideas.map(card).join('')}</div>`:`<div class="empty">${icon('heart',32)}<h3>Save an idea for later</h3><p>Tap the heart on a product or collection to keep it here.</p></div>`,btn('browse','Explore décor','btn primary wide'),'saved','','broad');
}
function showItem(id,editing=null){
 const d=lookup[id], custom=id==='custom', source=editing?'plan':panelMode;
 returnTo=source;
 const q=editing?.qty||1;
 const currentFn=editing?.fn||fn||preferred(d||{},occasion)||plan.info.start||(occasion==='Wedding'?'Shaadi':occasions[occasion].functions[0]);
 itemSession={id,editing,custom,photo:editing?.photo||'',loading:false};
 const detail=custom?`<p class="intro">Describe an item or idea you’d like your planner to source.</p>${field('Request name','name',editing?.name,'e.g. Floral welcome sign','text','required pattern=".*\\S.*"')}`:
 `<div class="itemPhoto"><img src="${pic(d)}" alt="${h(d.description)}">${saveButton(d)}</div>
 <div class="pair"><strong>${d.parts?'Collection':categories[d.kind]}</strong><strong>${moneyLine(d)}</strong></div>
 <p class="intro">${h(d.description)}</p>`;
 const parts=d?.parts?`<fieldset><legend>Products in this collection</legend>${d.parts.map(p=>`<label class="part"><input type="checkbox" name="parts" value="${p.id}" checked><img alt="" src="${pic(p)}"><span>${h(p.name)}</span><span>${money(p.price)}</span></label>`).join('')}</fieldset>`:'';
 const choose=`<label class="field">Function${select('fn',[...functions(),['Other function…','__other']],currentFn)}</label>
 <div id="customFn" hidden>${field('Function name','customFn','','e.g. Welcome lunch')}</div>`;
 const counter=`<div class="counter-field"><label for="qty">Quantity</label><div class="counter">${ibtn('dec','minus','Decrease quantity')}<input id="qty" type="number" name="qty" value="${q}" min="1" max="10000" required inputmode="numeric">${ibtn('inc','plus','Increase quantity')}</div></div>`;
 const suggestions=d?.kind===3?'e.g. White covers, sage ties':d?.kind===6?'e.g. For 200 guests, 3 wireless mics':d?.kind===7?'e.g. 16 × 16 ft, warm white edge lights':d?.kind===5?'e.g. 40 ft aisle, 5 ft wide':'Colours, flowers, dimensions or setup instructions';
 const colours=d&&d.kind!==6?`<div><div class="label">Colour preference</div><div class="chipset palettes">${['As shown','Pastels','Vibrant','Neutral','Traditional'].map((c,i)=>`<label class="chip"><input type="radio" name="palette" value="${c}" ${(editing?.palette||'As shown')===c?'checked':''}><span>${!i?'<i style="background:'+swatches[d.colors[0]]+'"></i>':''}${c}</span></label>`).join('')}</div></div>`:'';
 const special=d?.kind===6?field('Duration (hours)','spec',editing?.spec,'e.g. 5','number','min="1" max="999"'):d&&[1,2,5,7,8].includes(d.kind)?field('Preferred dimensions','spec',editing?.spec,'e.g. 16 × 12 ft'):'';
 popup(custom?'Custom request':d.name,`<div class="stack">${detail}${parts}<div class="choiceRow">${choose}${counter}</div>
 ${colours}${special}${notes('Special requests',editing?.notes,suggestions)}
 <div class="refBox"><label class="field">Reference photo (optional)<input id="refFile" type="file" accept="image/jpeg,image/png,image/webp"></label>
 <div id="refPreview" role="status"></div><p class="hint">A small copy stays in this browser and appears in your visual brief. Text messages include the link below instead.</p></div>
 ${field('Reference link (optional)','link',editing?.link,'https://…','url','pattern="https?://.+"')}
 <p class="hint">Sample prices only. Your planner will confirm customisations and the final quote.</p></div>`,
 `<span class="subtotal" aria-live="polite" id="itemSum"></span><button class="btn primary" id="addItem">${editing?'Save changes':'Add to plan'}</button>`,'item','itemForm');
 renderRef();updateItem();
}
function renderRef(message=''){
 const ref=itemSession.photo;
 $('#refPreview').innerHTML=message?'<p>'+h(message)+'</p>':ref?'<div class="pair"><img class="reference" alt="Your reference" src="'+h(ref)+'">'+btn('dropRef','Remove photo','text-action remove')+'</div>':'';
}
async function prepareRef(file){
 const session=itemSession;
 if(!file)return;
 const fileInput=$('#refFile');
 if(file.size>16*1024*1024||!['image/jpeg','image/png','image/webp'].includes(file.type)){
  fileInput.value='';inform('Choose a JPG, PNG or WebP up to 16 MB.');return;
 }
 session.loading=true;fileInput.disabled=true;
 renderRef('Preparing photo…');updateItem();
 const url=URL.createObjectURL(file);
 try{
  const img=new Image();img.src=url;await img.decode();
  if(!img.naturalWidth||!img.naturalHeight)throw Error();
  const canvas=document.createElement('canvas'),ctx=canvas.getContext('2d');
  const scale=Math.min(1,880/Math.max(img.naturalWidth,img.naturalHeight));
  canvas.width=Math.max(1,Math.round(img.naturalWidth*scale));canvas.height=Math.max(1,Math.round(img.naturalHeight*scale));
  ctx.fillStyle='#ffffff';ctx.fillRect(0,0,canvas.width,canvas.height);ctx.drawImage(img,0,0,canvas.width,canvas.height);
  session.photo=canvas.toDataURL('image/jpeg',.76);
 }catch{if(itemSession===session&&panelMode==='item')inform('Unable to read that photo. Try a different JPG or PNG.')}
 finally{
  URL.revokeObjectURL(url);session.loading=false;
  if(itemSession===session&&panelMode==='item'){fileInput.value='';fileInput.disabled=false;renderRef();updateItem()}
 }
}
function updateItem(){
 const {id,custom}=itemSession,d=lookup[id],f=$('#itemForm');
 const q=Number(f.elements.qty.value)||0, other=f.elements.fn.value==='__other';
 const chosen=d?.parts?$$('input[name="parts"]:checked').map(c=>lookup[c.value]):[d];
 $('#customFn').hidden=!other;
 f.elements.customFn.required=other;if(!other)f.elements.customFn.setCustomValidity('');
 $('#itemSum').textContent=custom?'Quote needed':money(q*chosen.reduce((sum,p)=>sum+p.price,0));
 $('#addItem').disabled=!chosen.length||itemSession.loading;
}
function submitItem(form){
 if(itemSession.loading)return;
 const {id,editing,custom}=itemSession;
 const obj=formObject(form);
 let label=obj.fn==='__other'?obj.customFn:obj.fn;
 if(!label||label==='__other'||['__proto__','constructor','prototype'].includes(label)){
  form.elements.customFn.setCustomValidity('Enter a function name.');form.elements.customFn.reportValidity();return;
 }
 label=functions().find(f=>f.toLowerCase()===label.toLowerCase())||label;
 const ids=lookup[id]?.parts?new FormData(form).getAll('parts'):[id];
 if(!ids.length)return;
 const lines=ids.map((pid,index)=>({photo:index===0?itemSession.photo:'',key:editing?.key||uid(),id:pid,name:custom?obj.name:lookup[pid].name,fn:label,qty:Number(obj.qty),notes:obj.notes,link:obj.link,palette:obj.palette||'',spec:obj.spec||''}));
 if(editing)plan.lines=plan.lines.map(l=>l.key===editing.key?lines[0]:l);
 else plan.lines.push(...lines);
 persist();navCats();showGrid();
 if(!persistent){showPlan();inform('Storage full or unavailable. Download your brief before closing.')}
 else if(editing||returnTo==='plan'||custom)showPlan();
 else {
  popup('Added to your plan',`<p class="intro">${h(label)} · ${h(occasion)}</p>${lines.map(l=>lineHTML(l,false)).join('')}${summaryHTML()}`,btn('continue','Keep browsing','btn outline')+btn('plan','View plan','btn primary'),'added');
 }
}

function dateText(v){return v?new Date(v+'T12:00:00').toLocaleDateString('en-IN',{day:'numeric',month:'short',year:'numeric'}):''}
function specifics(l){
 return [l.palette&&l.palette!=='As shown'?'Colours: '+l.palette:'',l.spec?lookup[l.id]?.kind===6?'Duration: '+l.spec+' hours':'Dimensions: '+l.spec:'',l.notes,l.link].filter(Boolean)
}
function lineHTML(l,edit=true){
 const d=lookup[l.id], extra=specifics(l);
 return `<article class="line">
 ${d?`<img alt="" src="${pic(d)}">`:`<span class="custom-icon">${icon('edit')}</span>`}
 <div class="line-text"><div class="pair"><strong>${h(l.name)}</strong><b>${amount(l)}</b></div>
 <div class="hint">Qty ${l.qty}${d?' × '+money(d.price):''}</div>
 ${extra.map(s=>`<p>${h(s)}</p>`).join('')}
 ${l.photo?.startsWith('data:image/jpeg;base64,')?'<p class="hint">Customer reference</p><img class="reference" alt="Customer reference" width="180" style="max-width:100%;height:auto" src="'+h(l.photo)+'">':''}
 ${edit?`<div class="edit-actions">${btn('edit','Edit','text-action',`data-id="${l.key}"`)}${btn('remove','Remove','text-action remove',`data-id="${l.key}"`)}</div>`:''}</div></article>`
}
function summaryHTML(){
 return `<div class="summary"><div class="pair"><strong>${totalName()}</strong><strong>${money(total())}</strong></div>
 <p class="hint">Sample prices only.${customCount()?' Custom requests need a separate quote.':''} Final costs depend on your planner’s quote.</p></div>`;
}
function infoText(){
 const i=plan.info;
 return [i.name,i.phone,i.city,i.budget?'Budget '+money(+i.budget):'',i.notes].filter(Boolean);
}
function groups(){
 const keys=functions().filter(f=>Object.hasOwn(plan.functions,f)||plan.lines.some(l=>l.fn===f));
 return keys.map(f=>{
  const meta=Object.hasOwn(plan.functions,f)?plan.functions[f]:{};
  const entries=plan.lines.filter(l=>l.fn===f);
  return {f,meta,entries,subtotal:entries.reduce((s,l)=>s+(lookup[l.id]?.price||0)*l.qty,0),
   details:[dateText(meta.date),meta.time,meta.venue,meta.setting,meta.guests?meta.guests+' guests':'',meta.notes].filter(Boolean)}
 }).sort((a,b)=>(a.meta.date||'z').localeCompare(b.meta.date||'z'));
}
function showPlan(){
 const filled=plan.lines.length>0, info=infoText();
 const accountAction=typeof viewer!=='undefined'&&viewer?btn('mySubmissions',icon('inbox',17)+' My submissions','text-action history-link'):'';
 const head=accountAction+`<div class="pair"><strong>${occasion} details</strong>${btn('info',info.length?'Edit':'Add details','text-action')}</div>
 <p class="intro wrapany">${info.length?info.map(h).join(' · '):'Add your name, contact details, city and budget.'}</p>`;
 const g=groups().map(({f,entries,details,subtotal})=>`<section class="group">
 <div class="pair"><h3>${h(f)}</h3>${btn('function',details.length?'Edit details':'Add date & venue','text-action',`data-id="${h(f)}"`)}</div>
 ${details.length?`<p class="hint wrapany">${details.map(h).join(' · ')}</p>`:''}
 ${entries.map(l=>lineHTML(l)).join('')}
 <div class="pair groupFoot">${btn('browseFn',icon('plus',16)+' Add products','text-action',`data-id="${h(f)}"`)}
 ${entries.length?`<b>${money(subtotal)}</b>`:btn('removeFn','Remove function','text-action remove',`data-id="${h(f)}"`)}</div></section>`).join('');
 const empty=`<div class="empty"><h3>Which function are you planning?</h3><p>Pick a function to start exploring décor for your ${occasion.toLowerCase()}.</p><div class="chipset">${functions().map(f=>btn('function',h(f),'btn outline small',`data-id="${h(f)}"`)).join('')}</div></div>`;
 const controls=`<div class="planExtras">${btn('function',icon('plus',17)+' Add function','text-action') }${btn('custom',icon('edit',16)+' Custom request','text-action')}</div>`;
 const foot=filled?btn('browse','Add more')+btn('review','Review & share','btn primary'):btn('browse','Explore décor','btn primary wide');
 popup('My plan',head+(g||empty)+controls+(filled?summaryHTML():'')+`<p class="hint">${persistent?'Saved in this browser. Each occasion has its own plan.':'Storage is unavailable. Download your brief before closing this page.'}</p>`,foot,'plan');
}
function openInfo(){
 const i=plan.info;
 popup(occasion+' details',`<div class="stack"><p class="intro">These optional details appear in your event brief.${hostedCatalogue?' They do not change your account.':''}</p>
 ${field('Name for this event','name',i.name,'Name or couple’s names','text','autocomplete="name"')}
 ${field('Contact phone or email for this event','phone',i.phone,'How can your planner reach you?')}
 ${field('City','city',i.city,'e.g. Jaipur')}
 ${field('Total décor budget (₹)','budget',i.budget,'e.g. 300000','number','min="0" max="999999999"')}
 ${notes('Overall preferences',i.notes,'Colour theme, access needs or other requests')}</div>`,
 btn('plan','Back','text-action')+'<button class="btn primary">Save details</button>','info','infoForm');
}
let editingFn='';
function functionForm(name=''){
 editingFn=name;
 const m=Object.hasOwn(plan.functions,name)?plan.functions[name]:{};
 const opts=functions().filter(f=>!groups().some(g=>g.f===f));
 popup(name||'Add function',`<div class="stack">
 ${name?'':`<label class="field">Function${select('fn',[...opts,['Other function…','__other']],opts[0]||'__other')}</label><div id="extraName" ${opts.length?'hidden':''}>${field('Function name','newFn','','Function name','text',opts.length?'':'required')}</div>`}
 <p class="intro">Add what you know now. You can fill in the rest later.</p>
 <div class="columns">${field('Date','date',m.date,'','date') }${field('Start time','time',m.time,'','time')}</div>
 ${field('Venue','venue',m.venue,'Venue and location')}
 <div class="columns"><label class="field">Setting${select('setting',[['Undecided',''],'Indoors','Outdoors','Both'],m.setting||'')}</label>${field('Guests','guests',m.guests,'e.g. 200','number','min="1" max="1000000"')}</div>
 ${notes('Function notes',m.notes,'Setup time, theme, seating layout or access needs')}</div>`,
 btn('plan','Back','text-action')+'<button class="btn primary">'+(Object.hasOwn(plan.functions,name)||plan.lines.some(l=>l.fn===name)?'Save details':'Save & browse')+'</button>','function','functionForm');
}
function saveFunction(form){
 const raw=formObject(form);
 const name=editingFn||(raw.fn==='__other'?raw.newFn:raw.fn);
 if(!name||['__other','constructor','prototype','__proto__'].includes(name)||(!editingFn&&groups().some(g=>g.f.toLowerCase()===name.toLowerCase()))){
  form.elements.newFn.setCustomValidity('Choose a new function name.');form.elements.newFn.reportValidity();return;
 }
 const key=functions().find(f=>f.toLowerCase()===name.toLowerCase())||name;
 const existing=Object.hasOwn(plan.functions,key)||plan.lines.some(l=>l.fn===key);
 const {fn:unused,newFn,...rest}=raw;
 plan.functions[key]=rest;
 plan.info.start=key;
 persist();navCats();
 if(existing)showPlan();else browseFor(key);
}
function browseFor(key){
 fn=key;search='';$('#search').value='';filters=defaults();cats=[];view='products';
 refresh();browse();
}
function briefText(){
 const bits=['Decor Tap | '+occasion+' décor brief',...infoText()];
 for(const g of groups()){
  bits.push('','— '+g.f+' —',...g.details);
  for(const l of g.entries){
   bits.push(l.name+' × '+l.qty+' · '+amount(l)+(l.photo?' (photo in visual brief)':''),...specifics(l));
  }
  bits.push('Subtotal: '+money(g.subtotal));
 }
 return bits.concat(['',totalName()+': '+money(total()),'Sample prices only. Please confirm availability and final pricing, including any custom requests.']).join('\n');
}
function reviewHTML(){
 return `<div class="brief"><div class="brief-brand">Decor Tap</div><h2>${occasion} décor brief</h2>
 ${infoText().map(t=>`<p>${h(t)}</p>`).join('')}
 ${groups().map(g=>`<section class="briefGroup"><div class="pair"><h3>${h(g.f)}</h3><b>${money(g.subtotal)}</b></div>
 ${g.details.map(t=>`<p>${h(t)}</p>`).join('')}${g.entries.map(l=>lineHTML(l,false)).join('')}</section>`).join('')}
 ${summaryHTML()}</div>`
}
function review(){
 const primary=typeof requestButton==='function'?requestButton():btn('close','Done','btn primary');
 popup('Review & share',reviewHTML()+`<div class="review-actions">${btn('visual',icon('download',17)+' Download visual brief','btn outline wide') }${btn('print',icon('print',17)+' Print / Save PDF','btn outline wide') }${btn('whatsapp',icon('share',17)+' Open in WhatsApp','btn outline wide') }${btn('copy',icon('copy',17)+' Copy text','btn outline wide') }${navigator.share?btn('share',icon('share',17)+' Share text','btn outline wide'):btn('text',icon('download',17)+' Download text','btn outline wide')}</div><p class="hint">The visual brief is an offline HTML file with photos. WhatsApp opens a text draft for you to review and address. Nothing is sent automatically.</p><div id="fallback"></div>`,btn('plan','Edit plan','text-action')+primary,'review');
}
function download(data,type,ext){
 const url=URL.createObjectURL(new Blob([data],{type:type+';charset=utf-8'})),a=document.createElement('a');
 a.href=url;a.download='Decor-Tap-'+occasion+'-Brief.'+ext;
 panel.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),20000);
}
async function visualBrief(){
 try{
  const el=document.createElement('div');el.innerHTML=reviewHTML();
  await Promise.all(Array.from(el.querySelectorAll('img')).map(async img=>{
   if(img.src.startsWith('data:'))return;
   if(typeof inlineImage==='function'){
    const embedded=inlineImage(img.getAttribute('src'));
    if(embedded){img.src=embedded;return}
   }
   const res=await fetch(img.src);if(!res.ok)throw Error();
   const b=await res.blob();
   img.src=await new Promise((ok,fail)=>{const reader=new FileReader();reader.onload=()=>ok(reader.result);reader.onerror=fail;reader.readAsDataURL(b)});
  }));
  const css='body{max-width:740px;margin:36px auto;padding:0 5vw;font:16px/1.45 system-ui;color:#183f33;overflow-wrap:anywhere}.brief-brand{font:600 28px Georgia}h2{font:38px Georgia;margin:12px 0}h3{font:30px Georgia;margin:0}p{margin:4px 0;white-space:pre-wrap}.line{display:flex;gap:18px;border-bottom:1px solid #ddd;padding:16px 0;break-inside:avoid}.line img{width:29%;object-fit:cover;border-radius:10px;aspect-ratio:1.5;align-self:start}.line-text{flex:1;min-width:0}.pair{display:flex;gap:8px;justify-content:space-between;flex-wrap:wrap;align-items:center}.briefGroup{margin:30px 0}.summary{padding:18px;background:#eef4ec;break-inside:avoid}.hint{color:#4e645a;font-size:14px}';
  download('<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Decor Tap | '+occasion+' brief</title><style>'+css+'</style><body>'+el.innerHTML+'</body></html>','text/html','html');
 }catch{inform('Unable to include photos. Use Print / Save PDF instead.')}
}
async function copyText(share=false){
 const text=briefText();
 try{
  if(share)await navigator.share({title:'My '+occasion+' décor plan',text});
  else{await navigator.clipboard.writeText(text);inform('Brief copied')}
 }catch(err){
  if(err.name==='AbortError')return;
  $('#fallback').innerHTML=`<label class="field">Select and copy your brief<textarea readonly rows="7">${h(text)}</textarea></label>`;
  $('#fallback textarea').select();
 }
}
function sendWhatsApp(){
 const message = briefText();
 const link = document.createElement('a');
 link.target='_blank';link.rel='noopener noreferrer';
 link.href='https://wa.me/?text='+encodeURIComponent(message);
 panel.append(link);link.click();link.remove();
}
function askRemove(l){
 removing=l;
 popup('Remove item?',`<p>Remove ${h(l.name)} from ${h(l.fn)}?</p>`,btn('plan','Cancel')+btn('confirmRemove','Remove','btn primary'),'ask');
}
const actions={
 occasion(id){
  if(id!==occasion){occasion=id;plan=state.plans[id];header();reset();$('#categories').scrollLeft=0;persist();$('#navigation [aria-pressed="true"]').focus({preventScroll:true})}
 },
 cat(id){
  const n=Number(id);cats=n===0?[]:cats.includes(n)?cats.filter(c=>c!==n):[...cats,n];
  refresh();$('#categories [data-id="'+id+'"]').focus({preventScroll:true});
 },
 resetCats(){cats=[];refresh()},
 products(){view='products';refresh()},bundles(){view='bundles';refresh()},
 look(id){showItem(id)},plan:showPlan,saved,filters:openFilters,info:openInfo,review,
 save(id,b){
  const on=plan.saved.includes(id);
  plan.saved=on?plan.saved.filter(x=>x!==id):plan.saved.concat(id);
  persist();
  $$('[data-act="save"][data-id="'+id+'"]').forEach(el=>{
   el.setAttribute('aria-pressed',String(!on));el.setAttribute('aria-label',(on?'Save ':'Unsave ')+lookup[id].name);el.innerHTML=icon('heart',20,!on)
  });
  if(panelMode==='saved'&&on)saved();
  inform(on?'Removed from saved':'Saved to your shortlist');
 },
 clearFilter(){filters=defaults();shut();refresh()},
 reset, browse, browseFn:browseFor, custom(){showItem('custom')},
 continue(){returnTo==='saved'?saved():browse()},
 close(){if(['item','added'].includes(panelMode)&&returnTo==='saved')saved();else if(['info','function','ask'].includes(panelMode)||panelMode==='item'&&returnTo==='plan')showPlan();else shut()},
 more(){const prev=limit;limit+=12;showGrid();$$('#grid .open-card')[prev]?.focus({preventScroll:true})},
 dropRef(){itemSession.photo='';$('#refFile').value='';renderRef()},
 dec(){const el=$('#qty');if(+el.value>1)el.stepDown();updateItem()},
 inc(){const el=$('#qty');if(+el.value<10000)el.stepUp();updateItem()},
 edit(id){const line=plan.lines.find(l=>l.key===id);showItem(line.id,line)},
 remove(id){askRemove(plan.lines.find(l=>l.key===id))},
 confirmRemove(){plan.lines=plan.lines.filter(l=>l.key!==removing.key);persist();navCats();showGrid();showPlan()},
 function(id){functionForm(id)},
 removeFn(id){delete plan.functions[id];if(fn===id)fn='';if(plan.info.start===id)delete plan.info.start;persist();refresh();showPlan()},
 visual:visualBrief,whatsapp:sendWhatsApp,share(){copyText(true)},copy(){copyText()},text(){download(briefText(),'text/plain','txt')},
 print(){$('#printable').innerHTML=reviewHTML();window.print()},
 clear(){popup('Clear my drafts?', '<p>This clears customer plans, saved ideas and contact details for all three occasions in this catalogue. Submitted enquiries remain available.</p>',btn('close','Cancel')+btn('confirmClear','Clear drafts','btn primary'),'clear')},
 confirmClear(){
  state=fresh();occasion=state.occasion;plan=state.plans[occasion];try{localStorage.removeItem(storageKey)}catch{}
  $('#printable').innerHTML='';shut();header();reset();inform('All plans and saved ideas cleared');
 }
};
document.addEventListener('click',ev=>{
 const b=ev.target.closest('button[data-act]');
 if(!b||b.disabled)return;
 const act=b.dataset.act;
 if(Object.hasOwn(actions,act))actions[act](b.dataset.id,b);
});
panel.addEventListener('cancel',e=>{e.preventDefault();actions.close()});
panel.addEventListener('click',e=>{if(e.target===panel){const r=panel.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)shut()}});
$('#search').addEventListener('input',e=>{search=e.target.value;limit=12;showGrid()});
$('#functionFilter').addEventListener('change',e=>{fn=e.target.value;limit=12;showGrid()});
panel.addEventListener('change',e=>{if(e.target.id==='refFile')prepareRef(e.target.files[0])});
panel.addEventListener('input',e=>{
 const f=e.target.form;
 if(!f)return;
 e.target.setCustomValidity('');
 if(f.id==='itemForm')updateItem();
 if(f.id==='filterForm')f.elements.max.setCustomValidity('');
 if(f.id==='functionForm'&&e.target.name==='fn'){
   const other=e.target.value==='__other';$('#extraName').hidden=!other;f.elements.newFn.required=other;f.elements.newFn.setCustomValidity('');
 }
});
panel.addEventListener('submit',ev=>{
 ev.preventDefault();
 const f=ev.target;
 if(f.id==='filterForm'){
  const values=formObject(f);
  if(values.max&&Number(values.min)>Number(values.max)){f.elements.max.setCustomValidity('Enter a maximum at least as high as the minimum.');f.elements.max.reportValidity();return}
  filters={min:values.min,max:values.max,order:values.order,colors:new FormData(f).getAll('colour')};
  shut();refresh();
 }else if(f.id==='itemForm')submitItem(f);
 else if(f.id==='infoForm'){plan.info={...plan.info,...formObject(f)};persist();showPlan()}
 else if(f.id==='functionForm')saveFunction(f);
});
window.addEventListener('afterprint',()=>{$('#printable').innerHTML=''});
$$('[data-icon]').forEach(el=>el.innerHTML=icon(el.dataset.icon,el.closest('.steps')?30:20));
if(typeof catalogueOnly==='undefined'&&!hostedCatalogue){header();reset()}

