import { createSession, receiveWebhook } from '../_shared/coinbase-handlers.ts';
import { corsHeaders } from 'npm:@supabase/supabase-js@2/cors';
Deno.serve(req => {
  const path = new URL(req.url).pathname;
  if(path.endsWith('/api/onramp/create-session')) return createSession(req);
  if(path.endsWith('/api/onramp/webhook')) return receiveWebhook(req);
  return new Response(JSON.stringify({error:'Not found'}),{status:404,headers:{...corsHeaders,'Content-Type':'application/json'}});
});
