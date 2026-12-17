// Run from the extracted release on the owner's computer. No tokens are supplied in chat.
import {spawn,spawnSync} from 'node:child_process';
import {listSites,inspectSite,verifyExisting} from './tools/existing-site.mjs';
import {canMove,changeAddress} from './tools/change-address.mjs';
import {accountDomain,accountSite,generatedName,acceptsMove} from './server/site-address.mjs';
import {existsSync,readFileSync,writeFileSync,mkdirSync,renameSync,rmSync,chmodSync} from 'node:fs';
import {homedir} from 'node:os';
import {join,dirname} from 'node:path';
import {fileURLToPath} from 'node:url';
import {createInterface} from 'node:readline/promises';
import {randomBytes} from 'node:crypto';
import {databaseID,databaseList,d1Name,parseJSON,newRelease,siteState,settings,schema,targets,getURL,verify,strip} from './tools/release.mjs';
const root=dirname(fileURLToPath(import.meta.url));
process.chdir(root);
process.umask(0o077);
const home=join(homedir(),'.decor-tap-web-publish');
const statePath=join(home,'deployment.json');
const wrangler=join(home,'node_modules','wrangler','bin','wrangler.js');
const secretPath=join(home,'deploy-secrets.json'),dbFile=join(home,'setup.sql');
const config=join(root,'decor-tap.deploy.json');
const write=(path,str)=>writeFileSync(path,str,{mode:0o600});
const temporary=new Set();
function temporaryFile(path,contents){
 temporary.add(path);
 write(path,contents);
}
const store=data=>{write(statePath+'.partial',JSON.stringify(data,null,2));renameSync(statePath+'.partial',statePath)};
const prompt=async label=>{
 const rl=createInterface({input:process.stdin,output:process.stdout});
 try{return (await rl.question(label+'  ')).trim()}finally{rl.close()}
};
function run(args,{interactive=false,quiet=false,allowFailure=false}={}){
 const p=spawnSync(process.execPath,[wrangler,...args],{cwd:root,encoding:'utf8',maxBuffer:8*1024*1024,
  stdio:interactive?'inherit':["ignore","pipe","pipe"],
  env:{...process.env,AUTH_PEPPER:undefined,CLOUDFLARE_LOAD_DEV_VARS_FROM_DOT_ENV:'false',WRANGLER_SEND_METRICS:'false',NO_COLOR:'1',WRANGLER_LOG:'log'}});
 const raw=strip(p.stdout||''),errors=strip(p.stderr||'');
 if(!quiet&&!interactive)console.log(raw,errors);
 if(p.status!==0&&!allowFailure){
  if(quiet&&!(args[0]==='d1'&&args[1]==='execute'))console.error(errors.slice(-1300));
  throw Error('Cloudflare could not complete '+args[0]+'. Run Publish again after fixing the message above.');
 }
 return {ok:p.status===0,raw,errors};
}
function install(){
 if(existsSync(wrangler)){
  // Older publishers cached Wrangler. Refresh old releases that predate
  // the structured auth and required-secret commands used by this publisher.
  try{
   const pkg=JSON.parse(readFileSync(join(dirname(wrangler),'..','package.json'),'utf8'));
   const [major,minor]=pkg.version.split('.').map(Number);
   if(major===4&&minor>=100)return;
  }catch{}
 }
 if(!existsSync(join(home,'package.json')))write(join(home,'package.json'),JSON.stringify({private:true,name:'decor-tap-publisher',version:'1.0.0'}));
 console.log('Preparing the official Cloudflare Wrangler 4 command-line tool…');
 // Prefer the npm CLI included with the Windows Node installer. Pass paths as
 // individual arguments so spaces in the Windows profile do not need quoting.
 const win=process.platform==='win32';
 const npmCli=join(dirname(process.execPath),'node_modules','npm','bin','npm-cli.js');
 const args=['install','--no-audit','--no-fund','--no-save','wrangler@4'];
 const options={cwd:home,stdio:'inherit',env:{...process.env,npm_config_update_notifier:'false'}};
 const p=win&&existsSync(npmCli)?spawnSync(process.execPath,[npmCli,...args],options):
  win?spawnSync(process.env.ComSpec||'cmd.exe',['/d','/c','npm.cmd',...args],options):
  spawnSync('npm',args,options);
 if(p.status!==0||!existsSync(wrangler))throw Error('Could not install Wrangler. Check the internet connection and Node.js 24 installation.');
}
function accountList(result){
 if(!result.ok)return [];
 try{const list=targets(result.raw);if(list.length)return list}catch{}
 const extra=run(['whoami'],{quiet:true,allowFailure:true});
 if(!extra.ok)return [];
 const rows=[];
 for(const line of extra.raw.split('\n')){
  const match=line.match(/\b([0-9a-f]{32})\b/i);
  if(!match||rows.some(row=>row.id===match[1]))continue;
  const name=line.split(match[1])[0].replace(/[│┃|]/g,' ').trim();
  rows.push({id:match[1],name});
 }
 return rows;
}
async function selectAccount(saved){
 let info=run(['whoami','--json'],{quiet:true,allowFailure:true}),accounts=accountList(info);
 if(!info.ok||!accounts.length){
  console.log('Sign into your own Cloudflare account in the browser and authorise Wrangler.');
  run(['login'],{interactive:true});
  info=run(['whoami','--json'],{quiet:true});
  accounts=accountList(info);
 }
 if(!accounts.length)throw Error('No Cloudflare accounts found. Complete the Free account setup at https://dash.cloudflare.com/ and reopen this launcher.');
 if(saved){
  if(!accounts.some(a=>a.id===saved.account))throw Error('Sign into the original Cloudflare account to update this site.');
  return saved.account;
 }
 console.log('\nChoose the Cloudflare account that owns your site. For a first publication, select your Workers Free account.');
 accounts.forEach((a,i)=>console.log('  '+(i+1)+'. '+(a.name||'Account')+' · …'+a.id.slice(-6)));
 const i=Number(await prompt('Enter the account number, or press Enter to cancel.'));
 if(!Number.isInteger(i)||i<1||i>accounts.length)throw Error('Cancelled before publishing.');
 return accounts[i-1].id;
}
const restore='Use option 2 to recover the live site or restore your original private deployment.json.';
function localProfile(){
 if(!existsSync(statePath))return {};
 const raw=readFileSync(statePath,'utf8');
 try{
  const saved=siteState(JSON.parse(raw));
  if(!saved.setup&&(!saved.db||!saved.url))return {raw,invalid:true};
  return {saved,raw};
 }catch{return {raw,invalid:true}}
}
function saveRecovered(state,profile){
 const safe=siteState(state);
 if(safe.mode!=='existing-only'||safe.setup||safe.pepper)throw Error('Invalid recovery result.');
 const data=JSON.stringify(safe,null,2);
 if(profile.raw===undefined){
  writeFileSync(statePath,data,{mode:0o600,flag:'wx'});
  return;
 }
 // A healthy profile must never be replaced. Preserve an unreadable or
 // incomplete file privately, then replace it only if unchanged.
 if(profile.saved&&!profile.saved.setup)throw Error('An existing website is already configured. Use option 1.');
 if(readFileSync(statePath,'utf8')!==profile.raw)throw Error('Your settings changed during recovery. Restart the publisher.');
 const backup=statePath+'.'+randomBytes(6).toString('hex')+'.bak';
 writeFileSync(backup,profile.raw,{mode:0o600,flag:'wx'});
 const tmp=backup+'.pending';
 try{writeFileSync(tmp,data,{mode:0o600,flag:'wx'});renameSync(tmp,statePath)}
 finally{rmSync(tmp,{force:true})}
 console.log('The previous settings were backed up privately in '+home+'.');
}
async function recover(account,profile){
 console.log('\nLooking for existing Decor Tap sites. Recovery does not publish or run setup SQL.');
 const sites=[],verified=new Map();
 for(const site of await listSites(account,run)){
  if(!site.url)continue;
  if(generatedName(site.worker))sites.push(site);
  else if(accountSite(site)){
   // Do not present unrelated account Workers as Decor Tap sign-in pages.
   let checked;
   try{checked=await inspectSite(site,run)}catch{continue}
   verified.set(site.workerId,checked);
   sites.push(site);
  }
 }
 if(!sites.length)throw Error('No enabled Decor Tap websites were found. Check the original Cloudflare account and workers.dev address. No site was created.');
 sites.forEach((s,i)=>console.log('  '+(i+1)+'. '+s.url));
 const answer=await prompt('Select the number of your original website, or press Enter to cancel.');
 if(!/^[1-9]\d*$/.test(answer)||!sites[Number(answer)-1])throw Error('Recovery cancelled. No settings were changed.');
 const selected=sites[Number(answer)-1];
 const checked=verified.get(selected.workerId)||await inspectSite(selected,run);
 const {state}=checked;
 if(profile.saved&&(state.worker!==profile.saved.worker||state.account!==profile.saved.account||
    profile.saved.db&&state.db!==profile.saved.db))throw Error('The website differs from your unfinished setup. Original settings kept.');
 console.log('\nVerified the live Worker and its D1 database '+d1Name(state)+' (ID ending '+state.db.slice(-8)+').');
 console.log('Check that you recognise this address and your existing account works.');
 console.log('1. Open a NEW private browser window (Ctrl+Shift+N on Windows).');
 console.log('2. Go to '+state.url+'/planner');
 console.log('3. Sign in with your existing planner account and check your dashboard.');
 console.log('   If you have only a customer account, use '+state.url+' and check My account.');
 console.log('Enter your password only on your own website. The publisher cannot see your browser session.');
 if(profile.raw!==undefined)console.log('Your incomplete local settings will be backed up privately before replacement.');
 const confirmed=await prompt('After a successful fresh sign-in, type SIGNED IN to save settings. Press Enter to cancel.');
 if(confirmed!=='SIGNED IN')throw Error('Recovery cancelled. No settings were changed.');
 const again=await verifyExisting(state,run);
 if(again.version!==checked.version||again.release!==checked.release)throw Error('The live release changed during recovery. Retry option 2.');
 saveRecovered(state,profile);
 console.log('\nRecovery complete. Your website is still running its original release.');
 console.log('Saved local publishing settings in '+statePath+'. The sign-in secret stays on Cloudflare.');
 console.log('To publish this release, reopen the publisher and choose 1. Update Existing Website.');
}
const listDatabases=()=>run(['d1','list','--json'],{quiet:true}).raw;
function checkBinding(state){
 const id=databaseID(listDatabases(),d1Name(state));
 if(!id||id!==state.db)throw Error('The original D1 database name and ID could not be verified. Publishing stopped. Check your Cloudflare account and deployment.json.');
}
function writeConfig(state,release,targetURL){
 const data=settings(state,release);
 if(targetURL!==undefined){
  if(!canMove(state)||!acceptsMove(state.worker,targetURL,state.url))throw Error('Invalid site for address change.');
  data.vars.SITE_DATABASE=d1Name(state);
  data.vars.MOVE_TO=targetURL;
 }
 temporaryFile(config,JSON.stringify(data,null,2));
}
async function confirmNew(){
 console.log('This creates a new public website and an empty D1 database on your chosen Cloudflare account.');
 console.log('Already have a live site? Press Enter to stop. '+restore);
 const answer=await prompt('For a brand new site and empty database only, type CREATE NEW SITE.');
 if(answer.trim()!=='CREATE NEW SITE')throw Error('Cancelled. No new site or database was created.');
}
function initialSQL(){
 if(!existsSync(join(root,'drizzle','0008_login_aliases.sql')))throw Error('First-time setup files are missing. Extract the complete ZIP.');
 return schema(root);
}
// An interruption can occur after D1 accepted the setup file but before we
// saved the next step. Never replay a setup file on a nonempty database.
function needsInitialSchema(sql){
 const query="SELECT type, name FROM sqlite_master WHERE type IN ('table','index','trigger','view') AND name NOT GLOB 'sqlite_*' AND name NOT GLOB '_cf_*'";
 const response=parseJSON(run(['d1','execute','DB','--config',config,'--remote','--command',query,'--json'],{quiet:true}).raw);
 const batch=Array.isArray(response)?response:response?.result;
 const rows=batch?.[0]?.results;
 if(!Array.isArray(rows)||batch[0].success===false)throw Error('Cannot verify the interrupted database setup.');
 if(!rows.length)return true;
 const objects=new Set(rows.map(r=>r.type+' '+r.name));
 const expected=Array.from(sql.matchAll(/CREATE (TABLE|INDEX|TRIGGER) IF NOT EXISTS (\w+)/g),m=>m[1].toLowerCase()+' '+m[2]);
 if(!expected.length||expected.some(k=>!objects.has(k)))throw Error('The database has a partial or different schema. Setup stopped without changing it.');
 return false;
}
// This is the only path that can create a D1 database or import SQL.
// It is unreachable from a completed installation, including existing v6 sites.
async function firstPublish(saved,account,release){
 const sql=initialSQL();
 let state=saved;
 if(state&&!state.setup)throw Error('Setup cannot run on a completed website.');
 const prior=await listSites(account,run);
 if(prior.some(s=>generatedName(s.worker)&&(!state||s.worker===state.worker)))throw Error('This account already has a Decor Tap Worker. '+restore);
 if(!state){
  const rows=databaseList(listDatabases());
  if(rows.some(d=>/^decor-tap-[a-f0-9]{10}$/i.test(d.name)))throw Error('This Cloudflare account already has a Decor Tap database. '+restore);
  state={...newRelease(account),setup:'creating'};
  writeFileSync(statePath,JSON.stringify(state,null,2),{mode:0o600,flag:'wx'});
 }
 let createdNow=false;
 if(state.setup==='creating'){
  let id=databaseID(listDatabases(),state.worker);
  if(!id){
   run(['d1','create',state.worker,'--location','apac','--no-update-config'],{quiet:true});
   createdNow=true;
   for(let n=0;n<4&&!id;n++){
    if(n)await new Promise(r=>setTimeout(r,2000));
    id=databaseID(listDatabases(),state.worker);
   }
  }
  if(!id)throw Error('Waiting for Cloudflare to confirm the new D1 ID. Keep the settings and rerun Publish.');
  state.db=id;
  state.setup='initializing';
  store(state);
 }else checkBinding(state);
 writeConfig(state,release);
 if(state.setup==='initializing'){
  if(createdNow||needsInitialSchema(sql)){
   temporaryFile(dbFile,sql);
   run(['d1','execute','DB','--config',config,'--remote','--file',dbFile,'--yes'],{quiet:true});
  }
  // Persist completion before deploying the Worker. A deploy retry skips SQL.
  state.setup='deploying';
  store(state);
 }
 return state;
}
async function publish(){
 if(!process.stdin.isTTY||!process.stdout.isTTY)throw Error('Run this from an interactive terminal to keep account details private.');
 const profile=localProfile(),saved=profile.saved;
 console.log('\nDecor Tap  /  Cloudflare publisher\n');
 if(saved?.url)console.log('Saved website   '+saved.url+'\n');
 else if(profile.invalid)console.log('The saved settings are damaged or incomplete. Choose recovery for a live website.\n');
 else if(saved?.setup)console.log('First publication unfinished. Choose 3 to resume, or 2 if the site is already live.\n');
 else console.log('No local website settings found. If you already have a live site, choose 2.\n');
 console.log('  1. Update Existing Website    Publish app changes using saved settings.');
 console.log('  2. Recover Existing Website   Reconnect this PC. No deployment.');
 console.log('  3. Create New Website         First publication or resume initial setup.');
 const offerMove=canMove(saved);
 if(offerMove)console.log('  4. Change Website Address     Choose a new prefix for .'+accountDomain);
 const choice=await prompt(offerMove?'\nChoose 1, 2, 3 or 4. Press Enter to exit.':'\nChoose 1, 2 or 3. Press Enter to exit.');
 if(!choice){console.log('Closed without changes.');return}
 const moving=offerMove&&choice==='4';
 if(!moving&&!['1','2','3'].includes(choice))throw Error('Choose a listed option next time. Nothing changed.');
 const updating=choice==='1',recovering=choice==='2';
 if(updating){
  if(!saved?.url||saved.setup)throw Error('A completed local setup is needed to update. '+restore);
  console.log('\nAPP UPDATE ONLY   '+saved.url);
  console.log('Using the original database. Database setup and migrations are disabled.');
 }else if(!moving){
  if(saved?.url)throw Error('This PC already has settings for '+saved.url+'. Choose 1 for an update. Existing settings kept.');
  if(!recovering){
   if(profile.invalid||(!saved&&(existsSync(statePath+'.partial')||existsSync(join(root,'Website-links.txt')))))
    throw Error('Existing or incomplete site settings found. '+restore);
   if(!saved||saved.setup==='creating')await confirmNew();
   else console.log('Resuming the first publication of '+saved.worker+'.');
  }
 }
 mkdirSync(home,{recursive:true,mode:0o700});
 if(process.platform!=='win32')chmodSync(home,0o700);
 install();
 const account=await selectAccount(saved);
 process.env.CLOUDFLARE_ACCOUNT_ID=account;
 if(recovering)return recover(account,profile);
 const release=randomBytes(12).toString('hex');
 let state;
 const args=['deploy','--config',config,'--no-x-provision'];
 if(moving){
  let expected=profile.raw;
  const checkLocal=()=>{
   if(readFileSync(statePath,'utf8')!==expected)throw Error('The local settings changed. Restart the publisher.');
  };
  const save=next=>{
   checkLocal();
   store(next);
   expected=JSON.stringify(next,null,2);
  };
  const stage=(original,targetURL)=>{
   checkLocal();
   writeConfig(original,release,targetURL);
   let result;
   try{result=run(args,{allowFailure:true,quiet:true})}
   finally{
    // No local deployment config is needed during the rename or its retries.
    rmSync(config,{force:true});
    temporary.delete(config);
   }
   const url=getURL(result.raw+' '+result.errors,original.worker);
   if(!result.ok||url&&url!==original.url)
    throw Error('Could not verify the app update at the old address. No rename requested. Check Cloudflare and retry option 4.');
   return release;
  };
  state=await changeAddress({saved,run,prompt,stage,save,checkLocal});
  console.log('\nAddress change complete. Use option 1 for updates or option 4 to change the address again.');
  console.log('Sign in again and re-enable planner notifications at the new address.');
  return showLinks(state,true);
 }
 if(updating){
  console.log('\n1 / 3   Checking the active Worker, sign-in secret binding and D1 ID (read-only)...');
  await verifyExisting(saved,run);
  state=saved;
  writeConfig(state,release);
  // Keep the login secret already on the Worker. No secrets file, SQL file
  // or D1 write command is supplied on an app update.
 }else{
  console.log('\n1 / 3   Completing first-time setup...');
  state=await firstPublish(saved,account,release);
  temporaryFile(secretPath,JSON.stringify({AUTH_PEPPER:state.pepper}));
  args.push('--secrets-file',secretPath);
 }
 console.log('2 / 3   Publishing the app...');
 const output=run(args,{allowFailure:true,quiet:true});
 if(!output.ok)console.error('Cloudflare did not confirm deployment. Check Worker permissions, required secrets and the Cloudflare dashboard.');
 if(!updating)rmSync(secretPath,{force:true});
 const url=getURL(output.raw+' '+output.errors,state.worker)||state.url;
 if(!output.ok||!url){
  console.log('Check your Workers & Pages dashboard and workers.dev address. Keep the original site settings.');
  throw Error('Publication is unconfirmed. A website address has not been verified.');
 }
 if(updating&&url!==saved.url)throw Error('Cloudflare reported a different site address. The original deployment.json was kept. Check Workers & Pages.');
 if(!updating){
  delete state.setup;
  state.url=url;
  store(state);
 }
 console.log('3 / 3   Checking the published website (read-only)...');
 let good=false;
 for(let n=0;n<10&&!good;n++){
  if(n)await new Promise(r=>setTimeout(r,3500));
  try{good=await verify(url,release)}catch{}
 }
 if(!good)throw Error('Could not verify '+url+' yet. Reopen Publish after Cloudflare finishes activating your address.');
 showLinks({...state,url},updating);
}
function showLinks(state,updating){
 const url=state.url;
 console.log('\nYour website is live.\n\nCustomer sign-up   '+url+'/register\nCustomer sign-in   '+url+'\nPlanner sign-in    '+url+'/planner');
 const links=['Decor Tap','','Customer sign-up   '+url+'/register','Customer sign-in   '+url,
  'Planner sign-in    '+url+'/planner','','D1 database        '+d1Name(state),''].join(process.platform==='win32'?'\r\n':'\n');
 write(join(root,'Website-links.txt'),links);
 if(updating){
  console.log('\nApp update complete. No database changes were made by the publisher.');
 }else{
  const guide=process.platform==='win32'?'step 8 in WINDOWS-SETUP.html':'ADMIN.md';
  console.log('\nD1 database   '+d1Name(state)+'\nRegister as a customer, then follow '+guide+' to grant your account admin access in D1.');
 }
 console.log('Website-links.txt contains the public links. Keep your private site settings in '+home+'.');
 if(updating)console.log('Check your existing sign-in in a new private browser window.');
 const openBrowser=process.platform==='win32'?'explorer.exe':process.platform==='darwin'?'open':null;
 if(openBrowser)spawn(openBrowser,[url+(updating?'':'/register')],{stdio:'ignore',detached:true}).on('error',()=>{}).unref();
}
try{await publish()}catch(e){console.error('\n'+e.message);process.exitCode=1}
finally{for(const name of temporary)rmSync(name,{force:true})}
