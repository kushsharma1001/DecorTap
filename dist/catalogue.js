"use strict";
const swatches = {
  'Rose':'#e19a9c','Ivory':'#f3ebd5','Sage':'#a0b697','Gold':'#d2a454','Marigold':'#f8bd2b','Orange':'#ed7b33','Pink':'#e05187','Mint':'#a8d4bf','Teal':'#167d7d','Blue':'#4864a5','Navy':'#212e59','Silver':'#c6c7cf','Lilac':'#be9ecc','Green':'#31664d','Red':'#ac203b','Peach':'#f4b693','Sand':'#d1b692','Black':'#212326','Plum':'#842063','White':'#ffffff','Lemon':'#e5d356'
};
const designs = [
  ['royal','Royal Courtyard','Wedding','Heritage','Outdoors','Red Gold Ivory','A palace courtyard framed with red roses, carved pillars and a crystal chandelier.','Rose mandap|Gold ceremony seats|Aisle lanterns'],
  ['marigold','Marigold Morning','Haldi','Traditional','Outdoors','Marigold Orange Ivory','Strings of marigolds hang from the trees above two brass tubs filled with petals.','Floral canopy|Brass urlis|Poolside seating'],
  ['gulabi','Gulabi Garden','Mehendi','Playful','Outdoors','Pink Mint Teal','A carved swing nestled in bougainvillea, with hand-painted arches and bright parasols.','Floral swing|Garden parasols|Printed backdrop'],
  ['midnight','Midnight Muse','Sangeet','Glamorous','Indoors','Navy Silver Blue','A vaulted blue stage, silver mirror balls and a canopy of warm lights reflected in the dance floor.','Draped stage|Mirror balls|Patterned dance floor'],
  ['crystal','Champagne Glow','Reception','Glamorous','Indoors','Gold White Black','A soft white stage under a ceiling of crystal chandeliers, with candlelight at the steps.','Crystal lighting|Floral arch|Couple’s sofa'],
  ['wisteria','Wisteria Lane','Engagement','Romantic','Outdoors','Lilac White Sage','A canopy of wisteria sweeps over a lilac loveseat beside the lake.','Hanging flowers|Loveseat|Wildflower border'],
  ['emerald','Emerald Club','Cocktail','Glamorous','Indoors','Green Gold Black','Velvet lounges, brass tables and an emerald bar lit from behind its arched shelves.','Velvet sofas|Art Deco bar|Palm arrangements'],
  ['blush','Blush by the Lake','Wedding','Romantic','Outdoors','Rose Ivory Sage','A lakeside mandap in soft pink silk, with garden roses, jasmine strings and petals along the aisle.','Draped mandap|Floral aisle|Crystal chandelier'],
  ['sherbet','Peach Sorbet','Haldi','Romantic','Outdoors','Peach Pink Marigold','Flower-filled urlis and printed parasols in the shade of palm leaves and apricot drapes.','Brass urlis|Floral umbrellas|Draped backdrop'],
  ['amalfi','Amalfi Afternoon','Mehendi','Contemporary','Outdoors','Lemon Blue White','Lemon trees and blue ceramics bring a Mediterranean feel to a striped poolside cabana.','Striped tent|Cane sofas|Citrus centrepieces'],
  ['deco','The Golden Hour','Sangeet','Glamorous','Indoors','Gold Black Sand','A fan of luminous gold lines sets the stage for dancing under glittering mirror balls.','Art Deco stage|Glossy dance floor|Pendant lighting'],
  ['velvet','Velvet & Roses','Reception','Heritage','Outdoors','Red Gold Ivory','Red velvet curtains and layers of roses surround a carved ivory sofa in a candlelit courtyard.','Velvet drapes|Couple’s sofa|Candle clusters'],
  ['coast','Sunset Vows','Engagement','Romantic','Outdoors','Peach Sand Ivory','Peach roses, pampas grass and flowing linen frame an intimate seating area by the sea.','Circular arch|Aisle lanterns|Vintage armchairs'],
  ['palm','Palm Social','Cocktail','Natural','Outdoors','Sand Gold Green','Woven pendant lamps light a poolside lounge with cane furniture and soft cushions.','Cane lounges|Woven lights|Poolside bar'],
  ['jasmine','Jasmine Grove','Wedding','Traditional','Outdoors','White Green Gold','A canopy of jasmine and gold bells, framed by banana leaves and polished brass pillars.','Brass mandap|Jasmine canopy|Leaf arrangements'],
  ['leheriya','Jaipur Blues','Haldi','Heritage','Outdoors','Blue Lemon White','Blue pottery patterns and yellow florals meet a scalloped arch and a brass petal tub.','Painted backdrop|Brass urli|Floral border'],
  ['mela','Rang Mela','Mehendi','Playful','Outdoors','Orange Pink Teal','A canopy of embroidered umbrellas shades the colourful cushions and low seating of a garden mela.','Umbrella canopy|Low seating|Marigold garlands'],
  ['neon','Electric Rose','Sangeet','Contemporary','Indoors','Pink Plum Silver','Neon pink arches and a ceiling of metallic fringe reflect across the dance floor.','LED stage|Metallic fringe|Dance floor'],
  ['orchard','Under the Stars','Reception','Natural','Outdoors','Gold Ivory Sage','Long dinner tables dressed in white blooms and taper candles under rows of festoon lights.','Banquet tables|String lights|Candle centrepieces'],
  ['sage','Modern Meadow','Engagement','Contemporary','Outdoors','Sage Green White','Sculpted sage arches and light white flowers wrap around a simple garden loveseat.','Layered arches|White loveseat|Garden florals'],
  ['ruby','Ruby Room','Cocktail','Glamorous','Indoors','Red Black Silver','A circular bar with velvet stools sits beneath a cloud of red roses and mirror balls.','Round bar|Hanging roses|Mirror balls']
].map(([id,name,event,style,space,palette,description,items])=>({id,name,event,style,space,colors:palette.split(' '),description,items:items.split('|')}));
const icons={
 heart:'<path d="M20.7 5.8a5.55 5.55 0 0 0-7.9 0L12 6.7l-.9-.9a5.55 5.55 0 0 0-7.9 7.8L12 22l8.7-8.4a5.5 5.5 0 0 0 0-7.8Z"/>',
 plan:'<rect x="5" y="4.5" width="15" height="17" rx="2.5"/><rect x="9" y="2" width="7" height="5" rx="1.3" fill="var(--paper,#fff)"/><path d="M9 11.5h7m-7 4h5"/>',
 edit:'<path d="m5 15 12-12a2.8 2.8 0 0 1 4 4L9 19l-6 2 2-6Zm10-10 4 4m-14 6 4 4"/>',
 search:'<circle cx="10.5" cy="10.5" r="7.6"/><path d="m16 16 5 5"/>',
 filter:'<path d="M3 7h4m4 0h10M3 17h10m4 0h4"/><circle cx="9" cy="7" r="2.3"/><circle cx="15" cy="17" r="2.3"/>',
 focus:'<path d="M3 8V5a2 2 0 0 1 2-2h3m8 0h3a2 2 0 0 1 2 2v3M3 16v3a2 2 0 0 0 2 2h3m8 0h3a2 2 0 0 0 2-2v-3"/><circle cx="12" cy="12" r="4"/>',
 close:'<path d="m6 6 12 12M6 18 18 6"/>',plus:'<path d="M5 12h14M12 5v14"/>',check:'<path d="m4 12 5 5L20 6"/>',
 menu:'<path d="M3 6h18M3 12h18M3 18h18"/>',
 trash:'<path d="M3 6h18M9 6V3h6v3m-10 0 1 15h12l1-15M10 10v7m4-7v7"/>',
 copy:'<rect x="8" y="8" width="13" height="13" rx="2"/><path d="M15 5V3H3v12h2"/>',
 print:'<path d="M6 9V3h12v6m-12 9H3v-8a1 1 0 0 1 1-1h16a1 1 0 0 1 1 1v8h-3m-12-4h12v7H6zM17 11.5h1"/>',
 download:'<path d="M12 3v12m-5-5 5 5 5-5M4 16v5h16v-5"/>',
 share:'<circle cx="18" cy="5" r="3"/><circle cx="18" cy="19" r="3"/><circle cx="5" cy="12" r="3"/><path d="m8 11 7-5M8 13l7 5"/>',
 all:'<rect x="3" y="3" width="7" height="7" rx="1.6"/><rect x="14" y="3" width="7" height="7" rx="1.6"/><rect x="3" y="14" width="7" height="7" rx="1.6"/><rect x="14" y="14" width="7" height="7" rx="1.6"/>',
 Wedding:'<path d="M2 9c1-4 6-3 10-7 4 4 9 3 10 7H2Zm2 0v12m16 0V9M2 21h20M4 9q4 7 8 0 4 7 8 0M4 18q4-1 4-6m12 6q-4-1-4-6M12 2v-1"/>',
 Haldi:'<path d="M2 12h20c-1 5-4 8-10 8S3 17 2 12ZM8 22h8M6 12V9c4 0 6 3 6 3s-2-3 0-6c2 3 0 6 0 6s2-3 6-3v3M6 3v2m12-2v2m-6-4v1"/>',
 Mehendi:'<path d="M4 21c4-10 13-10 16-19M7 16C2 9 9 4 20 2c2 9-3 17-13 14Zm5-4L11 7m-1 7 6-1"/>',
 Sangeet:'<path d="M9 17V6l12-3v11M9 10l12-3"/><ellipse cx="5.5" cy="17.5" rx="3.5" ry="3"/><ellipse cx="17.5" cy="14.5" rx="3.5" ry="3"/>',
 Reception:'<path d="M12 1v15M2 9c0 4 3 7 10 7s10-3 10-7M6 6q0 6 6 6t6-6M2 6V5m20 1V5M6 3V2m12 1V2M6 15v3m12-3v3m-6-2-2 3 2 3 2-3-2-3Z"/>',
 Engagement:'<circle cx="8.5" cy="14" r="6"/><circle cx="15.5" cy="14" r="6"/><path d="m8 4 2-2h4l2 2-4 5-4-5ZM8 4h8"/>',
 Cocktail:'<path d="M3 5h18L12 15 3 5Zm9 10v6m-5 0h10M7 9h10m-4 2 6-9"/>',
 down:'<path d="m6 9 6 6 6-6"/>',
 calendar:'<rect x="3" y="5" width="18" height="16" rx="3"/><path d="M8 3v4m8-4v4M3 10h18m-14 5 2 2 5-5"/>'
};
function icon(name,size=20,filled=false){return '<svg width="'+size+'" height="'+size+'" viewBox="0 0 24 24" aria-hidden="true" fill="'+(filled?'currentColor':'none')+'" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round">'+(icons[name]||icons.all)+'</svg>'}

