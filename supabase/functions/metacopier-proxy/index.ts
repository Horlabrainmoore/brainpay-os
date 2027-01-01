import { corsHeaders as baseCorsHeaders } from 'npm:@supabase/supabase-js@2/cors';
import { z } from 'npm:zod@3.25.76';
import { requireAdmin } from '../_shared/backend.ts';
const corsHeaders={...baseCorsHeaders,'Access-Control-Allow-Headers':`${baseCorsHeaders['Access-Control-Allow-Headers']}, x-correlation-id`,'Access-Control-Expose-Headers':'x-correlation-id'};
const uuid='[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}';
const allowed=new RegExp(`^/rest/api/v1/accounts(?:/${uuid}(?:/(?:symbols|positions|history/positions|performanceMetrics|information))?)?$`);
const schema=z.object({path:z.string().max(200),method:z.enum(['GET','POST']).default('GET'),query:z.record(z.union([z.string().max(100),z.number().finite(),z.boolean(),z.null()])).optional(),body:z.unknown().optional()}).strict();
Deno.serve(async req=>{
 if(req.method==='OPTIONS')return new Response('ok',{headers:corsHeaders});
 const incoming=req.headers.get('x-correlation-id');const correlationId=z.string().uuid().safeParse(incoming).success?incoming!:crypto.randomUUID();const started=Date.now();
 const respond=(data:unknown,status=200)=>new Response(JSON.stringify({...data as Record<string,unknown>,correlationId,correlation_id:correlationId}),{status,headers:{...corsHeaders,'Content-Type':'application/json','x-correlation-id':correlationId}});
 if(req.method!=='POST')return respond({error:'Method not allowed'},405);
 const auth=await requireAdmin(req);if(auth instanceof Response)return respond(await auth.json(),auth.status);
 const payload=schema.safeParse(await req.json().catch(()=>null));if(!payload.success)return respond({error:'Invalid proxy request'},400);
 const p=payload.data;
 if(p.method!=='GET')return respond({error:'Order execution is locked until demo account sandbox verification'},403);
 if(!allowed.test(p.path))return respond({error:'Unsupported MetaCopier endpoint'},400);
 const url=new URL(`https://api.metacopier.io${p.path}`);
 for(const [k,v] of Object.entries(p.query||{})) {if(!['size','from','to','page'].includes(k))return respond({error:'Unsupported query parameter'},400);if(v!=null)url.searchParams.set(k,String(v));}
 const key=Deno.env.get('METACOPIER_API_KEY');if(!key)return respond({error:'MetaCopier is not configured'},503);
 try {
  const upstream=await fetch(url,{headers:{'X-API-KEY':key,Accept:'application/json'},signal:AbortSignal.timeout(20000),redirect:'error'});
  const text=await upstream.text();let data:unknown=null;try{data=text?JSON.parse(text):null;}catch{data={error:'Provider returned an unexpected response'};}
  await auth.client.from('metacopier_proxy_logs').insert({user_id:auth.userId,path:p.path,method:p.method,status:upstream.status,ok:upstream.ok,duration_ms:Date.now()-started,correlation_id:correlationId,error:upstream.ok?null:'Provider request rejected'});
  return respond({status:upstream.status,ok:upstream.ok,data});
 }catch{
  await auth.client.from('metacopier_proxy_logs').insert({user_id:auth.userId,path:p.path,method:p.method,status:502,ok:false,duration_ms:Date.now()-started,correlation_id:correlationId,error:'Provider unavailable'});
  return respond({error:'MetaCopier is temporarily unavailable'},502);
 }
});
