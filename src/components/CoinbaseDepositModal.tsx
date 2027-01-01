import { useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogTrigger } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { ArrowUpRight, ShieldCheck } from 'lucide-react';
import { createCoinbaseDeposit, validateDeposit, isCoinbaseCheckout } from '@/lib/coinbase';
export function CoinbaseDepositModal() {
  const [open,setOpen]=useState(false); const [walletAddress,setWallet]=useState(''); const [amount,setAmount]=useState(''); const [validation,setValidation]=useState<string|null>(null);
  const mutation=useMutation({mutationFn:async()=>{
    const invalid=validateDeposit({walletAddress,amount}); if(invalid) throw new Error(invalid);
    const result=await createCoinbaseDeposit(walletAddress,amount);
    if(!isCoinbaseCheckout(result.checkoutUrl)) throw new Error('Coinbase returned an unsafe checkout link.');
    window.location.assign(result.checkoutUrl);
  }});
  return <Dialog open={open} onOpenChange={value=>{if(!mutation.isPending){setOpen(value);setValidation(null);mutation.reset();}}}>
    <DialogTrigger asChild><Button><ArrowUpRight className="h-4 w-4"/>Deposit with Coinbase</Button></DialogTrigger>
    <DialogContent className="sm:max-w-md"><DialogHeader><DialogTitle>Deposit with Coinbase</DialogTitle><DialogDescription>Buy USDC and send it to your Base wallet. Coinbase handles payment and verification on its hosted checkout.</DialogDescription></DialogHeader>
      <form className="space-y-5" onSubmit={e=>{e.preventDefault();const invalid=validateDeposit({walletAddress,amount});setValidation(invalid);if(!invalid)mutation.mutate();}}>
        <div className="rounded-lg border border-border bg-secondary/40 p-3 text-sm"><strong>USDC · Base network</strong><p className="text-xs text-muted-foreground mt-1">Sandbox until verified by the owner. Never enter a private key or recovery phrase.</p></div>
        <div className="space-y-2"><Label htmlFor="deposit-wallet">Destination Base wallet address</Label><Input id="deposit-wallet" value={walletAddress} onChange={e=>setWallet(e.target.value.trim())} placeholder="0x…" autoComplete="off" disabled={mutation.isPending}/></div>
        <div className="space-y-2"><Label htmlFor="deposit-amount">Deposit amount (USD)</Label><Input id="deposit-amount" inputMode="decimal" value={amount} onChange={e=>setAmount(e.target.value)} placeholder="100.00" disabled={mutation.isPending}/></div>
        <p className="text-xs text-muted-foreground flex gap-2"><ShieldCheck className="h-4 w-4 shrink-0"/>Check the wallet and network carefully. Final fees and availability are shown by Coinbase.</p>
        {(validation||mutation.error)&&<p role="alert" className="text-sm text-destructive">{validation||mutation.error?.message}</p>}
        <Button type="submit" className="w-full" disabled={mutation.isPending}>{mutation.isPending?'Creating secure checkout…':'Continue to Coinbase'}</Button>
      </form>
    </DialogContent>
  </Dialog>;
}
