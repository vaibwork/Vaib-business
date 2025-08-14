export async function shareViaWhatsApp({text, file, filename}){
  try{
    if (navigator.share && file){
      await navigator.share({title: filename || 'document.pdf', text, files:[file]});
      return {ok:true, method:'web-share'};
    }
  }catch(e){}
  const url = 'https://wa.me/?text=' + encodeURIComponent(text);
  window.open(url, '_blank');
  return {ok:true, method:'wa.me'};
}

export async function sendWithCloudAPI({phoneId, token, recipient, file, filename, caption}){
  if (!phoneId || !token || !recipient) throw new Error('Missing WA Cloud API config');
  const form = new FormData();
  form.append('file', file, filename || 'document.pdf');
  form.append('type','application/pdf');
  const upload = await fetch(`https://graph.facebook.com/v20.0/${phoneId}/media`, {
    method:'POST',
    headers:{ Authorization: 'Bearer ' + token },
    body: form
  });
  const up = await upload.json();
  if (!up.id) throw new Error('Upload failed: ' + JSON.stringify(up));
  const send = await fetch(`https://graph.facebook.com/v20.0/${phoneId}/messages`, {
    method:'POST',
    headers:{ 'Content-Type':'application/json', Authorization: 'Bearer ' + token },
    body: JSON.stringify({
      messaging_product:'whatsapp',
      to: recipient,
      type:'document',
      document:{ id: up.id, caption: caption || '' }
    })
  });
  const sent = await send.json();
  if (!sent.messages) throw new Error('Send failed: ' + JSON.stringify(sent));
  return sent;
}
