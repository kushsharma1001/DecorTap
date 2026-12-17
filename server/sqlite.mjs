import {DatabaseSync} from 'node:sqlite';
import {readFileSync,readdirSync} from 'node:fs';
export function sqlite(filename=':memory:'){
 const raw=new DatabaseSync(filename);
 raw.exec('PRAGMA foreign_keys=ON; PRAGMA journal_mode=WAL; PRAGMA busy_timeout=3000;');
 const root=new URL('../drizzle/',import.meta.url);
 for(const name of readdirSync(root).filter(x=>x.endsWith('.sql')).sort())raw.exec(readFileSync(new URL(name,root),'utf8'));
 function prep(text,args=[]){
  const stmt=raw.prepare(text);
  return {bind(...params){return prep(text,params)},
   first(){return stmt.get(...args)||null},
   run(){return {meta:stmt.run(...args)}},
   all(){return {results:stmt.all(...args)}}};
 }
 return {prepare:prep,exec:script=>raw.exec(script),close:()=>raw.close(),batch(queries){
  raw.exec('BEGIN IMMEDIATE');
  try{const out=queries.map(q=>q.all());raw.exec('COMMIT');return out}
  catch(e){raw.exec('ROLLBACK');throw e}
 }};
}

