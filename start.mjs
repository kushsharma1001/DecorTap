import {randomBytes} from 'node:crypto';
import {writeFileSync} from 'node:fs';
import {createServer} from 'node:http';
import {readFileSync,existsSync,mkdirSync,readdirSync} from 'node:fs';
import {homedir} from 'node:os';
import {join,extname} from 'node:path';
import {fileURLToPath} from 'node:url';
import {spawn} from 'node:child_process';
import {sqlite} from './server/sqlite.mjs';
import {route} from './server/api.mjs';
import {maintain} from './server/push.mjs';
process.umask(0o077);
const folder=join(homedir(),'.decor-tap-web');
mkdirSync(folder,{recursive:true,mode:0o700});
const DB=sqlite(join(folder,'planner.sqlite3'));
const localOnly='http://127.0.0.1:8765';
const secretFile=join(folder,'login.secret');
if(!existsSync(secretFile))writeFileSync(secretFile,randomBytes(32).toString('base64url'),{flag:'wx',mode:0o600});
const env={DB,AUTH_PEPPER:readFileSync(secretFile,'utf8'),APP_ORIGIN:localOnly};
const base=fileURLToPath(new URL('./dist/',import.meta.url));
const files=new Map();
for(const dir of ['','assets/'])for(const name of readdirSync(join(base,dir))){
 if(['.js','.css','.html','.txt','.webp','.woff','.template'].includes(extname(name)))files.set('/'+dir+name,join(base,dir,name));
}
for(const path of ['/','/customer','/register','/submissions','/planner','/inbox']) files.set(path,join(base,'index.html'));
const types={'.template':'text/plain; charset=utf-8','.html':'text/html; charset=utf-8','.css':'text/css; charset=utf-8','.js':'text/javascript; charset=utf-8','.woff':'font/woff','.webp':'image/webp','.txt':'text/plain'};
const staticHeaders=Object.fromEntries(readFileSync(join(base,'_headers'),'utf8').split('\n').filter(line=>line.startsWith('  ')).map(line=>[line.slice(0,line.indexOf(':')).trim(),line.slice(line.indexOf(':')+1).trim()]));
const ctx={waitUntil(p){p.catch(()=>{})}};
const server=createServer(async (req,res)=>{
 try{
  if(req.headers.host!=='127.0.0.1:8765'||!req.url.startsWith('/')||req.url.startsWith('//')){res.writeHead(403);res.end();return}
  const u=new URL(req.url,localOnly);
  if(u.origin!==localOnly){res.writeHead(403);res.end();return}
  if(u.pathname.startsWith('/api/')){
   const headers=new Headers(req.headers);
   headers.set('CF-Connecting-IP','loopback');
   const opts={headers,method:req.method};
   if(!['GET','HEAD'].includes(req.method)){opts.body=req;opts.duplex='half'}
   const out=await route(new Request(u,opts),env,ctx);
   res.writeHead(out.status,Object.fromEntries(out.headers));res.end(Buffer.from(await out.arrayBuffer()));return;
  }
  const file=files.get(u.pathname);
  if(!file||!existsSync(file)||!['GET','HEAD'].includes(req.method)){res.writeHead(404);res.end();return}
  res.writeHead(200,{...staticHeaders,'Content-Type':types[extname(file)],'Cache-Control':'no-cache'});
  res.end(req.method==='HEAD'?undefined:readFileSync(file));
 }catch{if(!res.headersSent)res.writeHead(400);res.end()}
});
server.on('error',err=>{console.error(err.code==='EADDRINUSE'?'Port 8765 is already in use. Close the other instance first.':'Could not start Decor Tap.');process.exit(1)});
server.listen(8765,'127.0.0.1',()=>{
 const url=localOnly+'/register';
 console.log('Decor Tap is running locally at '+url+'\nFor local admin access, follow ADMIN.md using the local database.'+'\nKeep this window open. Press Ctrl+C to stop.');
 const start=process.platform==='darwin'?['open',url]:process.platform==='win32'?['explorer.exe',url]:['xdg-open',url];
 const p=spawn(start[0],start.slice(1),{stdio:'ignore',detached:true});p.on('error',()=>{});p.unref();
});
setInterval(()=>maintain(env).catch(()=>{}),300000).unref();

