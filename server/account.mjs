export function emailAddress(value){
 const address=String(value||'').trim().toLowerCase();
 if(!/^[a-z0-9._+-]+@[a-z0-9.-]+\.[a-z]{2,}$/.test(address)||address.length>160)throw Error('Enter a valid email address.');
 return address;
}
