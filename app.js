import { openDB, putClient, allClients, deleteClient, getOrg, setOrg, saveQuote, allQuotes, deleteQuote, saveInvoice, allInvoices, deleteInvoice, nextCounter } from './db.js';
import { makeQuotePDF, makeInvoicePDF } from './pdf.js';
import { signIn, signOut, createMeetEvent } from './google.js';
import { shareViaWhatsApp, sendWithCloudAPI } from './whatsapp.js';

// Tabs
const tabs = document.querySelectorAll('.tab-btn');
const sections = document.querySelectorAll('.tab');
tabs.forEach(btn=>btn.addEventListener('click', ()=>{
  tabs.forEach(b=>b.classList.remove('active'));
  sections.forEach(s=>s.classList.remove('active'));
  btn.classList.add('active');
  document.getElementById(btn.dataset.tab).classList.add('active');
}));

// PWA install
let deferredPrompt;
const installBtn = document.getElementById('install');
window.addEventListener('beforeinstallprompt', (e)=>{ e.preventDefault(); deferredPrompt = e; installBtn.style.display = 'inline-block'; });
installBtn.addEventListener('click', async()=>{ if (deferredPrompt){ deferredPrompt.prompt(); deferredPrompt = null; } });

// Init DB
openDB();

// Utilities
function todayISO(){ return new Date().toISOString().slice(0,10); }
function calcSummary(items){
  const subtotal = items.reduce((a,b)=>a + (b.qty*b.rate), 0);
  const gst = items.reduce((a,b)=>a + (b.qty*b.rate*b.gst/100), 0);
  return { subtotal, gst, total: subtotal + gst };
}
function collectItems(container){
  return Array.from(container.querySelectorAll('.item-row')).map(r=>{
    const qty= +r.querySelector('.qty').value||0;
    const rate= +r.querySelector('.rate').value||0;
    const gst= +r.querySelector('.gst').value||0;
    const amount = qty*rate + (qty*rate*gst/100);
    return { desc:r.querySelector('.desc').value, hsn:r.querySelector('.hsn').value, qty, rate, gst, amount };
  });
}
async function getClientById(id){ return (await allClients()).find(c=>c.id===+id); }
async function refreshClientSelects(){
  const all = await allClients();
  const opts = ['<option value="">Select</option>'].concat(all.map(c=>`<option value="${c.id}">${c.name}</option>`));
  for (const id of ['meet-client','quote-client','inv-client']){
    const sel = document.getElementById(id);
    sel.innerHTML = opts.join('');
  }
}

// Settings (Org)
const orgForm = document.getElementById('org-form');
orgForm.addEventListener('submit', async (e)=>{
  e.preventDefault();
  const value = {
    name: document.getElementById('org-name').value.trim(),
    gstin: document.getElementById('org-gstin').value.trim(),
    phone: document.getElementById('org-phone').value.trim(),
    email: document.getElementById('org-email').value.trim(),
    address: document.getElementById('org-address').value.trim(),
    state: document.getElementById('org-state').value.trim(),
    qPrefix: document.getElementById('org-q-prefix').value.trim(),
    invPrefix: document.getElementById('org-inv-prefix').value.trim(),
    bankName: document.getElementById('org-bank-name').value.trim(),
    bankAc: document.getElementById('org-bank-ac').value.trim(),
    bankIfsc: document.getElementById('org-bank-ifsc').value.trim(),
    upi: document.getElementById('org-upi').value.trim(),
    signatureDataUrl: window._signatureDataUrl || window._loadedSignature || ''
  };
  await setOrg(value);
  alert('Company saved');
});
async function loadOrg(){
  const o = await getOrg();
  document.getElementById('org-name').value = o.name || '';
  document.getElementById('org-gstin').value = o.gstin || '';
  document.getElementById('org-phone').value = o.phone || '';
  document.getElementById('org-email').value = o.email || '';
  document.getElementById('org-address').value = o.address || '';
  document.getElementById('org-state').value = o.state || '';
  document.getElementById('org-q-prefix').value = o.qPrefix || 'Q-';
  document.getElementById('org-inv-prefix').value = o.invPrefix || 'INV-';
  document.getElementById('org-bank-name').value = o.bankName || '';
  document.getElementById('org-bank-ac').value = o.bankAc || '';
  document.getElementById('org-bank-ifsc').value = o.bankIfsc || '';
  document.getElementById('org-upi').value = o.upi || '';
  if (o.signatureDataUrl){
    const img = document.getElementById('org-signature-preview');
    img.src = o.signatureDataUrl;
    window._loadedSignature = o.signatureDataUrl;
  }
}
loadOrg();

