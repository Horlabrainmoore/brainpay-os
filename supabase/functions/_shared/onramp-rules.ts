export interface DepositInput { walletAddress: string; amount: string }
export function validateDeposit(input: DepositInput): string | null {
  if (!/^0x[0-9a-fA-F]{40}$/.test(input.walletAddress) || /^0x0{40}$/i.test(input.walletAddress)) return 'Enter a non-zero Base wallet address (0x followed by 40 hexadecimal characters).';
  if (!/^\d{1,6}(\.\d{1,2})?$/.test(input.amount) || !Number.isFinite(Number(input.amount)) || Number(input.amount) <= 0 || Number(input.amount) > 100000) return 'Enter a USD amount greater than zero, up to 100,000, with at most two decimal places.';
  return null;
}
export function isCoinbaseCheckout(value: string): boolean {
  try { const u = new URL(value); return u.protocol === 'https:' && u.hostname === 'pay.coinbase.com' && !u.username && !u.password && !u.port && u.pathname === '/buy'; } catch { return false; }
}
export function mapOnrampStatus(status: string): 'pending' | 'completed' | 'failed' | null {
  if (status === 'ONRAMP_TRANSACTION_STATUS_SUCCESS') return 'completed';
  if (status === 'ONRAMP_TRANSACTION_STATUS_FAILED') return 'failed';
  if (status === 'ONRAMP_TRANSACTION_STATUS_IN_PROGRESS') return 'pending';
  return null;
}
export async function verifyCoinbaseSignature(raw: string, header: string | null, secret: string, now = Date.now()): Promise<boolean> {
  if (!header) return false;
  const fields = Object.fromEntries(header.split(',').map(p => { const i=p.indexOf('='); return [p.slice(0,i).trim(),p.slice(i+1).trim()]; }));
  if (!/^\d{10}$/.test(fields.t ?? '') || !/^[0-9a-f]{64}$/i.test(fields.v0 ?? '') || Math.abs(now - Number(fields.t)*1000) > 300000) return false;
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(secret), {name:'HMAC',hash:'SHA-256'}, false, ['verify']);
  const signature = Uint8Array.from(fields.v0.match(/.{2}/g)!, h => parseInt(h,16));
  return crypto.subtle.verify('HMAC',key,signature,new TextEncoder().encode(`${fields.t}.${raw}`));
}
