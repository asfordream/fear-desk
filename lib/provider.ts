import type {Bar} from './engine';
export type Market={symbol:string;name:string;bars:Bar[];fetchedAt:string};
export function ticker(value:unknown){if(typeof value!=='string')throw new Error('请输入股票代码');const symbol=value.trim().toUpperCase().replace('.','-');if(!/^[A-Z][A-Z0-9-]{0,9}$/.test(symbol))throw new Error('股票代码格式无效');return symbol;}
const nyDate=(seconds:number)=>new Intl.DateTimeFormat('en-CA',{timeZone:'America/New_York',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date(seconds*1000));
type YahooChart={chart?:{result?:{meta:{instrumentType?:string;currency?:string;exchangeTimezoneName?:string;longName?:string;shortName?:string;currentTradingPeriod?:{regular?:{end?:number}}};timestamp?:number[];indicators:{quote:{open:number[];high:number[];low:number[];close:number[];volume:number[]}[];adjclose?:{adjclose:number[]}[]}}[]};_fetchedAt?:string};
export function parseMarket(input:unknown,symbol:string):Market{const data=input as YahooChart;const r=data?.chart?.result?.[0];if(!r)throw new Error('未找到标的或行情源暂不可用');const m=r.meta;if(symbol!=='SPY'&&(m.instrumentType!=='EQUITY'||m.currency!=='USD'||m.exchangeTimezoneName!=='America/New_York'))throw new Error('首版仅支持美股普通股，ETF不能加入观察池');const q=r.indicators.quote[0],adj=r.indicators.adjclose?.[0]?.adjclose;const today=nyDate(Date.now()/1000),end=m.currentTradingPeriod?.regular?.end;const bars:Bar[]=[];for(let i=0;i<(r.timestamp?.length??0);i++){const date=nyDate(r.timestamp![i]);if(date===today&&end&&nyDate(end)===today&&Date.now()/1000<end)continue;const c=q.close[i],a=adj?.[i]??c;if(![q.open[i],q.high[i],q.low[i],c,q.volume[i],a].every((v:unknown)=>typeof v==='number'&&Number.isFinite(v))||c<=0||a<=0||q.volume[i]<0)continue;const factor=a/c;bars.push({date,open:q.open[i]*factor,high:q.high[i]*factor,low:q.low[i]*factor,close:a,volume:q.volume[i],rawClose:c,factor});}if(!bars.length)throw new Error('没有有效的已收盘日线');return {symbol,name:m.longName??m.shortName??symbol,bars,fetchedAt:data._fetchedAt??new Date().toISOString()};}
const sleep=(ms:number,signal?:AbortSignal)=>new Promise<void>((resolve,reject)=>{if(signal?.aborted)return reject(signal.reason);const timer=setTimeout(()=>{signal?.removeEventListener('abort',onAbort);resolve();},ms);const onAbort=()=>{clearTimeout(timer);reject(signal?.reason);};signal?.addEventListener('abort',onAbort,{once:true});});

async function fetchStooqMarket(symbol:string,start?:string,signal?:AbortSignal):Promise<Market>{
  const stooqSymbol=`${symbol.toLowerCase().replace('-','.')}.us`;
  const response=await fetch(`https://stooq.com/q/d/l/?s=${encodeURIComponent(stooqSymbol)}&i=d`,{
    headers:{'User-Agent':'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36','Accept':'text/csv,*/*'},
    signal:signal?AbortSignal.any([signal,AbortSignal.timeout(10000)]):AbortSignal.timeout(10000)
  });
  if(!response.ok)throw new Error(`Stooq 返回 ${response.status}`);
  const csv=await response.text();
  const lines=csv.trim().split(/\r?\n/);
  if(lines.length<2||!lines[0].startsWith('Date,'))throw new Error('Stooq 返回格式无效');
  const bars:Bar[]=[];
  for(let i=1;i<lines.length;i++){
    const [date,o,h,l,c,v]=lines[i].split(',');
    if(!date||date==='N/D')continue;
    if(start&&date<start)continue;
    const open=Number(o),high=Number(h),low=Number(l),close=Number(c),volume=Number(v||0);
    if(![open,high,low,close,volume].every(Number.isFinite)||close<=0||volume<0)continue;
    bars.push({date,open,high,low,close,volume,rawClose:close,factor:1});
  }
  if(!bars.length)throw new Error('Stooq 没有有效的已收盘日线');
  return {symbol,name:symbol,bars,fetchedAt:new Date().toISOString()};
}

export async function fetchMarket(symbol:string,start?:string,signal?:AbortSignal):Promise<Market>{
  const query=new URLSearchParams({interval:'1d',events:'div,splits'});
  if(start){query.set('period1',String(Math.floor(Date.parse(start+'T00:00:00Z')/1000)));query.set('period2',String(Math.floor(Date.now()/1000)));}else query.set('range','2y');
  let lastError='行情请求失败';
  const hosts=['query1.finance.yahoo.com','query2.finance.yahoo.com'];
  const headers={'User-Agent':'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36','Accept':'application/json','Accept-Language':'en-US,en;q=0.9','Referer':'https://finance.yahoo.com/'};
  for(let attempt=0;attempt<3;attempt++){
    for(const host of hosts){
      signal?.throwIfAborted();
      try{
        const response=await fetch(`https://${host}/v8/finance/chart/${encodeURIComponent(symbol)}?${query}`,{headers,signal:signal?AbortSignal.any([signal,AbortSignal.timeout(9000)]):AbortSignal.timeout(9000)});
        if(response.status===429||response.status>=500){lastError=`Yahoo 返回 ${response.status}`;continue;}
        if(!response.ok)throw new Error(`Yahoo 返回 ${response.status}`);
        return parseMarket(await response.json(),symbol);
      }catch(e){
        lastError=e instanceof Error?(['TimeoutError','AbortError'].includes(e.name)?'行情请求超时或中断':e.message):'行情请求失败';
      }
    }
    if(attempt<2)await sleep(600*2**attempt+Math.floor(Math.random()*300),signal);
  }
  try{
    return await fetchStooqMarket(symbol,start,signal);
  }catch(fallbackErr){
    const fallbackMsg=fallbackErr instanceof Error?fallbackErr.message:'备用源失败';
    throw new Error(`${lastError}（备用源: ${fallbackMsg}）；已保留数据库中的收盘数据，请稍后重试`);
  }
}
