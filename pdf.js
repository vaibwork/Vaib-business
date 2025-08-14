import { getOrg } from './db.js';

function money(n){ return (Math.round((n + Number.EPSILON)*100)/100).toFixed(2); }

async function header(doc, org, title, meta){
  const left = 40, right = 555;
  doc.setFontSize(16); doc.setTextColor(20,50,80);
  doc.text(org.name || 'Your Company', left, 50);
  doc.setFontSize(10); doc.setTextColor(90,110,130);
  const addrLines = (org.address || '') + (org.state? '\n' + org.state : '');
  doc.text([addrLines, `GSTIN: ${org.gstin||''}`, `Phone: ${org.phone||''}  •  Email: ${org.email||''}`], left, 68);
  doc.setFontSize(18); doc.setTextColor(30,90,150);
  doc.text(title, right, 50, {align:'right'});
  doc.setFontSize(10); doc.setTextColor(90,110,130);
  doc.text([`No: ${meta.number}`, `Date: ${meta.date}`], right, 68, {align:'right'});
  doc.setDrawColor(230,230,230); doc.line(left, 80, right, 80);
}

function table(doc, items){
  const head = [['Description','HSN','Qty','Rate','GST %','Amount']];
  const rows = items.map(it=>[it.desc, it.hsn||'', it.qty, money(it.rate), it.gst, money(it.amount)]);
  doc.autoTable({
    head, body: rows, startY: 180, theme:'grid',
    styles:{ fontSize:10, cellPadding:6 },
    headStyles:{ fillColor:[230,244,255], textColor:[20,50,80], lineColor:[220,220,220]},
    bodyStyles:{ lineColor:[230,230,230]},
    columnStyles:{2:{halign:'right'},3:{halign:'right'},4:{halign:'right'},5:{halign:'right'}}
  });
}

function totalsBlock(doc, y, lines){
  const right = 555, boxW = 180; const x = right - boxW;
  doc.roundedRect(x, y-8, boxW, 20 + lines.length*16, 6, 6);
  lines.forEach((t,i)=> doc.text(t, x+10, y + 14 + i*16));
}

export async function makeQuotePDF(data){
  const { jsPDF } = window.jspdf;
  const org = await getOrg();
  const doc = new jsPDF({unit:'pt', format:'a4'});
  await header(doc, org, 'Quotation', {number:data.number, date:data.date});

  // Bill To
  const left = 40;
  doc.setTextColor(20,50,80); doc.setFontSize(12);
  doc.text('Bill To', left, 110);
  doc.setFontSize(10); doc.setTextColor(60,80,100);
  const c = data.client || {};
  const billAddr = [c.name||'', c.address||'', `Phone: ${c.phone||''}`, `Email: ${c.email||''}`, `GSTIN: ${c.gstin||''}`].filter(Boolean);
  doc.text(billAddr, left, 126);

  // Items
  table(doc, data.items);

  // Summary
  let y = doc.lastAutoTable.finalY + 20;
  doc.setFontSize(10); doc.setTextColor(60,80,100);
  doc.text('Notes:', left, y);
  const notes = doc.splitTextToSize(data.notes || '', 360);
  doc.text(notes, left, y+16);

  totalsBlock(doc, y, [
    `Sub-total: ₹${money(data.subtotal)}`,
    `GST: ₹${money(data.gst)}`,
    `Grand Total: ₹${money(data.total)}`
  ]);

  // Footer
  y = 760; doc.setDrawColor(230,230,230); doc.line(40,y,555,y);
  doc.setFontSize(9); doc.setTextColor(120,140,160);
  doc.text('This is a system-generated quotation.', 40, y+16);

  return doc;
}

export async function makeInvoicePDF(data){
  const { jsPDF } = window.jspdf;
  const org = await getOrg();
  const doc = new jsPDF({unit:'pt', format:'a4'});
  await header(doc, org, 'Invoice', {number:data.number, date:data.date});

  // Bill To
  const left = 40;
  doc.setTextColor(20,50,80); doc.setFontSize(12);
  doc.text('Bill To', left, 110);
  doc.setFontSize(10); doc.setTextColor(60,80,100);
  const c = data.client || {};
  const billAddr = [c.name||'', c.address||'', `Phone: ${c.phone||''}`, `Email: ${c.email||''}`, `GSTIN: ${c.gstin||''}`].filter(Boolean);
  doc.text(billAddr, left, 126);

  // Items
  table(doc, data.items);

  // Summary + payment
  let y = doc.lastAutoTable.finalY + 20;
  doc.setFontSize(10); doc.setTextColor(60,80,100);
  doc.text('Notes:', left, y);
  const notes = doc.splitTextToSize(data.notes || '', 300);
  doc.text(notes, left, y+16);

  const bal = Math.max(0, (data.total || 0) - (data.advance || 0));
  totalsBlock(doc, y, [
    `Sub-total: ₹${money(data.subtotal)}`,
    `GST: ₹${money(data.gst)}`,
    `Grand Total: ₹${money(data.total)}`,
    `Advance Paid: ₹${money(data.advance||0)}`,
    `Balance: ₹${money(bal)}`,
    `Payment Method: ${data.payment||''}`
  ]);

  // Bank & UPI box
  const by = y + 130;
  doc.roundedRect(40, by, 300, 90, 6, 6);
  doc.text([
    'Payment Details:',
    `Bank: ${org.bankName||''}`,
    `A/C: ${org.bankAc||''} • IFSC: ${org.bankIfsc||''}`,
    `UPI: ${org.upi||''}`
  ], 50, by+18);

  // Signature (if uploaded)
  if (org.signatureDataUrl){
    try{
      const imgW = 180, imgH = 70;
      doc.addImage(org.signatureDataUrl, 'PNG', 400, by, imgW, imgH, undefined, 'FAST');
      doc.setFontSize(10); doc.setTextColor(60,80,100);
      doc.text('Authorized Signatory', 400, by + imgH + 16);
    }catch(e){
      // ignore bad image
    }
  }

  // Footer
  let fy = 760; doc.setDrawColor(230,230,230); doc.line(40,fy,555,fy);
  doc.setFontSize(9); doc.setTextColor(120,140,160);
  doc.text('Thank you for your business.', 40, fy+16);
  return doc;
}
