// IndexedDB with clients, org, quotes, invoices, counters
const DB_NAME = 'vaibwork-pro-db';
const DB_VER = 2;

export function openDB(){
  return new Promise((resolve, reject)=>{
    const req = indexedDB.open(DB_NAME, DB_VER);
    req.onupgradeneeded = (e)=>{
      const db = e.target.result;
      if(!db.objectStoreNames.contains('clients')){
        db.createObjectStore('clients', {keyPath:'id', autoIncrement:true});
      }
      if(!db.objectStoreNames.contains('org')) db.createObjectStore('org', {keyPath:'key'});
      if(!db.objectStoreNames.contains('quotes')) db.createObjectStore('quotes', {keyPath:'id', autoIncrement:true});
      if(!db.objectStoreNames.contains('invoices')) db.createObjectStore('invoices', {keyPath:'id', autoIncrement:true});
      if(!db.objectStoreNames.contains('counters')) db.createObjectStore('counters', {keyPath:'key'});
    };
    req.onsuccess = ()=>resolve(req.result);
    req.onerror = ()=>reject(req.error);
  });
}

async function tx(store, mode='readonly'){
  const db = await openDB();
  return db.transaction(store, mode).objectStore(store);
}

export async function putClient(c){ const s = await tx('clients','readwrite'); return new Promise((res,rej)=>{ s.put(c); s.transaction.oncomplete=()=>res(); s.transaction.onerror=()=>rej(s.transaction.error); }); }
export async function allClients(){ const s = await tx('clients'); return new Promise((res,rej)=>{ const r=s.getAll(); r.onsuccess=()=>res(r.result); r.onerror=()=>rej(r.error); }); }
export async function deleteClient(id){ const s = await tx('clients','readwrite'); return new Promise((res,rej)=>{ s.delete(id); s.transaction.oncomplete=()=>res(); s.transaction.onerror=()=>rej(s.transaction.error); }); }

export async function getOrg(){ const s = await tx('org'); return new Promise((res,rej)=>{ const r=s.get('profile'); r.onsuccess=()=>res(r.result?.value || {}); r.onerror=()=>rej(r.error); }); }
export async function setOrg(value){ const s = await tx('org','readwrite'); return new Promise((res,rej)=>{ s.put({key:'profile', value}); s.transaction.oncomplete=()=>res(); s.transaction.onerror=()=>rej(s.transaction.error); }); }

export async function saveQuote(q){ const s=await tx('quotes','readwrite'); return new Promise((res,rej)=>{ s.put(q); s.transaction.oncomplete=()=>res(); s.transaction.onerror=()=>rej(s.transaction.error); }); }
export async function allQuotes(){ const s=await tx('quotes'); return new Promise((res,rej)=>{ const r=s.getAll(); r.onsuccess=()=>res(r.result.sort((a,b)=>b.id-a.id)); r.onerror=()=>rej(r.error); }); }
export async function deleteQuote(id){ const s=await tx('quotes','readwrite'); return new Promise((res,rej)=>{ s.delete(id); s.transaction.oncomplete=()=>res(); s.transaction.onerror=()=>rej(s.transaction.error); }); }

export async function saveInvoice(v){ const s=await tx('invoices','readwrite'); return new Promise((res,rej)=>{ s.put(v); s.transaction.oncomplete=()=>res(); s.transaction.onerror=()=>rej(s.transaction.error); }); }
export async function allInvoices(){ const s=await tx('invoices'); return new Promise((res,rej)=>{ const r=s.getAll(); r.onsuccess=()=>res(r.result.sort((a,b)=>b.id-a.id)); r.onerror=()=>rej(r.error); }); }
export async function deleteInvoice(id){ const s=await tx('invoices','readwrite'); return new Promise((res,rej)=>{ s.delete(id); s.transaction.oncomplete=()=>res(); s.transaction.onerror=()=>rej(s.transaction.error); }); }

export async function nextCounter(key, prefix=''){
  const s = await tx('counters','readwrite');
  return new Promise((res,rej)=>{
    const r = s.get(key);
    r.onsuccess = ()=>{
      const cur = r.result?.value || 0;
      const nxt = cur + 1;
      s.put({key, value: nxt});
      s.transaction.oncomplete = ()=> res(prefix + String(nxt).padStart(3,'0'));
      s.transaction.onerror = ()=> rej(s.transaction.error);
    };
    r.onerror = ()=> rej(r.error);
  });
}