Object.assign(icons,{
 Birthday:'<path d="M3 20h18V10H3v10Zm0-6q2 3 4.5 0 2 3 4.5 0 2.5 3 4.5 0 2.5 3 4.5 0M7 10V6m5 4V6m5 4V6M7 3V2m5 1V2m5 1V2M2 21h20"/>',
 Anniversary:icons.Engagement,
 minus:'<path d="M5 12h14"/>',
 chair:'<path d="M6 12 5 4q7-3 14 0l-1 8m-8-8v8m4-8v8M5 12h14a1 1 0 0 1 1 1v2H4v-2a1 1 0 0 1 1-1ZM6 15l-1 6m13-6 1 6"/>',
 backdrop:'<path d="M3 21V9a9 9 0 0 1 18 0v12M1 21h22M7 21V9a5 5 0 1 1 10 0v12M3 17l4-4m10 0 4 4"/>',
 stage:'<path d="M2 3h20v15H2V3Zm0 9q7-1 7-9m6 0q0 8 7 9m-19 0q4 0 4 6m14-6q-4 0-4 6M1 21h22"/>',
 props:'<path d="M8 3h8M9 3v3l-4 5 2 9h10l2-9-4-5V3M9 6h6M5 11h14M8 16l4-4 4 4m-9 4h10"/>',
 carpet:'<path d="M5 4h14v16H5zM8 7h8v10H8zM7 2v2m5-2v2m5-2v2M7 20v2m5-2v2m5-2v2M12 10l2 2-2 2-2-2z"/>',
 sound:'<rect x="5" y="2" width="14" height="20" rx="2"/><circle cx="12" cy="14.5" r="4"/><circle cx="12" cy="6" r="1.3"/>',
 floor:'<path d="M2 12 12 6l10 6v4l-10 6-10-6zm0 0 10 6 10-6M12 18v4M7 9l10 6M7 15l10-6M12 1v2m8 1-1 1M4 4l1 1"/>',
 plan:'<rect x="4" y="4" width="16" height="18" rx="2"/><path d="M9 3V2h6v4H9zM8 11h8m-8 5h5"/>'
});
const categories=['All décor','Background décor','Stage','Chairs','Décor props','Carpet','Sound','Dance riser','Mandap','Lighting','Lounge seating'];
const catIcons=['all','backdrop','stage','chair','props','carpet','sound','floor','Wedding','Reception','Cocktail'];
const occasions = {
 Wedding:{hero:'blush',functions:['Mehandi','Haldi','Sangeet','Shaadi','Reception','Engagement','Cocktail','Welcome'],line:'Choose your décor and personalise it for each function.'},
 Birthday:{hero:'princess',functions:['Birthday party','Cake cutting','Welcome','Dinner','After-party'],line:'Pick a theme and add the details for your party.'},
 Anniversary:{hero:'amour',functions:['Anniversary party','Vow renewal','Dinner','Welcome','Cocktail'],line:'Set the scene for a celebration that feels like you.'}
};
const prices=[85000,32000,45000,110000,135000,48000,55000,95000,38000,42000,120000,98000,54000,60000,72000,35000,49000,93000,56000,41000,59000];
const kind=[8,1,1,2,2,1,10,8,1,10,2,2,1,10,8,1,10,2,9,1,10];
const extras=[
 ['princess','Blush Castle',1,22000,'Pink Peach Gold','A storybook castle with a balloon garland, paper flowers and cake plinths.','Birthday','Birthday party'],
 ['safari','Little Safari',1,18000,'Sage Sand Green','A jungle backdrop with plush animals, rattan and sage balloons.','Birthday','Birthday party'],
 ['glitter','After Dark',2,31000,'Gold Black Silver','A sequin stage wall, metallic balloons and a cake table.','Birthday','Cake cutting'],
 ['sky','Up & Away',1,21000,'Blue White Silver','A teddy bear in a hot air balloon surrounded by clouds and a crescent moon.','Birthday','Cake cutting'],
 ['amour','A Thousand Roses',1,29000,'Red Gold White','A red rose heart frames a table for two under lights in a garden.','Anniversary','Dinner'],
 ['sunlit','Golden Promise',2,45000,'Gold White Marigold','Yellow roses and soft white drapes on a gold hoop behind two chairs.','Anniversary','Vow renewal'],
 ['silver','Silver Jubilee',2,68000,'Silver White Ivory','A tufted sofa against mirrored panels and cascades of white roses.','Anniversary','Anniversary party'],
 ['romance','Rosewood Dinner',1,28000,'Rose Sage Sand','A garden dinner setting with flowing pink drapes, roses and candlelight.','Anniversary','Dinner'],
 ['goldchair','Gold Chiavari',3,160,'Gold White','Cushioned gold Chiavari chair with a small white floral tie.'],
 ['cane','Bentwood Cane',3,210,'Sand Ivory','A natural oak chair with a woven cane back and linen cushion.'],
 ['clear','Crystal Ghost',3,280,'White','A transparent chair with a rounded back.'],
 ['throne','Maharaja Chair',3,3500,'Gold Ivory','Carved gilded ceremony chair with padded ivory upholstery. Price per chair.'],
 ['lantern','Brass Lanterns',4,1800,'Gold','A set of three filigree lanterns with LED pillar candles.'],
 ['elephant','Ivory Elephants',4,6500,'Ivory Gold Orange','A pair of painted elephant props with gold accents and marigold garlands.'],
 ['redrunner','Classic Red Aisle',5,2800,'Red','A plush red runner for the entrance or main aisle. Each roll is 4 × 20 ft.'],
 ['botanical','Garden Aisle',5,4200,'Sage Ivory','A botanical print runner in soft sage and ivory. Each roll is 4 × 20 ft.'],
 ['pa','Ceremony Sound',6,9500,'Black','Two speakers on stands, a mixer and a wireless microphone for speeches or ceremonies.'],
 ['dj','Dance Night Sound',6,25000,'Black','A party PA, DJ console and subwoofers. DJ services are separate.'],
 ['onyx','Onyx Dance Riser',7,38000,'Gold Black','A raised 12 × 12 ft dance platform with a gold geometric pattern and lit edges.'],
 ['led','LED Dance Riser',7,52000,'Blue Lilac','A raised 12 × 12 ft illuminated glass-tile dance platform with programmable colours.']
];
const products = designs.map((d,i)=>({...d,kind:kind[i],price:prices[i],unit:'setup',fn:({'Wedding':'Shaadi','Mehendi':'Mehandi'})[d.event]||d.event,occasion:'Wedding'}))
  .concat(extras.map(([id,name,kind,price,palette,description,occasion='',fn=''])=>({id,name,kind,price,colors:palette.split(' '),description,occasion,fn,unit:({3:'chair',4:id==='elephant'?'pair':'set',5:'roll',6:'system',7:'riser'})[kind]||'setup'})));