// Signature upload
document.getElementById('org-signature').addEventListener('change', (e)=>{
  const f = e.target.files?.[0];
  if (!f) return;
  const reader = new FileReader();
  reader.onload = ()=>{
    window._signatureDataUrl = reader.result;
    document.getElementById('org-signature-preview').src = reader.result;
  };
  reader.readAsDataURL(f);
});
document.getElementById('org-signature-clear').addEventListener('click', ()=>{
  window._signatureDataUrl = '';
  document.getElementById('org-signature-preview').src = '';
});

// Clients CRUD
const clientForm = document.getElementById('client-form');
const clientReset = document.getElementById('client-reset');
const clientList = document.getElementById('client-list');
const clientSearch = document.getElementById('client-search');

clientForm.addEventListener('submit', async (e)=>{
  e.preventDefault();
  const id = Number(document.getElementById('client-id').value) || undefined;
  const c = {
    id,
    name: document.getElementById('client-name').value.trim(),
    phone: document.getElementById('client-phone').value.trim(),
    email: document.getElementById('client-email').value.trim(),
    gstin: document.getElementById('client-gstin').value.trim(),
    address: document.getElementById('client-address').value.trim()
  };
  await putClient(c);
  clientForm.reset(); document.getElementById('client-id').value='';
  refreshClients(); refreshClientSelects();
});
clientReset.addEventListener('click', ()=>{ clientForm.reset(); document.getElementById('client-id').value=''; });
clientSearch.addEventListener('input', refreshClients);

async function refreshClients(){
  const all = await allClients();
  const q = (clientSearch.value||'').toLowerCase();
  const filtered = all.filter(c => [c.name,c.phone,c.email].join(' ').toLowerCase().includes(q));
  clientList.innerHTML = filtered.map(c=>`
    <div class="row">
      <div>
        <div><strong>${c.name||''}</strong></div>
        <div class="small">${c.phone||''} • ${c.email||''}</div>
      </div>
      <button data-edit="${c.id}" class="secondary">Edit</button>
      <button data-del="${c.id}" class="secondary">Delete</button>
    </div>`).join('');
  clientList.querySelectorAll('button[data-edit]').forEach(b=>b.addEventListener('click', ()=>loadClient(+b.dataset.edit)));
  clientList.querySelectorAll('button[data-del]').forEach(b=>b.addEventListener('click', async()=>{ if(confirm('Delete client?')){ await deleteClient(+b.dataset.del); refreshClients(); refreshClientSelects(); } }));
}
async function loadClient(id){
  const all = await allClients();
  const c = all.find(x=>x.id===id); if(!c) return;
  document.getElementById('client-id').value = c.id;
  document.getElementById('client-name').value = c.name || '';
  document.getElementById('client-phone').value = c.phone || '';
  document.getElementById('client-email').value = c.email || '';
  document.getElementById('client-gstin').value = c.gstin || '';
  document.getElementById('client-address').value = c.address || '';
}
refreshClients(); refreshClientSelects();

