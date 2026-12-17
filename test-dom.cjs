// In-process test harness for account screens and export.
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict'),path=require('node:path');
const src=f=>fs.readFileSync(path.join(__dirname,'dist',f),'utf8');
const extract=html=>html.slice(html.indexOf('<script>')+8,html.lastIndexOf('</script>'));
const cache=new Map();
function setup(source,customer=false,globals={}){
 const dom=new Map();
 function node(query){
  if(dom.has(query))return dom.get(query);
  const n={query,innerHTML:'',textContent:'',src:'assets/lake.webp',value:'',open:false,style:{},children:[],dataset:{},listeners:{},
   addEventListener(k,f){(this.listeners[k]??=[]).push(f)},setAttribute(k,v){this[k]=v},getAttribute(k){return this[k]},
   showModal(){this.open=true},close(){this.open=false},append(el){this.children.push(el)},prepend(){},focus(){},insertAdjacentHTML(){},remove(){},
   getContext(){return {fillRect(){},drawImage(){}}},toDataURL(){return 'data:image/jpeg;base64,/9j/2Q=='},
   classList:{add(){},remove(){},toggle(){}},scrollIntoView(){},scrollTo(){},querySelector:node,querySelectorAll:()=>[]};
  dom.set(query,n);return n;
 }
 const doc=node('document');
 doc.head=node('head');doc.body=node('body');
 doc.createElement=tag=>node(tag+Math.random());doc.currentScript={textContent:source};
 const ctx={location:{hash:'',protocol:'file:'},history:{replaceState(){}},setInterval(){},console,URL,Blob,atob,assert,document:doc,window:node('window'),navigator:{},setTimeout(){},clearTimeout(){},FormData:class extends Array{
  constructor(f){super();for(const [k,v] of Object.entries(f.fields))for(const s of [].concat(v))this.push([k,s])}
  getAll(k){return Array.from(this).filter(x=>x[0]===k).map(x=>x[1])}
 },Image:class{constructor(){this.naturalWidth=1600;this.naturalHeight=1280}async decode(){}},
 localStorage:{getItem:k=>cache.get(k)??null,setItem:(k,v)=>cache.set(k,v),removeItem:k=>cache.delete(k)}};
 Object.assign(ctx,globals);vm.createContext(ctx);
 const raw=source.replace('(function(){','').replace(/\}\)\(\);$/,'').replace('boot().catch(()=>','globalThis.ready=boot().catch(()=>');
 vm.runInContext(raw,ctx);
 return {run:js=>vm.runInContext(js,ctx),ready:customer?Promise.resolve():ctx.ready,dom};
}
module.exports={setup,extract};
