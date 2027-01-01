import { receiveWebhook } from '../_shared/coinbase-handlers.ts';
Deno.serve(receiveWebhook);
