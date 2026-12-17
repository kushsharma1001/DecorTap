"""Rebuild the offline customer export template. No network or third-party modules."""
from base64 import b64encode
from pathlib import Path
import json, re
root = Path(__file__).resolve().parent
dist = root/'dist'
assets = dist/'assets'
def data(file):
    return b64encode(file.read_bytes()).decode('ascii')

html = (dist/'index.html').read_text()
css = (dist/'styles.css').read_text()
for f in sorted(assets.glob('*.woff')):
    css=css.replace('assets/'+f.name,'data:font/woff;base64,'+data(f))
licenses='\n'.join(f.read_text() for f in sorted(assets.glob('*license.txt')))
css+='\n/*\n'+licenses+'\n*/'
html=html.replace('<link rel="stylesheet" href="styles.css">','<style>'+css+'</style>')
html=html.replace('assets/lake.webp','data:image/webp;base64,'+data(assets/'lake.webp'))
html=re.sub(r'<script src="[^"]+"></script>', '',html)
shop=html.replace('<link rel="stylesheet" href="planner.css">','').replace('</body>','<!--CUSTOMER_JS--></body>')
html=html.replace('<link rel="stylesheet" href="planner.css">','<style>'+(dist/'planner.css').read_text()+'</style>')
images={p.stem:data(p) for p in sorted(assets.glob('*.webp')) if p.stem!='lake'}
js="""(function(){
'use strict';
const rawAssets = """ + json.dumps(images,separators=(',',':'))+""";
const loadedImages=new Map(), reverseImages=new Map();
function assetFor(id){
 if(!loadedImages.has(id)){
  const bytes=Uint8Array.from(atob(rawAssets[id]),c=>c.charCodeAt(0));
  const src=URL.createObjectURL(new Blob([bytes],{type:'image/webp'}));
  loadedImages.set(id,src);reverseImages.set(src,id);
 }
 return loadedImages.get(id);
}
function inlineImage(url){
 return reverseImages.has(url)?'data:image/webp;base64,'+rawAssets[reverseImages.get(url)]:null;
}
"""
js+='\n'.join((dist/f).read_text() for f in ('catalogue.js','app.js','bridge.js'))
public_js=js.replace("'use strict';","'use strict'; const catalogueOnly=true,publicKey='decor-portable-session';",1)
public_js+='\nenterShop(/*CATALOGUE_CHANGES*/[]);\n})();'
public_html=shop.replace('<!--CUSTOMER_JS-->','<script>'+public_js+'</script>')
(dist/'catalogue.template').write_text(public_html,encoding='utf-8')

for path in ('planner','register','customer','inbox','submissions'):
    (dist/(path+'.html')).write_bytes((dist/'index.html').read_bytes())
