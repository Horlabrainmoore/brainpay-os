import { useQuery } from '@tanstack/react-query';
import { Link, useSearchParams } from 'react-router-dom';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/hooks/useAuth';
import { DashboardLayout } from '@/components/DashboardLayout';
import { CoinbaseDepositModal } from '@/components/CoinbaseDepositModal';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { ArrowDownToLine, RefreshCw } from 'lucide-react';
const PAGE_SIZE=20;
export default function DepositsPage({admin=false}:{admin?:boolean}) {
 const {user}=useAuth(); const [params,setParams]=useSearchParams(); const page=Math.max(0,Number.parseInt(params.get('page')||'0')||0); const offset=page*PAGE_SIZE;
 const role=useQuery({queryKey:['onramp-admin',user?.id],enabled:!!user,queryFn:async()=>{const {data,error}=await supabase.rpc('has_role',{_user_id:user!.id,_role:'admin'});if(error)throw error;return data===true;}});
 const enabled=!!user&&(!admin||role.data===true);
 const sessions=useQuery({queryKey:['onramp-sessions',user?.id,admin,page],enabled,refetchInterval:10000,queryFn:async()=>{
   let q=supabase.from('onramp_sessions').select('id,asset,network,requested_amount,fiat_currency,environment,status,wallet_address,created_at',{count:'exact'});
   if(!admin)q=q.eq('user_id',user!.id);
   const {data,error,count}=await q.order('created_at',{ascending:false}).order('id').range(offset,offset+PAGE_SIZE-1);if(error)throw error;return {rows:data,total:count||0};
 }});
 const transactions=useQuery({queryKey:['onramp-transactions',user?.id,admin,page],enabled,refetchInterval:10000,queryFn:async()=>{
   let q=supabase.from('onramp_transactions').select('id,provider_transaction_id,asset,network,amount,fiat_amount,fiat_currency,status,tx_hash,created_at',{count:'exact'});
   if(!admin)q=q.eq('user_id',user!.id);
   const {data,error,count}=await q.order('created_at',{ascending:false}).order('id').range(offset,offset+PAGE_SIZE-1);if(error)throw error;return {rows:data,total:count||0};
 }});
 const changePage=(n:number)=>setParams(p=>{p.set('page',String(n));return p;});
 return <DashboardLayout title={admin?'Onramp Administration':'Coinbase Deposits'} subtitle={admin?'Provider-confirmed deposit transactions':'Fund your wallet through Coinbase hosted checkout'}>
  {admin&&role.isPending?<p>Checking administrator access…</p>:admin&&role.data!==true?<p role="alert">Administrator access required to view all deposits.</p>:<div className="space-y-6">
   <div className="flex flex-wrap justify-between gap-3"><div className="flex items-center gap-3"><div className="rounded-xl bg-accent p-3 text-primary"><ArrowDownToLine/></div><div><h2 className="text-lg font-semibold">{admin?'Deposit oversight':'A secure path from cash to crypto'}</h2><p className="text-sm text-muted-foreground">USDC on Base · Status refreshes every 10 seconds</p></div></div><div className="flex flex-wrap gap-2">{!admin&&<CoinbaseDepositModal/>}<Button variant="outline" onClick={()=>{sessions.refetch();transactions.refetch();}}><RefreshCw className="h-4 w-4"/>Refresh deposits</Button>{!admin&&role.data&&<Button variant="outline" asChild><Link to="/admin/onramp">Admin overview</Link></Button>}</div></div>
   {params.has('session')&&<div role="status" className="rounded-lg border border-border bg-accent p-4 text-sm">Welcome back. Returning from Coinbase does not confirm payment. Your deposit updates only after a verified Coinbase notification.</div>}
   <Card><CardHeader><CardTitle className="text-base">Deposit sessions</CardTitle></CardHeader><CardContent>{sessions.isPending?<p>Loading deposit sessions…</p>:sessions.error?<p role="alert" className="text-destructive">Could not load deposits. Use Refresh deposits to retry.</p>:!sessions.data?.rows.length?<div className="py-8 text-center"><p className="font-medium">No deposit sessions yet</p><p className="mt-2 text-sm text-muted-foreground">Create a Coinbase checkout to start tracking a deposit here.</p></div>:<Table><TableHeader><TableRow><TableHead>Created</TableHead><TableHead>Destination</TableHead><TableHead>Requested</TableHead><TableHead>Mode</TableHead><TableHead>Status</TableHead></TableRow></TableHeader><TableBody>{sessions.data.rows.map(s=><TableRow key={s.id}><TableCell>{new Date(s.created_at).toLocaleString()}</TableCell><TableCell><span>{s.asset} · {s.network}</span><code className="block text-xs text-muted-foreground">{s.wallet_address.slice(0,6)}…{s.wallet_address.slice(-4)}</code></TableCell><TableCell>{Number(s.requested_amount).toFixed(2)} {s.fiat_currency}</TableCell><TableCell>{s.environment}</TableCell><TableCell><Badge variant="outline">{s.status}</Badge></TableCell></TableRow>)}</TableBody></Table>}</CardContent></Card>
   <Card><CardHeader><CardTitle className="text-base">Coinbase transactions</CardTitle></CardHeader><CardContent>{transactions.isPending?<p>Loading Coinbase transactions…</p>:transactions.error?<p role="alert" className="text-destructive">Could not load Coinbase transactions. Use Refresh deposits to retry.</p>:!transactions.data?.rows.length?<p className="text-sm text-muted-foreground py-6">No verified Coinbase transactions yet. Sandbox transactions are not real funds.</p>:<Table><TableHeader><TableRow><TableHead>Reference</TableHead><TableHead>Received</TableHead><TableHead>Paid</TableHead><TableHead>Status</TableHead><TableHead>Chain reference</TableHead></TableRow></TableHeader><TableBody>{transactions.data.rows.map(t=><TableRow key={t.id}><TableCell className="font-mono text-xs break-all">{t.provider_transaction_id}</TableCell><TableCell>{Number(t.amount).toLocaleString()} {t.asset}</TableCell><TableCell>{Number(t.fiat_amount).toFixed(2)} {t.fiat_currency}</TableCell><TableCell><Badge variant="outline">{t.status}</Badge></TableCell><TableCell className="font-mono text-xs break-all">{t.tx_hash||'Awaiting confirmation'}</TableCell></TableRow>)}</TableBody></Table>}</CardContent></Card>
   <div className="flex items-center justify-end gap-3"><Button variant="outline" disabled={!page} onClick={()=>changePage(page-1)}>Previous deposits</Button><span className="text-sm">Page {page+1}</span><Button variant="outline" disabled={Math.max(sessions.data?.total||0,transactions.data?.total||0)<=offset+PAGE_SIZE} onClick={()=>changePage(page+1)}>Next deposits</Button></div>
  </div>}
 </DashboardLayout>;
}