// Meetings (Google)
const meetForm = document.getElementById('meet-form');
const meetResult = document.getElementById('meet-result');
function iso(dt){ return new Date(dt).toISOString(); }
meetForm.addEventListener('submit', async (e)=>{
  e.preventDefault();
  const all = await allClients();
  const client = all.find(c=> c.id === +document.getElementById('meet-client').value);
  if (!client) return alert('Select a client');
  const startISO = iso(document.getElementById('meet-datetime').value);
  const dur = Number(document.getElementById('meet-duration').value)||30;
  const endISO = new Date(new Date(startISO).getTime() + dur*60000).toISOString();
  const notes = document.getElementById('meet-notes').value;
  const auth = { clientId: document.getElementById('google-client-id').value.trim(), apiKey: document.getElementById('google-api-key').value.trim() };
  try{
    const ev = await createMeetEvent(auth, {client, startISO, endISO, notes});
    const meetLink = ev.hangoutLink || (ev.conferenceData?.entryPoints?.[0]?.uri) || '';
    meetResult.innerHTML = `<div class="card"><strong>Event Created:</strong><br>
      <a href="${ev.htmlLink}" target="_blank">Open in Google Calendar</a><br>
      Meet: <a href="${meetLink}" target="_blank">${meetLink}</a></div>`;
  }catch(err){
    meetResult.innerHTML = `<p class="hint">Error: ${err.message||err}</p>`;
  }
});

// QUOTATIONS
const qForm = document.getElementById('quote-form');
const qItems = document.getElementById('quote-items');
const qAdd = document.getElementById('quote-add-item');
const qSub = document.getElementById('quote-sum-sub');
const qGst = document.getElementById('quote-sum-gst');
const qGrand = document.getElementById('quote-sum-grand');
const qList = document.getElementById('quote-list');

function addRow(container, data={}){
  const row = document.createElement('div'); row.className='item-row';
  row.innerHTML = `
    <input placeholder="Description" class="desc" value="${data.desc||''}" required>
    <input placeholder="HSN" class="hsn" value="${data.hsn||''}">
    <input type="number" min="0" step="1" class="qty" value="${data.qty||1}">
    <input type="number" min="0" step="0.01" class="rate" value="${data.rate||0}">
    <input type="number" min="0" step="0.1" class="gst" value="${data.gst||18}">
    <input class="amount" readonly>
    <button type="button" class="secondary del">✕</button>`;
  container.appendChild(row);
  const calc = ()=>recalcAll();
  row.querySelectorAll('input').forEach(i=>i.addEventListener('input', calc));
  row.querySelector('.del').addEventListener('click', ()=>{ row.remove(); recalcAll(); });
}

function recalc(container, subEl, gstEl, grandEl){
  const items = collectItems(container);
  const s = calcSummary(items);
  subEl.textContent = s.subtotal.toFixed(2);
  gstEl.textContent = s.gst.toFixed(2);
  grandEl.textContent = s.total.toFixed(2);
  return s;
}
function recalcAll(){
  recalc(qItems, qSub, qGst, qGrand);
  const s = recalc(iItems, iSub, iGst, iGrand);
  const adv = +document.getElementById('inv-advance').value||0;
  document.getElementById('inv-balance').textContent = (s.total - adv).toFixed(2);
}

qAdd.addEventListener('click', ()=> addRow(qItems, {qty:1, gst:18}));
addRow(qItems, {qty:1, gst:18});
document.getElementById('quote-date').value = todayISO();

document.getElementById('quote-download').addEventListener('click', async()=>{
  const client = await getClientById(document.getElementById('quote-client').value);
  const items = collectItems(qItems);
  const s = calcSummary(items);
  const data = {
    number: document.getElementById('quote-number').value.trim() || await nextCounter('quote', (await getOrg()).qPrefix || 'Q-'),
    date: document.getElementById('quote-date').value,
    client, items,
    notes: document.getElementById('quote-notes').value,
    ...s
  };
  const pdf = await makeQuotePDF(data);
  pdf.save(`Quotation-${data.number}.pdf`);
});

