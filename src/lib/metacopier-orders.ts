export const orderTypes=['Buy','Sell','BuyLimit','SellLimit','BuyStop','SellStop'] as const;
export interface MetaCopierOrder {orderType:typeof orderTypes[number];symbol:string;volume:number;openPrice:number;stopLoss:number;takeProfit:number;comment?:string;requestId:number}
export interface MetaCopierSymbol {name:string;minimalVolume:number;maximalVolume:number;stepVolume:number;disabled?:boolean}
export const isPendingOrder=(type:string)=>!['Buy','Sell'].includes(type);
export function validateMetaCopierOrder(order:MetaCopierOrder,symbol:MetaCopierSymbol|undefined):string|null {
 if(!symbol||symbol.disabled||symbol.name!==order.symbol) return 'Select an available symbol.';
 if(!orderTypes.includes(order.orderType))return 'Select an order type.';
 if(!Number.isFinite(symbol.minimalVolume)||!Number.isFinite(symbol.maximalVolume)||!Number.isFinite(symbol.stepVolume)||symbol.stepVolume<=0)return 'Symbol volume limits are unavailable.';
 if(!Number.isFinite(order.volume)||order.volume<symbol.minimalVolume||order.volume>symbol.maximalVolume)return 'Volume is outside symbol limits.';
 const steps=(order.volume-symbol.minimalVolume)/symbol.stepVolume;if(Math.abs(steps-Math.round(steps))>1e-7)return 'Volume must follow the symbol step size.';
 if([order.openPrice,order.stopLoss,order.takeProfit].some(v=>!Number.isFinite(v)||v<0))return 'Prices must be finite and non-negative.';
 if(isPendingOrder(order.orderType)&&order.openPrice<=0)return 'Pending orders require an entry price.';
 if(!isPendingOrder(order.orderType)&&order.openPrice!==0)return 'Market orders use an entry price of zero.';
 if(isPendingOrder(order.orderType)) {const buy=order.orderType.startsWith('Buy');if(order.stopLoss>0&&(buy?order.stopLoss>=order.openPrice:order.stopLoss<=order.openPrice))return 'Stop loss is on the wrong side of entry.';if(order.takeProfit>0&&(buy?order.takeProfit<=order.openPrice:order.takeProfit>=order.openPrice))return 'Take profit is on the wrong side of entry.';}
 if((order.comment||'').length>23)return 'Order comments support up to 23 characters.';
 if(!Number.isInteger(order.requestId)||order.requestId<0||order.requestId>999)return 'Invalid request ID.';
 return null;
}
