import { supabase } from '@/integrations/supabase/client';
import { FunctionsHttpError } from '@supabase/supabase-js';
export { validateDeposit, isCoinbaseCheckout } from '../../supabase/functions/_shared/onramp-rules';
export async function createCoinbaseDeposit(walletAddress: string, amount: string) {
  const {data,error}=await supabase.functions.invoke<{checkoutUrl:string;sessionId:string;environment:string}>('coinbase-create-session',{body:{walletAddress,amount}});
  if(error) {
    let message='Could not create Coinbase checkout. Please try again.';
    if(error instanceof FunctionsHttpError) { const detail=await error.context.json().catch(()=>null); if(typeof detail?.error==='string') message=detail.error; }
    throw new Error(message);
  }
  if(!data) throw new Error('Coinbase returned an empty response.');
  return data;
}