document.getElementById('quote-share').addEventListener('click', async()=>{
  const client = await getClientById(document.getElementById('quote-client').value);
  const items = collectItems(qItems);
  const s = calcSummary(items);
  const data = {
    number: document.getElementById('quote-number').value.trim() || await nextCounter('quote', (await getOrg()).qPrefix || 'Q-'),
    date: document.getElementById('quote-date').value,
    client, items,
    notes: document.getElementById('quote-notes').value,
    ...s
  };
  const pdf = await makeQuotePDF(data);
  const blob = pdf.output('blob');
  const file = new File([blob], `Quotation-${data.number}.pdf`, {type:'application/pdf'});
  const text = `Quotation ${data.number}\nClient: ${data.client?.name||''}\nTotal: ₹${s.total.toFixed(2)}`;
  await shareViaWhatsApp({text, file, filename:file.name});
});

document.getElementById('quote-save').addEventListener('click', async()=>{
  const client = await getClientById(document.getElementById('quote-client').value);
  const items = collectItems(qItems);
  const s = calcSummary(items);
  const o = await getOrg();
  const number = document.getElementById('quote-number').value.trim() || await nextCounter('quote', o.qPrefix || 'Q-');
  const data = { number, date: document.getElementById('quote-date').value, client, items, notes: document.getElementById('quote-notes').value, ...s };
  await saveQuote(data);
  alert('Quotation saved');
  refreshQuotes();
});

async function refreshQuotes(){
  const list = await allQuotes();
  qList.innerHTML = list.map(q=>`
    <div class="row">
      <div>
        <div><strong>${q.number}</strong> — ₹${q.total.toFixed(2)}</div>
        <div class="small">${q.date} • ${q.client?.name||''}</div>
      </div>
      <button data-dl="${q.id}" class="secondary">PDF</button>
      <button data-del="${q.id}" class="secondary">Delete</button>
    </div>`).join('');
  qList.querySelectorAll('button[data-dl]').forEach(b=>b.addEventListener('click', async()=>{
    const q = (await allQuotes()).find(x=>x.id===+b.dataset.dl);
    const pdf = await makeQuotePDF(q); pdf.save(`Quotation-${q.number}.pdf`);
  }));
  qList.querySelectorAll('button[data-del]').forEach(b=>b.addEventListener('click', async()=>{
    if (confirm('Delete quotation?')){ await deleteQuote(+b.dataset.del); refreshQuotes(); }
  }));
}
refreshQuotes();

// INVOICES
const iForm = document.getElementById('inv-form');
const iItems = document.getElementById('inv-items');
const iAdd = document.getElementById('inv-add-item');
const iSub = document.getElementById('inv-sum-sub');
const iGst = document.getElementById('inv-sum-gst');
const iGrand = document.getElementById('inv-sum-grand');
const iList = document.getElementById('inv-list');

iAdd.addEventListener('click', ()=> addRow(iItems, {qty:1, gst:18}));
addRow(iItems, {qty:1, gst:18});
document.getElementById('inv-date').value = todayISO();

document.getElementById('inv-advance').addEventListener('input', recalcAll);

document.getElementById('inv-download').addEventListener('click', async()=>{
  const client = await getClientById(document.getElementById('inv-client').value);
  const items = collectItems(iItems);
  const s = calcSummary(items);
  const advance = +document.getElementById('inv-advance').value || 0;
  const payment = document.getElementById('inv-payment').value;
  const data = {
    number: document.getElementById('inv-number').value.trim() || await nextCounter('invoice', (await getOrg()).invPrefix || 'INV-'),
    date: document.getElementById('inv-date').value, client, items, notes: document.getElementById('inv-notes').value,
    advance, payment, ...s
  };
  const pdf = await makeInvoicePDF(data);
  pdf.save(`Invoice-${data.number}.pdf`);
});

document.getElementById('inv-share').addEventListener('click', async()=>{
  const client = await getClientById(document.getElementById('inv-client').value);
  const items = collectItems(iItems);
  const s = calcSummary(items);
  const advance = +document.getElementById('inv-advance').value || 0;
  const payment = document.getElementById('inv-payment').value;
  const data = {
    number: document.getElementById('inv-number').value.trim() || await nextCounter('invoice', (await getOrg()).invPrefix || 'INV-'),
    date: document.getElementById('inv-date').value, client, items, notes: document.getElementById('inv-notes').value,
    advance, payment, ...s
  };
  const pdf = await makeInvoicePDF(data);
  const blob = pdf.output('blob');
  const file = new File([blob], `Invoice-${data.number}.pdf`, {type:'application/pdf'});
  const bal = (s.total - advance).toFixed(2);
  const text = `Invoice ${data.number}\nClient: ${data.client?.name||''}\nTotal: ₹${s.total.toFixed(2)}\nAdvance: ₹${advance.toFixed(2)}\nBalance: ₹${bal}`;
  await shareViaWhatsApp({text, file, filename:file.name});
});

