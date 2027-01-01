import { createClient } from 'npm:@supabase/supabase-js@2';
import { corsHeaders } from 'npm:@supabase/supabase-js@2/cors';
import { generateJwt } from 'npm:@coinbase/cdp-sdk@1.65.0/auth';
import { z } from 'npm:zod@3.25.76';
import { validateDeposit, isCoinbaseCheckout, verifyCoinbaseSignature, mapOnrampStatus } from './onramp-rules.ts';
const reply = (data: unknown, status=200) => new Response(JSON.stringify(data), {status,headers:{...corsHeaders,'Content-Type':'application/json','Cache-Control':'no-store'}});
const db = () => createClient(Deno.env.get('SUPABASE_URL')!,Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,{auth:{persistSession:false,autoRefreshToken:false}});
const inputSchema = z.object({walletAddress:z.string().max(128),amount:z.string().max(16)}).strict();
export async function createSession(req: Request): Promise<Response> {
  if (req.method === 'OPTIONS') return new Response('ok',{headers:corsHeaders});
  if (req.method !== 'POST') return reply({error:'Method not allowed'},405);
  const requestId=crypto.randomUUID(); let sessionId: string | undefined;
  try {
    const auth=req.headers.get('Authorization');
    if (!auth?.startsWith('Bearer ')) return reply({error:'Sign in to make a deposit',requestId},401);
    const client=createClient(Deno.env.get('SUPABASE_URL')!,Deno.env.get('SUPABASE_ANON_KEY')!,{global:{headers:{Authorization:auth}}});
    const {data,error}=await client.auth.getUser();
    if(error || !data.user) return reply({error:'Sign in to make a deposit',requestId},401);
    const body=inputSchema.safeParse(await req.json().catch(()=>null));
    if(!body.success) return reply({error:'Invalid deposit details',requestId},400);
    const invalid=validateDeposit(body.data); if(invalid) return reply({error:invalid,requestId},400);
    const keyId=Deno.env.get('COINBASE_API_KEY_ID'); const keySecret=Deno.env.get('COINBASE_API_KEY_SECRET'); const webhookSecret=Deno.env.get('COINBASE_WEBHOOK_SECRET');
    if(!keyId || !keySecret || !webhookSecret) return reply({error:'Coinbase deposits are not configured yet. The owner must add CDP credentials and the webhook signing secret.',requestId},503);
    // Sandbox until explicitly configured and end-to-end verified by the owner.
    const environment=Deno.env.get('COINBASE_ONRAMP_ENVIRONMENT') === 'live' ? 'live' : 'sandbox';
    sessionId=crypto.randomUUID(); const partnerRef=environment==='sandbox'?`sandbox-${sessionId}`:sessionId;
    const admin=db(); const {error:insertError}=await admin.from('onramp_sessions').insert({id:sessionId,user_id:data.user.id,partner_ref:partnerRef,asset:'USDC',network:'base',wallet_address:body.data.walletAddress,requested_amount:Number(body.data.amount),environment});
    if(insertError) throw new Error('session_write');
    const host='api.cdp.coinbase.com'; const path='/platform/v2/onramp/sessions';
    const jwt=await generateJwt({apiKeyId:keyId,apiKeySecret:keySecret,requestMethod:'POST',requestHost:host,requestPath:path,expiresIn:120});
    // Fixed published return URL; never accept arbitrary caller redirect destinations or spoofed IP headers.
    const redirectUrl=`https://brainpay-os.lovable.app/deposits?session=${sessionId}`;
    const upstream=await fetch(`https://${host}${path}`,{method:'POST',headers:{Authorization:`Bearer ${jwt}`,'Content-Type':'application/json'},body:JSON.stringify({destinationAddress:body.data.walletAddress,purchaseCurrency:'USDC',destinationNetwork:'base',paymentAmount:Number(body.data.amount).toFixed(2),paymentCurrency:'USD',partnerUserRef:partnerRef,redirectUrl}),signal:AbortSignal.timeout(20000)});
    if(!upstream.ok){ console.error(JSON.stringify({operation:'coinbase_session',requestId,status:upstream.status})); throw new Error('provider_rejected'); }
    const result=await upstream.json(); const checkoutUrl=result?.session?.onrampUrl;
    if(typeof checkoutUrl!=='string' || !isCoinbaseCheckout(checkoutUrl)) throw new Error('invalid_checkout');
    const {error:updateError}=await admin.from('onramp_sessions').update({status:'pending',updated_at:new Date().toISOString()}).eq('id',sessionId).eq('status','creating');
    if(updateError) throw new Error('session_write');
    console.info(JSON.stringify({operation:'coinbase_session',requestId,status:201}));
    return reply({sessionId,checkoutUrl,environment,requestId},201);
  } catch {
    if(sessionId) await db().from('onramp_sessions').update({status:'failed',error_code:'session_creation_failed',updated_at:new Date().toISOString()}).eq('id',sessionId).eq('status','creating');
    console.error(JSON.stringify({operation:'coinbase_session',requestId,status:502}));
    return reply({error:'Coinbase checkout could not be created. No payment was initiated. Try again or ask the owner to check Coinbase configuration.',requestId},502);
  }
}
const money=z.object({value:z.string().regex(/^\d{1,18}(\.\d{1,18})?$/),currency:z.string().max(20)});
const eventSchema=z.object({eventType:z.string(),transactionId:z.string().min(1).max(128),partnerUserRef:z.string().min(1).max(50),status:z.string(),purchaseCurrency:z.string().max(20),purchaseNetwork:z.string().max(40),walletAddress:z.string().max(128),purchaseAmount:money,paymentTotal:money,txHash:z.string().max(256).optional()});
export async function receiveWebhook(req: Request): Promise<Response> {
  if(req.method==='OPTIONS') return new Response('ok',{headers:corsHeaders});
  if(req.method!=='POST') return reply({error:'Method not allowed'},405);
  const requestId=crypto.randomUUID();
  try {
    const raw=await req.text(); if(raw.length>65536) return reply({error:'Payload too large'},413);
    const secret=Deno.env.get('COINBASE_WEBHOOK_SECRET');
    if(!secret) return reply({error:'Webhook is not configured',requestId},503);
    if(!await verifyCoinbaseSignature(raw,req.headers.get('X-Webhook-Signature')??req.headers.get('X-Hook0-Signature'),secret)) { console.warn(JSON.stringify({operation:'coinbase_webhook',requestId,status:401})); return reply({error:'Invalid webhook signature',requestId},401); }
    const json=JSON.parse(raw); const payload=json.data??json;
    const parsed=eventSchema.safeParse(payload);
    if(!parsed.success) return reply({error:'Invalid onramp event',requestId},400);
    const e=parsed.data;
    if(!['onramp.transaction.created','onramp.transaction.updated','onramp.transaction.success','onramp.transaction.failed'].includes(e.eventType)) return reply({received:true,ignored:true});
    const status=mapOnrampStatus(e.status); if(!status) return reply({received:true,ignored:true});
    // Use the signed delivery timestamp for ordering; completed statuses are irreversible in the ledger.
    const sig=req.headers.get('X-Webhook-Signature')??req.headers.get('X-Hook0-Signature')!;
    const t=sig.split(',').find(v=>v.trim().startsWith('t='))!.trim().slice(2);
    const {data,error}=await db().rpc('apply_onramp_update',{p_ref:e.partnerUserRef,p_transaction_id:e.transactionId,p_status:status,p_asset:e.purchaseCurrency,p_network:e.purchaseNetwork,p_wallet:e.walletAddress,p_amount:Number(e.purchaseAmount.value),p_fiat_amount:Number(e.paymentTotal.value),p_fiat_currency:e.paymentTotal.currency,p_tx_hash:e.txHash||null,p_event_at:new Date(Number(t)*1000).toISOString()});
    if(error) throw new Error('webhook_write');
    if(data==='mismatch') return reply({error:'Transaction does not match the deposit session',requestId},409);
    if(data==='unknown_session') return reply({error:'Deposit session not found',requestId},404);
    console.info(JSON.stringify({operation:'coinbase_webhook',requestId,status:200,result:data}));
    return reply({received:true,result:data,requestId});
  } catch {
    console.error(JSON.stringify({operation:'coinbase_webhook',requestId,status:500}));
    return reply({error:'Webhook could not be processed; retry delivery',requestId},500);
  }
}
