import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { metacopier } from '@/lib/metacopier';
import { orderTypes,isPendingOrder,validateMetaCopierOrder,type MetaCopierOrder } from '@/lib/metacopier-orders';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select,SelectTrigger,SelectValue,SelectContent,SelectItem } from '@/components/ui/select';
import { Dialog,DialogContent,DialogHeader,DialogTitle,DialogDescription } from '@/components/ui/dialog';
export function MetaCopierOrderTicket({accountId}:{accountId?:string}) {
 const [order,setOrder]=useState<MetaCopierOrder>({orderType:'Buy',symbol:'',volume:0,openPrice:0,stopLoss:0,takeProfit:0,requestId:0});const [error,setError]=useState<string|null>(null);const [review,setReview]=useState<MetaCopierOrder|null>(null);
 const symbols=useQuery({queryKey:['mc-symbols',accountId],enabled:!!accountId,queryFn:()=>metacopier.getSymbols(accountId!),retry:false});
 const selected=symbols.data?.find(s=>s.name===order.symbol);
 return <div className="rounded-lg border border-border p-5 space-y-4"><h3 className="font-semibold">Order ticket</h3><p className="text-sm text-muted-foreground">Review an order using broker symbol limits. Submission is locked until a demo account and sandbox execution are verified.</p>
 <form className="space-y-4" onSubmit={e=>{e.preventDefault();const invalid=validateMetaCopierOrder(order,selected);setError(invalid);if(!invalid)setReview({...order});}}>
 <div className="grid gap-4 sm:grid-cols-2"><div className="space-y-2"><Label>Trading symbol</Label><Select value={order.symbol} onValueChange={symbol=>{const s=symbols.data?.find(v=>v.name===symbol);setOrder({...order,symbol,volume:s?.minimalVolume??0});}} disabled={!accountId||symbols.isPending}><SelectTrigger aria-label="Trading symbol"><SelectValue placeholder="Select a symbol"/></SelectTrigger><SelectContent>{symbols.data?.filter(s=>!s.disabled).map(s=><SelectItem key={s.name} value={s.name}>{s.name}</SelectItem>)}</SelectContent></Select></div><div className="space-y-2"><Label>Order type</Label><Select value={order.orderType} onValueChange={value=>setOrder({...order,orderType:value as MetaCopierOrder['orderType'],openPrice:0})}><SelectTrigger aria-label="Order type"><SelectValue/></SelectTrigger><SelectContent>{orderTypes.map(t=><SelectItem key={t} value={t}>{t}</SelectItem>)}</SelectContent></Select></div>
 {(['volume','openPrice','stopLoss','takeProfit'] as const).map((field,i)=><div className="space-y-2" key={field}><Label htmlFor={`mc-${field}`}>{['Volume (lots)','Entry price','Stop loss','Take profit'][i]}</Label><Input id={`mc-${field}`} type="number" step="any" value={order[field]} disabled={field==='openPrice'&&!isPendingOrder(order.orderType)} onChange={e=>setOrder({...order,[field]:e.target.value===''?NaN:Number(e.target.value)})}/></div>)}</div>
 {selected&&<p className="text-xs text-muted-foreground">Volume: {selected.minimalVolume}–{selected.maximalVolume} lots · Step {selected.stepVolume}. Zero stop loss or take profit means none.</p>}
 <Label htmlFor="mc-comment">Comment (optional)</Label><Input id="mc-comment" maxLength={23} value={order.comment||''} onChange={e=>setOrder({...order,comment:e.target.value})}/>
 {(error||symbols.error)&&<p role="alert" className="text-destructive text-sm">{error||'Could not load symbol limits. Refresh the account and try again.'}</p>}<Button disabled={!accountId||!selected}>Review order</Button>
 </form><Dialog open={!!review} onOpenChange={v=>!v&&setReview(null)}><DialogContent><DialogHeader><DialogTitle>Review MetaCopier order</DialogTitle><DialogDescription>No order will be placed during recovery. Verify a demo account before enabling execution.</DialogDescription></DialogHeader>{review&&<dl className="text-sm space-y-2"><div>Account: {accountId}</div><div>{review.orderType} · {review.symbol} · {review.volume} lots</div><div>Entry: {review.openPrice||'Market'} · SL: {review.stopLoss||'None'} · TP: {review.takeProfit||'None'}</div></dl>}<Button disabled>Execution locked — sandbox verification required</Button></DialogContent></Dialog></div>;
}