document.getElementById('inv-save').addEventListener('click', async()=>{
  const client = await getClientById(document.getElementById('inv-client').value);
  const items = collectItems(iItems);
  const s = calcSummary(items);
  const o = await getOrg();
  const number = document.getElementById('inv-number').value.trim() || await nextCounter('invoice', o.invPrefix || 'INV-');
  const advance = +document.getElementById('inv-advance').value || 0;
  const payment = document.getElementById('inv-payment').value;
  const data = { number, date: document.getElementById('inv-date').value, client, items, notes: document.getElementById('inv-notes').value, advance, payment, ...s };
  await saveInvoice(data);
  alert('Invoice saved');
  refreshInvoices();
});

async function refreshInvoices(){
  const list = await allInvoices();
  iList.innerHTML = list.map(v=>{
    const bal = (v.total - (v.advance||0)).toFixed(2);
    return `<div class="row">
      <div>
        <div><strong>${v.number}</strong> — ₹${v.total.toFixed(2)} (Bal ₹${bal})</div>
        <div class="small">${v.date} • ${v.client?.name||''} • ${v.payment||''}</div>
      </div>
      <button data-dl="${v.id}" class="secondary">PDF</button>
      <button data-del="${v.id}" class="secondary">Delete</button>
    </div>`;
  }).join('');
  iList.querySelectorAll('button[data-dl]').forEach(b=>b.addEventListener('click', async()=>{
    const v = (await allInvoices()).find(x=>x.id===+b.dataset.dl);
    const pdf = await makeInvoicePDF(v); pdf.save(`Invoice-${v.number}.pdf`);
  }));
  iList.querySelectorAll('button[data-del]').forEach(b=>b.addEventListener('click', async()=>{
    if (confirm('Delete invoice?')){ await deleteInvoice(+b.dataset.del); refreshInvoices(); }
  }));
}
refreshInvoices();

// Google buttons
document.getElementById('google-signin').addEventListener('click', async()=>{
  const auth = { clientId: document.getElementById('google-client-id').value.trim(), apiKey: document.getElementById('google-api-key').value.trim() };
  try{ await signIn(auth); alert('Signed in to Google'); }catch(e){ alert('Sign-in failed: ' + (e.error || e.message || e)); }
});
document.getElementById('google-signout').addEventListener('click', ()=>{ signOut(); alert('Signed out'); });

// WhatsApp Cloud test
document.getElementById('test-wa').addEventListener('click', async()=>{
  try{
    const phoneId = document.getElementById('wa-phone-id').value.trim();
    const token = document.getElementById('wa-token').value.trim();
    const recipient = document.getElementById('wa-recipient').value.trim();
    // Build a tiny sample invoice PDF for testing
    const client = (await allClients())[0] || {name:'Test Client'};
    const data = { number:'TEST-001', date: todayISO(), client, items:[{desc:'Sample',hsn:'',qty:1,rate:100,gst:18,amount:118}], subtotal:100,gst:18,total:118, advance:0, payment:'UPI' };
    const pdf = await makeInvoicePDF(data);
    const blob = pdf.output('blob');
    const file = new File([blob], `Invoice-${data.number}.pdf`, {type:'application/pdf'});
    const r = await sendWithCloudAPI({phoneId, token, recipient, file, filename:file.name, caption:`Invoice ${data.number}`});
    alert('Sent via Cloud API: ' + JSON.stringify(r));
  }catch(e){ alert('Cloud API error: ' + (e.message || e)); }
});

// Initial state
refreshClientSelects();
