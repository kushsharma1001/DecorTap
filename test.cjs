// Offline logic tests. No browser or network needed.
const fs=require("node:fs"),vm=require("node:vm"),assert=require("node:assert/strict"),path=require('node:path');
const root=path.join(__dirname,'dist');
const code=name=>fs.readFileSync(path.join(root,name),'utf8');
let data={};
class FormDataMock extends Array {
 static get [Symbol.species](){return Array}
 constructor(form){super();for(const [k,v] of Object.entries(form.fields))for(const item of [v].flat())this.push([k,String(item)])}
 getAll(k){return this.filter(([n])=>n===k).map(([,v])=>v)}
}
function createMock(){
 const map=new Map();
 function node(key){
  if(map.has(key))return map.get(key);
  const obj={key,innerHTML:'',textContent:'',listeners:{},dataset:{},value:'',open:false,src:'assets/lake.webp',elements:{qty:{value:1},fn:{value:'Shaadi'},customFn:{setCustomValidity(){}}},
   addEventListener(k,v){this.listeners[k]=v},setAttribute(k,v){this[k]=v},getAttribute(k){return this[k]},
   showModal(){this.open=true},close(){this.open=false},prepend(){},append(){},focus(){},scrollIntoView(){},remove(){},classList:{add(){},remove(){},toggle(){}}};
  map.set(key,obj);return obj;
 }
 const doc=node('document');doc.body=node('body');doc.querySelector=node;doc.querySelectorAll=(q)=>q.includes('input[name="parts"]')?['midnight','led','dj'].map(value=>({value})):[];
 const win=node('window');
 const ctx={assert,console,document:doc,window:win,navigator:{},localStorage:{setItem(k,v){data[k]=v},getItem(k){return data[k]||null},removeItem(k){delete data[k]}},FormData:FormDataMock,
 setTimeout(){},clearTimeout(){},exists:name=>fs.existsSync(path.join(root,name))};
 vm.createContext(ctx);
 vm.runInContext(code('catalogue.js')+'\n'+code('app.js'),ctx);
 return src=>vm.runInContext(src,ctx);
}
const t=createMock();
t(`
const submit=(id,fields)=>panel.listeners.submit({preventDefault(){},target:{id,fields,elements:{}}});
const matches=(o='Wedding',c=[],f='',q='',fil=defaults(),v='products')=>getMatches(o,v,c,f,q,fil);
assert.equal(occasion,'Wedding');assert.equal(products.length,41);
assert.equal(Object.keys(lookup).length,products.length+collections.length);
for(const d of Object.values(lookup)){
 assert.ok(exists(pic(d)),d.id);
 assert.ok(d.price>0);assert.ok(d.colors.every(c=>swatches[c]));
 assert.ok(!d.occasion||occasions[d.occasion].functions.includes(d.fn),d.id);
 assert.ok(card(d).includes(d.id));
 if(d.parts)assert.equal(d.price,d.parts.reduce((s,p)=>s+p.price,0));
}
for(const o of Object.keys(occasions)){
 actions.occasion(o);
 for(let i=1;i<categories.length;i++)if(i!==8||o==='Wedding')assert.ok(matches(o,[i]).length,o+' '+categories[i]);
 for(const f of occasions[o].functions)assert.ok(matches(o,[],f).length,o+' '+f);
 for(const v of ['products','bundles']){
  for(const d of matches(o,[],'','',defaults(),v)){
   actions.look(d.id);assert.ok(content.innerHTML.includes('Add to plan'),d.name);shut();
  }
 }
}
assert.equal(matches('Wedding',[3]).length,4);
assert.equal(matches('Wedding',[6]).length,2);
assert.equal(matches('Wedding',[],'','mehendi').length,matches('Wedding',[],'','mehandi').length);
assert.equal(matches('Wedding',[],'','chair',{...defaults(),max:200})[0].id,'goldchair');
assert.ok(matches('Birthday',[],'','safari').length);
assert.ok(matches('Anniversary',[],'','Jubilee').length);
assert.equal(matches('Wedding',[],'','nonexistent').length,0);
assert.equal(matches('Wedding',[],'','',{...defaults(),order:'low'})[0].price,160);
actions.occasion('Wedding');actions.filters();
submit('filterForm',{min:100,max:400,colour:['Gold','White'],order:'low'});
assert.ok($('#grid').innerHTML.includes('Gold Chiavari'));actions.reset();
actions.save('goldchair');assert.equal(plan.saved.length,1);
actions.saved();assert.ok(content.innerHTML.includes('Gold Chiavari'));
actions.look('goldchair');
submit('itemForm',{fn:'Shaadi',qty:100,palette:'Pastels',notes:'<img src=x onerror="x()">',link:'https://example.org/'});
assert.equal(total(),16000);assert.equal(plan.lines.length,1);assert.equal(panelMode,'added');
actions.plan();assert.ok(content.innerHTML.includes('&lt;img'));assert.ok(!content.innerHTML.includes('<img src=x'));
actions.edit(plan.lines[0].key);submit('itemForm',{fn:'Shaadi',qty:125,palette:'Pastels',notes:'Cream seats',link:''});
assert.equal(plan.lines.length,1);assert.equal(total(),20000);
actions.function('Shaadi');submit('functionForm',{date:'2027-03-05',time:'17:00',guests:125,venue:'Venue A',setting:'Indoors',notes:'North gate'});
actions.info();submit('infoForm',{name:'Test Customer',budget:300000,city:'Test city',phone:'',notes:''});
actions.look('set-midnight');submit('itemForm',{fn:'Sangeet',qty:1,parts:['midnight','led'],palette:'Vibrant',notes:'Warm lights',link:''});
assert.equal(total(),182000);assert.equal(plan.lines.length,3);assert.equal(groups().length,2);
actions.plan();actions.custom();submit('itemForm',{name:'Custom sign',fn:'__other',customFn:'Welcome dinner',qty:1,notes:'Wood and brass',link:''});
assert.equal(customCount(),1);assert.equal(total(),182000);assert.equal(groups().length,3);assert.ok(briefText().includes('1,82,000'));
actions.review();assert.ok(content.innerHTML.includes('Test city'));assert.ok(content.innerHTML.includes('Welcome dinner'));assert.ok(content.innerHTML.includes('125 guests'));assert.ok(content.innerHTML.includes('Warm lights'));
shut();actions.occasion('Birthday');assert.equal(plan.lines.length,0);assert.equal(plan.saved.length,0);
actions.plan();actions.function('Cake cutting');submit('functionForm',{venue:'Garden',guests:'48'});assert.equal(fn,'Cake cutting');
actions.look('princess');submit('itemForm',{fn:'Cake cutting',qty:1,notes:'',link:''});assert.equal(total(),22000);
shut();actions.occasion('Anniversary');actions.look('amour');submit('itemForm',{fn:'Dinner',qty:1,notes:'',link:''});assert.equal(total(),29000);
actions.plan();actions.remove(plan.lines[0].key);actions.confirmRemove();assert.equal(total(),0);assert.equal(plan.lines.length,0);
shut();actions.occasion('Wedding');assert.equal(total(),182000);
console.log(products.length, 'products,', collections.length, 'collections across three occasions.');
console.log('Selected products, category and colour filters, shortlist, editing, custom requests, quantity arithmetic, function details and brief generation passed.');
`);
const restored=createMock();
restored(`
assert.equal(total(),182000);assert.equal(plan.saved[0],'goldchair');
assert.equal(groups()[0].details.includes('North gate'),true);
actions.occasion('Birthday');assert.equal(total(),22000);actions.confirmClear();assert.equal(occasion,'Wedding');assert.equal(total(),0);assert.equal(plan.saved.length,0);
console.log('Restoration, independent occasion plans and clearing saved data passed.');
`);

