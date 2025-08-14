let gapiInited = false;
let tokenClient = null;

function loadGapi(apiKey){
  return new Promise((resolve) => {
    gapi.load('client', async () => {
      await gapi.client.init({
        apiKey,
        discoveryDocs: ['https://www.googleapis.com/discovery/v1/apis/calendar/v3/rest'],
      });
      gapiInited = true;
      resolve();
    });
  });
}

export async function ensureGoogle(auth){
  const { clientId, apiKey } = auth;
  if (!clientId || !apiKey) throw new Error('Missing Google Client ID or API Key.');
  if (!gapiInited) await loadGapi(apiKey);
  if (!tokenClient){
    tokenClient = google.accounts.oauth2.initTokenClient({
      client_id: clientId,
      scope: 'https://www.googleapis.com/auth/calendar.events',
      callback: () => {}
    });
  }
}

export function signIn(auth){
  return new Promise((resolve, reject)=>{
    try{
      ensureGoogle(auth).then(()=>{
        tokenClient.callback = (resp)=>{
          if (resp.error) reject(resp);
          else resolve(resp.access_token);
        };
        tokenClient.requestAccessToken({prompt:'consent'});
      });
    }catch(e){ reject(e); }
  });
}

export function signOut(){
  const token = gapi?.client?.getToken?.();
  if (token) google.accounts.oauth2.revoke(token.access_token);
}

export async function createMeetEvent(auth, payload){
  await ensureGoogle(auth);
  if (!gapi.client.getToken()) throw new Error('Not signed in');
  const event = {
    summary: `Meeting with ${payload.client.name}`,
    description: payload.notes || '',
    start: { dateTime: payload.startISO },
    end: { dateTime: payload.endISO },
    attendees: [{email: payload.client.email || ''}].filter(a=>a.email),
    conferenceData: { createRequest: { requestId: 'req-' + Date.now(), conferenceSolutionKey:{type:'hangoutsMeet'} } }
  };
  const resp = await gapi.client.calendar.events.insert({
    calendarId: 'primary',
    conferenceDataVersion: 1,
    resource: event
  });
  return resp.result;
}