const lookup = Object.fromEntries(products.map(d=>[d.id,d]));
const sets=[
 ['Palace Wedding','royal','redrunner','lantern','pa','throne'],
 ['Sunshine Haldi','marigold','elephant','pa'],
 ['Mehandi Garden','gulabi','botanical','lantern'],
 ['Sangeet Night','midnight','led','dj'],
 ['Lakeside Vows','blush','botanical','pa'],
 ['Crystal Reception','crystal','onyx','dj'],
 ['Engagement in Bloom','wisteria','lantern','botanical'],
 ['Club Social','emerald','dj','onyx'],
 ['Castle Party','princess','redrunner','pa'],
 ['Jungle Adventure','safari','elephant','botanical','cane'],
 ['Birthday Disco','glitter','dj','led'],
 ['Cloud Nine','sky','pa','botanical'],
 ['Rose Garden Dinner','amour','redrunner','lantern'],
 ['Vow Renewal','sunlit','botanical','pa','goldchair'],
 ['Jubilee Ball','silver','onyx','dj'],
 ['Garden Romance','romance','lantern','pa'],
 ['Starlit Dinner','orchard','goldchair','lantern'],
 ['Tropical Lounge','palm','cane','dj']
];
const collections=sets.map(([name,...ids])=>{
  const main=lookup[ids[0]];
  const parts=ids.map(i=>lookup[i]);
  return {...main, id:'set-'+main.id, image:main.id, name,unit:'collection', parts, price:parts.reduce((s,d)=>s+d.price,0), description:main.description+' Choose which products to include below.'};
});
collections.forEach(d=>lookup[d.id]=d);
const money=n=>'₹'+n.toLocaleString('en-IN');
const legacyScope=(d,occasion)=>!d.occasion||d.occasion===occasion||(!d.parts && d.occasion==='Wedding'&&d.kind!==8&&d.event!=='Haldi'&&d.event!=='Mehendi');
const available=(d,o)=>!d.hidden&&(!d.parts||d.parts.every(p=>available(p,o)))&&(d.scope?d.scope.includes(o):legacyScope(d,o));
const preferred=(d,occasion)=>occasion===d.occasion ? d.fn : '';
const displayRank=(d,o)=>d.id.startsWith('own-')?-1:d.occasion===o?0:!d.occasion?1:2;
const functionMatch=(d,o,f)=>!f || !occasions[o].functions.includes(f) || !preferred(d,o) || preferred(d,o)===f || (f==='Welcome'&&[1,9,10].includes(d.kind)) || (o==='Birthday'&&['Birthday party','Cake cutting'].includes(f)&&d.occasion==='Birthday') || (o==='Anniversary'&&f==='Anniversary party'&&d.occasion==='Anniversary');
function getMatches(o,view,cats,fn,search,filters){
 const keywords=search.toLowerCase().trim().normalize("NFD").replace(/[\u0300-\u036f]/g,'').replaceAll('mehendi','mehandi').split(/\s+/);
 return (view==='products'?products:collections).filter(d=>{
  const group=d.parts||[d];
  const haystack=[d.name,d.fn,d.occasion,d.event,d.style,d.space,d.description,...d.colors,...group.flatMap(p=>[p.name,categories[p.kind],p.description,...p.colors]),d.kind===1?'backdrop background':d.kind===7?'dance floor platform':d.kind===6?'DJ speaker audio mic':''].join(' ').toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g,'');
  return available(d,o)&&functionMatch(d,o,fn)
     &&(!cats.length || group.some(p=>cats.includes(p.kind)))
     &&keywords.every(k=>haystack.includes(k))
     &&(!filters.max || d.price<=filters.max)&&(!filters.min||d.price>=filters.min)
     &&(!filters.colors.length || group.some(p=>p.colors.some(c=>filters.colors.includes(c))));
 }).sort((a,b)=>filters.order==='low'?a.price-b.price:filters.order==='high'?b.price-a.price:
   displayRank(a,o)-displayRank(b,o));
}
