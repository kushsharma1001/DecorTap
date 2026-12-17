// Run from the extracted release on the owner's computer. No tokens are supplied in chat.
import {spawn,spawnSync} from 'node:child_process';
import {existsSync,readFileSync,writeFileSync,mkdirSync,renameSync,rmSync,chmodSync} from 'node:fs';
import {homedir} from 'node:os';
import {join,dirname} from 'node:path';
import {fileURLToPath} from 'node:url';
import {createInterface} from 'node:readline/promises';
import {randomBytes} from 'node:crypto';
import {databaseID,newRelease,siteState,settings,schema,targets,getURL,verify,strip} from './tools/release.mjs';
const root=dirname(fileURLToPath(import.meta.url));
process.chdir(root);
process.umask(0o077);
const home=join(homedir(),'.decor-tap-web-publish');
const statePath=join(home,'deployment.json');
const wrangler=join(home,'node_modules','wrangler','bin','wrangler.js');
const secretPath=join(home,'deploy-secrets.json'),dbFile=join(home,'setup.sql');
const config=join(root,'decor-tap.deploy.json');
const write=(path,str)=>writeFileSync(path,str,{mode:0o600});
const store=data=>{write(statePath+'.partial',JSON.stringify(data,null,2));renameSync(statePath+'.partial',statePath)};
const prompt=async label=>{
 const rl=createInterface({input:process.stdin,output:process.stdout});
 try{return (await rl.question(label+'  ')).trim()}finally{rl.close()}
};
function run(args,{interactive=false,quiet=false,allowFailure=false}={}){
 const p=spawnSync(process.execPath,[wrangler,...args],{cwd:root,encoding:'utf8',maxBuffer:8*1024*1024,
  stdio:interactive?'inherit':["ignore","pipe","pipe"],
  env:{...process.env,WRANGLER_SEND_METRICS:'false',NO_COLOR:'1',WRANGLER_LOG:'log'}});
 const raw=strip(p.stdout||''),errors=strip(p.stderr||'');
 if(!quiet&&!interactive)console.log(raw,errors);
 if(p.status!==0&&!allowFailure){
  if(quiet&&!(args[0]==='d1'&&args[1]==='execute'))console.error(errors.slice(-1300));
  throw Error('Cloudflare could not complete '+args[0]+'. Run Publish again after fixing the message above.');
 }
 return {ok:p.status===0,raw,errors};
}
function install(){
 if(existsSync(wrangler))return;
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
 console.log('\nSelect your personal Workers Free account. Do not select a paid or company account.');
 accounts.forEach((a,i)=>console.log('  '+(i+1)+'. '+(a.name||'Account')+' · …'+a.id.slice(-6)));
 const i=Number(await prompt('Enter the number of the Free account to use, or press Return to cancel.'));
 if(!Number.isInteger(i)||i<1||i>accounts.length)throw Error('Cancelled before publishing.');
 return accounts[i-1].id;
}
async function publish(){
 if(!process.stdin.isTTY||!process.stdout.isTTY)throw Error('Run this from an interactive terminal to keep account details private.');
 console.log('\nDecor Tap  /  Publish to Cloudflare\n');
 console.log('Publishes the sample catalogue on the public web. Customer sign-up is open. No existing enquiries will be uploaded.');
 console.log('Use a Workers Free account only. This launcher never purchases a domain or changes your billing plan.\n');
 mkdirSync(home,{recursive:true,mode:0o700});
 if(process.platform!=='win32')chmodSync(home,0o700);
 if(!existsSync(join(root,'drizzle','0008_login_aliases.sql')))throw Error('The database update for email usernames is missing. Extract the full ZIP and try again.');
 const saved=existsSync(statePath)?siteState(JSON.parse(readFileSync(statePath,'utf8'))):null;
 if(saved)store(saved);
 install();
 const account=await selectAccount(saved);
 process.env.CLOUDFLARE_ACCOUNT_ID=account;
 const state=saved||newRelease(account);
 if(!saved)store(state);
 console.log('\n1 / 3   Preparing the Decor Tap database…');
 const list=()=>databaseID(run(['d1','list','--json'],{quiet:true}).raw,state.worker);
 let id=list();
 if(!id&&!state.db){
  const creation=run(['d1','create',state.worker,'--location','apac','--no-update-config'],{quiet:true,allowFailure:true});
  for(let n=0;n<4&&!id;n++){
   if(n)await new Promise(r=>setTimeout(r,2000));
   id=list();
  }
  if(!id)console.error(creation.errors.slice(-1000));
 }
 if(!id||state.db&&state.db!==id)throw Error('Unable to verify the original database. No replacement was deployed. Check your Cloudflare account.');
 state.db=id;store(state);
 const release=randomBytes(12).toString('hex');
 write(config,JSON.stringify(settings(state,release),null,2));
 write(dbFile,schema(root));
 run(['d1','execute','DB','--config',config,'--remote','--file',dbFile,'--yes'],{quiet:true});
 console.log('2 / 3   Publishing the catalogue and sign-in service…');
 write(secretPath,JSON.stringify({AUTH_PEPPER:state.pepper}));
 const output=run(['deploy','--config',config,'--secrets-file',secretPath],{allowFailure:true,quiet:true});
 if(!output.ok)console.error((output.raw+' '+output.errors).replaceAll(state.pepper,'[private]').slice(-1800));
 rmSync(secretPath,{force:true});
 let url=getURL(output.raw+' '+output.errors,state.worker)||state.url;
 if(!output.ok||!url){
  console.log('If Cloudflare asks for your free workers.dev subdomain, set it in Workers & Pages in your dashboard. Then reopen Publish to resume.');
  throw Error('Publication is unconfirmed. A website address has not been verified.');
 }
 state.url=url;store(state);
 console.log('3 / 3   Checking the live site, database and access controls…');
 let good=false;
 for(let n=0;n<10&&!good;n++){
  if(n)await new Promise(r=>setTimeout(r,3500));
  try{good=await verify(url,release)}catch{}
 }
 if(!good)throw Error('Could not verify '+url+' yet. Reopen Publish after Cloudflare finishes activating your address.');
 console.log('\nYour website is live.\n\nCustomer sign-up   '+url+'/register\nCustomer sign-in   '+url+'\nPlanner sign-in    '+url+'/planner');
 const links=['Decor Tap','','Customer sign-up   '+url+'/register','Customer sign-in   '+url,
  'Planner sign-in    '+url+'/planner','','D1 database        '+state.worker,''].join(process.platform==='win32'?'\r\n':'\n');
 write(join(root,'Website-links.txt'),links);
 const guide=process.platform==='win32'?'step 8 in WINDOWS-SETUP.html':'ADMIN.md';
 console.log('\nD1 database   '+state.worker+'\nRegister as a customer, then follow '+guide+' to grant your account admin access in D1.');
 console.log('Website-links.txt contains the public links. Keep your private site settings in '+home+'.');
 const openBrowser=process.platform==='win32'?'explorer.exe':process.platform==='darwin'?'open':null;
 if(openBrowser)spawn(openBrowser,[url+'/register'],{stdio:'ignore',detached:true}).on('error',()=>{}).unref();
}
try{await publish()}catch(e){console.error('\n'+e.message);process.exitCode=1}
finally{for(const name of [dbFile,secretPath,config])rmSync(name,{force:true})}
