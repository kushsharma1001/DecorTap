import {sql} from "./push.mjs";
const receiptQuery=`SELECT s.seq,s.snapshot,json_extract(r.doc,'$.stage') AS stage
 FROM customer_submissions s JOIN records r ON r.bucket='inbox' AND r.id=s.ticket
 WHERE s.customer=?`;
function receipt(row){
 const snapshot=JSON.parse(row.snapshot);
 return {...snapshot,stage:row.stage||'New'};
}
export async function readSubmissions(db,key,path,search){
 if(path==='/api/submissions'){
  const cursor=Number(search.get('before')||Number.MAX_SAFE_INTEGER);
  if(!Number.isSafeInteger(cursor)||cursor<1)throw Object.assign(Error('Invalid page.'),{status:400});
  const {results}=await sql(db,receiptQuery+' AND s.seq<? ORDER BY s.seq DESC LIMIT 9',key,cursor).all();
  const entries=results.slice(0,8).map(row=>{
   const t=receipt(row);
   return {id:t.id,occasion:t.occasion,created:t.created,stage:t.stage,events:t.events.map(e=>e.name),
    count:t.items.length,subtotal:t.items.reduce((s,i)=>s+i.qty*(i.rate||0),0),custom:t.items.some(i=>i.rate===null)};
  });
  return {entries,next:results.length>8?results[7].seq:null};
 }
 const id=path.slice('/api/submissions/'.length);
 const row=await sql(db,receiptQuery+' AND s.ticket=?',key,id).first();
 if(!row)throw Object.assign(Error('Submission unavailable.'),{status:404});
 return {submission:receipt(row)};
}
