'use client';
import {useCallback,useEffect,useState,useRef} from 'react';
import {OptionAdvisor,type AdvisorDraftPayload,type WatchRuleItem} from '@/components/option-advisor';
import {FutuSyncPanel} from '@/components/futu-sync-panel';
import {MonthlyDiagnosisPanel} from '@/components/monthly-diagnosis-panel';
import {buildMonthlyDiagnosis} from '@/lib/monthly-review';

function currentShanghaiMonth(){
  return new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Shanghai',year:'numeric',month:'2-digit'}).format(new Date()).slice(0,7);
}

type Identity={provider:string;market:string;asset_type:string;symbol:string};
type Signal={id:string;identity:Identity;source:string;source_ref:string;source_hash:string;generated_at:string;data_at:string;recorded_at:string;rule_version:string;trigger:string;indicators:Record<string,{value:string;unit:string}>};
type Plan={identity:Identity;account:string;strategy:string;direction:string;thesis:string;expectation:string;holding_period:string;quantity:string;quantity_unit:string;price_basis:string;budget_currency:string;max_loss:string;invalidation:string;take_profit:string;stop_loss:string;exit_plan:string;[key:string]:unknown};
type Rule={id:string;version:number;problem:string;action:string;verification:string;enabled:boolean;conditions:Record<string,string>;source_case_ids:string[];match_reason?:Record<string,string>};
type Frozen={number:number;recorded_at:string;effective_at:string;plan:Plan;signal:Signal|null;checks:{rule:Rule;response:{status:string;evidence:string}}[];after_trade:boolean;reason:string};
type Allocation={id:string;fill_id:string;quantity:string;recorded_at:string};
type Case={id:string;version:number;draft:Plan|null;signal:Signal|null;plans:Frozen[];allocations:Allocation[];after_trade?:boolean;review:{recorded_at:string;entries:{text:string;evidence_ids:string[]}[];confirmed:boolean}[];recalls:{text:string;recorded_at:string;kind:string}[]};
type Fill={id:string;fill_id:string;account:string;symbol:string;market:string;provider:string;asset_type:string;currency:string;qty:string;price:string;fee:string|null;trade_date:string;side:string;open_close:string;executed_at:string;issues:string[]};
type Match={id:string;account:string;symbol:string;currency:string;qty:string;gross:string;net:string|null;fee:string|null;open_id:string;close_id:string;opened_at:string;closed_at:string};
type Report={id:string;input_hash:string;recorded_at:string;input:{algorithm:string;code_hash:string};result:{month:string;status:string;summary:{account:string;currency:string;gross:string;net:string|null;fee:string|null;matched_fragments:number}[];source_fees:Record<string,{amount:string;known:number;missing:number}>;accounting:{monthly_matches:Match[];issues:{code:string;detail:string}[];open_lots:Record<string,unknown>[]};attribution:{match_id:string;portions:{case_id:string;currency:string;quantity:string;gross:string;net:string|null;fee:string|null}[];unassigned_quantity:string}[];coverage:{account:string;market:string;status:string}[];quality:Record<string,string>;limitations:string[]}};
type Overview={month:string;report:Report|null;report_versions:{id:string;recorded_at:string;status:string}[];cases:Case[];fills:Fill[];signals:Signal[];rules:Rule[];jobs:{month:string;status:string;attempts:number;error:string|null}[];capabilities:{opend:string;scheduled?:boolean}};
type Evidence={fill:Fill;raw:Record<string,unknown>;raw_hash:string;source_hash:string;source_name:string};
const amount=(v:string|null|undefined,c='USD')=>v==null?'未知':`${v} ${c}`;
const labels:Record<string,string>={COMPUTED:'已核算',PARTIAL:'部分可算',DECLARED:'范围已声明，待核对',UNVERIFIED:'未核对',NOT_REVIEWED:'本人未审阅',UNAVAILABLE:'未取得',pending:'待执行',running:'运行中',completed:'报告已保存',failed:'执行失败'};
const blank=(identity:Identity):Plan=>({identity,account:'',strategy:'long_stock',direction:'LONG',thesis:'',expectation:'',holding_period:'',quantity:'',quantity_unit:'shares',price_basis:'',budget_currency:'USD',max_loss:'',invalidation:'',take_profit:'',stop_loss:'',exit_plan:''});
const fieldLabels:Record<string,string>={account:'账户脱敏键',strategy:'策略',direction:'方向 LONG / SHORT',thesis:'开仓理由',expectation:'交易预期',holding_period:'持有期',quantity:'数量',quantity_unit:'数量单位',price_basis:'计划价格及口径',budget_currency:'预算币种',max_loss:'最大可接受亏损',invalidation:'失效条件',take_profit:'止盈安排',stop_loss:'止损安排',exit_plan:'退出计划'};

export default function ReviewDesk(){
  const loadSerial=useRef(0);
  const [space,setSpace]=useState<'demo'|'live'>('live'),[month,setMonth]=useState(()=>currentShanghaiMonth()),[data,setData]=useState<Overview|null>(null);
  const [csrf,setCsrf]=useState(''),[locked,setLocked]=useState(true),[busy,setBusy]=useState(false),[loading,setLoading]=useState(true),[error,setError]=useState(''),[notice,setNotice]=useState('');
  const [tab,setTab]=useState('advisor'),[selected,setSelected]=useState<string|null>(null),[selectedDate,setSelectedDate]=useState(''),[account,setAccount]=useState(''),[currency,setCurrency]=useState(''),[market,setMarket]=useState('');
  const [initialSymbol,setInitialSymbol]=useState<string>('NVDA');
  const [watchRules,setWatchRules]=useState<WatchRuleItem[]>([]);
  const [evidence,setEvidence]=useState<Evidence|null>(null),[editor,setEditor]=useState<Plan|null>(null),[signalId,setSignalId]=useState<string|null>(null),[recall,setRecall]=useState(''),[review,setReview]=useState('');
  const [allocationFill,setAllocationFill]=useState(''),[allocationQty,setAllocationQty]=useState(''),[revisionReason,setRevisionReason]=useState(''),[checks,setChecks]=useState<Record<string,{status:string;evidence:string}>>({});
  const [importText,setImportText]=useState(''),[documentKind,setDocumentKind]=useState('opening'),[documentVersion,setDocumentVersion]=useState('0');
  const [ruleText,setRuleText]=useState(''),[ruleAction,setRuleAction]=useState(''),[ruleVerify,setRuleVerify]=useState('');
  const api=useCallback(async<T,>(path:string,payload?:unknown):Promise<T>=>{
    const r=await fetch('/api/review/v1/'+path,{method:payload===undefined?'GET':'POST',credentials:'same-origin',headers:payload===undefined?{}:{'content-type':'application/json','x-review-csrf':csrf},body:payload===undefined?undefined:JSON.stringify(payload)});
    const body=await r.json() as {data:T;error?:{message?:string}};if(!r.ok){if(r.status===401)setLocked(true);throw new Error(body.error?.message??'请求失败');}return body.data;
  },[csrf]);
  const load=useCallback(async()=>{const id=++loadSerial.current;setLoading(true);try{const [value,wr]=await Promise.all([api<Overview>(`${space}/overview?month=${month}`),api<{rules:WatchRuleItem[]}>('live/watch-rules').catch(()=>({rules:[]}))]);if(id===loadSerial.current){setData(value);setWatchRules(wr.rules??[]);setError('');}}catch(e){if(id===loadSerial.current)setError(e instanceof Error?e.message:'加载失败');}finally{if(id===loadSerial.current)setLoading(false);}},[api,space,month]);
  useEffect(()=>{let active=true;void (async()=>{
    const key=new URLSearchParams(window.location.hash.slice(1)).get('local');
    const symParam=new URLSearchParams(window.location.search).get('symbol');
    if(symParam){setInitialSymbol(symParam.toUpperCase());setTab('advisor');}
    if(key)window.history.replaceState(null,'',window.location.pathname+window.location.search);
    try{const r=await fetch('/api/review/v1/session',{method:key?'POST':'GET',credentials:'same-origin',headers:key?{'content-type':'application/json'}:{},body:key?JSON.stringify({capability:key}):undefined});const b=await r.json() as {data:{csrf:string};error?:{message?:string}};if(!r.ok)throw new Error(b.error?.message??'请确认本机 5191/18761 服务运行正常');if(active){setCsrf(b.data.csrf);setLocked(false);}}catch(e){if(active){setError(e instanceof Error?e.message:'连接失败');setLoading(false);}}
  })();return ()=>{active=false;};},[]);
  useEffect(()=>{if(locked)return;const t=setTimeout(()=>{void load();},0);return ()=>clearTimeout(t);},[locked,load]);
  const run=async(task:()=>Promise<void>,refresh=true)=>{setBusy(true);setError('');setNotice('');try{await task();if(refresh)await load();}catch(e){setError(e instanceof Error?e.message:'操作失败');}finally{setBusy(false);}};
  const post=<T,>(path:string,payload:Record<string,unknown>)=>api<T>(`${space}/${path}`,{idempotency_key:crypto.randomUUID(),...payload});
  const current=data?.cases.find(c=>c.id===selected);const plan=current?(current.draft??current.plans.at(-1)?.plan):editor;
  const saved=current?.plans.at(-1);const original=current?.plans[0];
  const choose=(c:Case)=>{setSelected(c.id);setEditor(null);setEvidence(null);setChecks({});setTab('cases');};
  const create=()=>run(async()=>{if(!editor)return;const c=await post<Case>('cases',{plan:editor,signal_id:signalId});setSelected(c.id);setEditor(null);});
  const update=()=>run(async()=>{if(!current||!editor)return;await post(`cases/${current.id}/draft`,{expected_version:current.version,plan:editor,reason:revisionReason});setEditor(null);});
  const confirm=()=>run(async()=>{if(!current)return;await post(`cases/${current.id}/confirm`,{expected_version:current.version,checks});});
  const showEvidence=(fid:string)=>run(async()=>{setEvidence(await api<Evidence>(`${space}/evidence/${fid}`));});
  const seed=()=>run(async()=>{const x=await post<{case_id:string;month:string}>('demo',{});setMonth(x.month);setSelected(x.case_id);setNotice('合成闭环已生成；金额来自 Decimal FIFO，真实空间未写入。');});
  const report=data?.report;const result=report?.result;
  const allMatches=result?.accounting.monthly_matches??[];
  const matches=allMatches.filter(m=>(!account||m.account===account)&&(!currency||m.currency===currency)&&(!market||data?.fills.find(f=>f.id===m.close_id)?.market===market)&&(!selectedDate||m.closed_at.slice(0,10)===selectedDate));
  const fills=(data?.fills??[]).filter(f=>(!account||f.account===account)&&(!currency||f.currency===currency)&&(!market||f.market===market)&&(!selectedDate||f.trade_date.slice(0,10)===selectedDate));
  const rules=(data?.rules??[]).filter(r=>r.enabled&&plan&&Object.entries(r.conditions).every(([k,v])=>(plan.identity as Record<string,string>)[k]===v||plan[k]===v));
  const summaries=(result?.summary??[]).filter(s=>(!account||s.account===account)&&(!currency||s.currency===currency));
  const changeSpace=(next:'demo'|'live')=>{loadSerial.current++;setSpace(next);setData(null);setSelected(null);setEditor(null);setEvidence(null);setSignalId(null);setSelectedDate('');setAccount('');setCurrency('');setMarket('');setMonth(next==='demo'?'2026-08':currentShanghaiMonth());};
  const saveAdvisorCase=async(payload:AdvisorDraftPayload)=>{
    await run(async()=>{
      let savedSigId:string|null=null;
      const latest=payload.signalSnapshot?.latest;
      if(latest){
        const sig={identity:{provider:'futu',market:'US',asset_type:payload.assetType,symbol:'US.'+payload.symbol},source:'FearDesk · 期权决策向导快照',source_ref:`/stocks/${payload.symbol}`,generated_at:payload.signalSnapshot?.updated_at??new Date().toISOString(),data_at:latest.date,data_time_precision:'day',market_timezone:'America/New_York',rule_version:String(latest.version),trigger:`${payload.branchLabel} → ${payload.strategyName}`,indicators:{fear:{value:String(latest.score??'未知'),unit:'points'}},content:{latest,earningsInfo:payload.signalSnapshot?.earningsInfo}};
        const s=await post<Signal>('signals',{signal:sig});
        savedSigId=s.id;
      }
      const checkedNames=watchRules.filter(r=>payload.checkedWatchRuleIds.includes(r.id)).map(r=>r.title);
      const newPlan:Plan={
        identity:{provider:'futu',market:'US',asset_type:payload.assetType,symbol:'US.'+payload.symbol},
        account:payload.account,
        strategy:payload.strategyCode,
        direction:payload.direction,
        thesis:payload.thesis+(payload.spreadSummary?`\n【五格算账】${payload.spreadSummary}`:'')+(checkedNames.length?`\n【已核对规则(${checkedNames.length})】${checkedNames.join('；')}`:''),
        expectation:payload.expectation,
        holding_period:payload.holdingPeriod,
        quantity:payload.quantity,
        quantity_unit:payload.assetType==='OPTION'?'contracts':'shares',
        price_basis:latest?`现价 $${latest.price.toFixed(2)}`:'手工记录',
        budget_currency:'USD',
        max_loss:payload.maxLoss,
        invalidation:payload.stopLoss,
        take_profit:payload.takeProfit,
        stop_loss:payload.stopLoss,
        exit_plan:payload.exitPlan,
      };
      const c=await post<Case>('cases',{plan:newPlan,signal_id:savedSigId});
      setSelected(c.id);setEditor(null);setTab('cases');
      setNotice(`已保存「${payload.symbol} · ${payload.strategyName.split('（')[0]}」开仓档案（已定格当时信号与规则核对）。`);
    });
  };
  const promoteToWatchRules=async(title:string,text:string)=>{
    if(!title.trim()||!text.trim())return;
    await run(async()=>{
      await api('live/watch-rules',{action:'save',kind:'manual',title:title.trim().slice(0,80),text:text.trim().slice(0,2000)});
      setRuleText('');setRuleAction('');setRuleVerify('');
      setNotice(`已提炼新规则「${title.trim()}」并直接写入左侧「交易规则与观察（/rules）」！`);
    });
  };
  return <main className="review-page">
    <div className="review-workspace"><div className="review-heading"><div><p className="review-eyebrow">TRADING JOURNAL · EVIDENCE FIRST</p><h1>复盘总览</h1><p>盈亏、当时信号与开仓计划，从同一份证据追溯。</p></div><div className="review-actions"><button className="secondary" disabled={busy||locked} onClick={()=>void run(load)}>刷新</button>{space==='demo'&&<button disabled={busy||locked} onClick={seed}>生成合成闭环</button>}</div></div>
    {error&&<div className="review-error" role="alert">{error}<button className="secondary" disabled={busy||locked} onClick={()=>void run(load)}>重试</button></div>}{notice&&<div className="review-notice" role="status">{notice}</div>}
    {locked?<section className="review-panel"><h2>本机复盘入口尚未解锁</h2><p>使用项目内 <code>npm run review:local</code> 启动两服务，并从启动入口打开网页。会话仅在本机有效。</p><p>原始资料和私人数据库保留在本机。</p></section>:<>
    <section className="review-filters" aria-label="复盘筛选"><label>空间<select disabled={busy} value={space} onChange={e=>changeSpace(e.target.value as 'demo'|'live')}><option value="demo">示例 · 合成数据</option><option value="live">真实 · 本人资料</option></select></label><label>月份<input type="month" min="2026-01" disabled={busy} value={month} onChange={e=>{if(e.target.value){loadSerial.current++;setData(null);setMonth(e.target.value);setSelectedDate('');}}}/></label><label>账户<select value={account} onChange={e=>setAccount(e.target.value)}><option value="">全部</option>{[...new Set(data?.fills.map(f=>f.account))].map(x=><option key={x}>{x}</option>)}</select></label><label>币种<select value={currency} onChange={e=>setCurrency(e.target.value)}><option value="">全部原币</option>{[...new Set(data?.fills.map(f=>f.currency))].map(x=><option key={x}>{x}</option>)}</select></label><label>市场<select value={market} onChange={e=>setMarket(e.target.value)}><option value="">全部</option>{[...new Set(data?.fills.map(f=>f.market))].map(x=><option key={x}>{x}</option>)}</select></label></section>
    <div className="review-quality"><strong>{space==='demo'?'合成演练，不计入真实账本':'真实空间 · 资料不齐时保留缺口'}</strong><span>OpenD：{data?.capabilities.opend==='REACHABLE'?'本机可达':'本机未可达'} · 支持富途只读一键拉取</span><span>{report?`报告 ${result?.status} · 本人尚未审阅`:'尚无本月报告'}</span><span>未实现盈亏：未取得历史估值</span></div>
    <nav className="review-tabs" aria-label="复盘分区">{[['advisor','开仓决策 · 期权向导'],['cases','交易档案与复盘'],['overview','损益与日历'],['monthly','月度整体复盘'],['imports','富途同步与导入']].map(([id,label])=><button className={tab===id?'active':'secondary'} key={id} onClick={()=>setTab(id)}>{label}</button>)}</nav>
    {loading&&<p role="status">正在读取本机资料…</p>}
    {tab==='advisor'&&<OptionAdvisor initialSymbol={initialSymbol} watchRules={watchRules} busy={busy} onSaveCase={saveAdvisorCase}/>}
    {tab==='overview'&&<>
      <section className="review-panel"><div className="review-section-heading"><h2>{month} · 原币损益与费用</h2><button disabled={busy} onClick={()=>void run(async()=>{await post('reports',{month});})}>{report?'保存或复用报告版本':'生成本月草稿'}</button></div><p className="review-muted">金额基于已可核算的范围。费用发生月与平仓分摊月分开；缺费用不能算净盈亏。筛选只作用于下面的明细，顶部汇总按账户/币种的整月口径显示。</p>
      {summaries.length?summaries.map(s=><div className="review-metrics" key={s.account+s.currency}><div><span>已实现毛盈亏 · {s.account}</span><strong>{amount(s.gross,s.currency)}</strong></div><div><span>已实现净盈亏</span><strong>{amount(s.net,s.currency)}</strong></div><div><span>已实现分摊费用</span><strong>{amount(s.fee,s.currency)}</strong></div><div><span>本月发生成交费用 · 全账户</span><strong>{result?.source_fees[s.currency]?.missing?'部分未知':amount(result?.source_fees[s.currency]?.amount,s.currency)}</strong><small>已知部分 {amount(result?.source_fees[s.currency]?.amount,s.currency)}</small></div></div>):<div className="review-empty">没有已可核算的已实现损益。{space==='demo'?'点击“生成合成闭环”体验信号、立案与证据链。':'请导入成交、期初成本与覆盖资料。'}</div>}
      {result&&<div className="review-quality-list">{Object.entries(result.quality).map(([k,v])=><span key={k}>{({accounting:'核算',coverage:'覆盖',statement:'单据',review:'审阅',valuation:'估值'} as Record<string,string>)[k]}：{labels[v]??v}</span>)}</div>}
      {(result?.accounting.issues.length??0)>0&&<ul>{result?.accounting.issues.map((i,n)=><li key={n}>{i.code}：{i.detail}</li>)}</ul>}
      {result?.coverage.map(c=><p key={c.account+c.market} className="review-muted">{c.account} / {c.market}：{labels[c.status]??c.status}</p>)}
      </section>
      <section className="review-panel"><div className="review-section-heading"><h2>交易日历</h2><button className="secondary" onClick={()=>setSelectedDate('')}>显示整月</button></div><p className="review-muted">按成交记录的市场当地日期展示。空白日期表示尚未核实；金额为已实现结果，不是账户净值。</p><div className="review-calendar">{['日','一','二','三','四','五','六'].map(d=><div className="review-weekday" key={d}>{d}</div>)}{Array.from({length:new Date(Number(month.slice(0,4)),Number(month.slice(5,7))-1,1).getDay()},(_,i)=><div aria-hidden="true" key={'blank-'+i}/>)}{Array.from({length:new Date(Number(month.slice(0,4)),Number(month.slice(5,7)),0).getDate()},(_,i)=>{
        const day=month+'-'+String(i+1).padStart(2,'0');const ms=allMatches.filter(m=>m.closed_at.slice(0,10)===day&&(!account||m.account===account)&&(!currency||m.currency===currency)&&(!market||data?.fills.find(f=>f.id===m.close_id)?.market===market));const fs=data?.fills.filter(f=>f.trade_date.slice(0,10)===day&&(!account||f.account===account)&&(!currency||f.currency===currency)&&(!market||f.market===market))??[];
        return <button className={'review-day '+(selectedDate===day?'chosen':'')} key={day} onClick={()=>setSelectedDate(day)}><span>{i+1}</span>{ms.length?ms.map(m=><small key={m.id} className={m.net?.startsWith('-')?'loss':'gain'}>{amount(m.net,m.currency)}</small>):<small>{fs.length?'有成交，未实现或待核算':'未核实'}</small>}</button>;
      })}</div></section>
      <section className="review-panel"><h2>已实现账务片段 {selectedDate&&`· ${selectedDate}`}</h2><p className="review-muted">FIFO 匹配片段不是策略交易笔数。点击金额查看对应开平与原始行。</p><div className="review-table-wrap"><table><thead><tr><th>证券 / 账户</th><th>开仓 → 平仓</th><th>匹配数量</th><th>毛盈亏</th><th>净盈亏 / 费用</th><th>信号与计划</th></tr></thead><tbody>{matches.map(m=>{const attr=result?.attribution.find(a=>a.match_id===m.id);return <tr key={m.id}><td>{m.symbol}<small>{m.account} · {m.currency}</small></td><td>{m.opened_at.slice(0,10)}<small>→ {m.closed_at.slice(0,10)}</small></td><td>{m.qty}</td><td><button className="review-link" onClick={()=>void showEvidence(m.close_id)}>{amount(m.gross,m.currency)}</button></td><td>{amount(m.net,m.currency)}<small>费用 {amount(m.fee,m.currency)}</small></td><td>{attr?.portions.length?attr.portions.map(p=><button className="review-link" key={p.case_id} onClick={()=>{const c=data?.cases.find(c=>c.id===p.case_id);if(c)choose(c);}}>档案 · 已分配 {p.quantity}</button>):'未关联'}{attr?.unassigned_quantity!=='0'&&<small>有未归属数量</small>}</td></tr>;})}</tbody></table>{!matches.length&&<p className="review-empty">本筛选下没有可核算的平仓片段。</p>}</div>
      <h3>月内成交明细</h3><div className="review-table-wrap"><table><thead><tr><th>标的</th><th>市场当地时间</th><th>开平 / 买卖</th><th>数量 × 价格</th><th>发生费用</th><th>证据</th></tr></thead><tbody>{fills.map(f=><tr key={f.id}><td>{f.symbol}</td><td>{f.trade_date}</td><td>{f.open_close} / {f.side}</td><td>{f.qty} × {f.price}</td><td>{amount(f.fee,f.currency)}</td><td><button className="review-link" onClick={()=>void showEvidence(f.id)}>原始行与哈希</button></td></tr>)}</tbody></table></div></section>
    </>}
    {tab==='cases'&&<>
      <section className="review-panel"><div className="review-section-heading"><h2>交易档案</h2><button className="secondary" onClick={()=>{setSelected(null);setSignalId(null);setEditor(blank({provider:'futu',market:'US',asset_type:'STOCK',symbol:''}));}}>新建手工立案</button></div><div className="review-case-list">{data?.cases.map(c=>{const p=c.draft??c.plans.at(-1)?.plan;return <button className={selected===c.id?'active':'secondary'} key={c.id} onClick={()=>choose(c)}>{p?.identity.symbol} · {p?.strategy}<small>v{c.version} · {c.plans.length?'计划已冻结':'草稿'} · {c.allocations.length}份关联 · {c.review.length?'有复盘记录':'待复盘'}</small></button>;})}</div></section>
      {(current||editor)&&<section className="review-panel"><div className="review-section-heading"><h2>{plan?.identity.symbol||'新建立案'} · {current?`档案 v${current.version}`:'草稿'}</h2>{current&&!editor&&<button className="secondary" onClick={()=>{setEditor(structuredClone(plan!));setRevisionReason('');}}>修订计划</button>}</div>
        {current&&!editor&&<>
          <div className="review-comparison"><article><h3>当时信号与冻结计划</h3>{original?.signal?<><p>{original.signal.source} · {original.signal.trigger}</p><p>{Object.entries(original.signal.indicators).map(([k,v])=>`${k} ${v.value} ${v.unit}`).join(' · ')}</p><small>数据 {original.signal.data_at} / 规则 {original.signal.rule_version}</small><p className="review-hash">原始内容哈希 {original.signal.source_hash}</p></>:<p>来源未记录</p>}
          {original?<><p>首次理由：{original.plan.thesis}</p><p>预期：{original.plan.expectation}</p><p>风险：{amount(original.plan.max_loss,original.plan.budget_currency)}</p><p>退出：{original.plan.exit_plan} · 止盈 {original.plan.take_profit} · 止损 {original.plan.stop_loss}</p><small>冻结 v{original.number} · {original.recorded_at}</small><p>{current.after_trade||original.after_trade?'事后立案，不能据此证明事前遵守':'事前/事后依据实际已关联成交判定'}</p></>:<p>当前为未确认草稿，尚无冻结计划</p>}</article>
          <article><h3>实际成交及结果</h3>{current.allocations.map(a=>{const f=data?.fills.find(f=>f.id===a.fill_id);return <p key={a.id}><button className="review-link" onClick={()=>void showEvidence(a.fill_id)}>{f?.symbol??'跨月成交'} · {f?.open_close??'查看证据'} · 分配 {a.quantity}</button><button className="review-link" disabled={busy} onClick={()=>void run(async()=>{await post(`cases/${current.id}/unallocate`,{expected_version:current.version,allocation_id:a.id,reason:'本人更正关联'});})}>更正：解除关联</button></p>;})}
            {!current.allocations.length&&<p>实际成交未关联，不推断已开仓或平仓。</p>}
            {result?.attribution.flatMap(a=>a.portions.filter(p=>p.case_id===current.id).map(p=><p key={a.match_id}>已归属数量 {p.quantity} · 毛 {amount(p.gross,p.currency)} / 净 {amount(p.net,p.currency)} / 费用 {amount(p.fee,p.currency)}</p>))}<p className="review-muted">结果仅为本报告月份已归属片段；未归属量与未知费用不补零。历史想法：{current.recalls.length?'见下方事后回忆':'未记录'}</p>
          </article></div>
          {current.draft&&<><h3>待确认草稿</h3><p>{current.draft.thesis||'理由未填写'} · {amount(current.draft.max_loss,current.draft.budget_currency)}</p>{rules.map(r=><div key={r.id} className="review-rule-check"><strong>{r.action}</strong><p>匹配：{JSON.stringify(r.conditions)} · 验证：{r.verification}</p><select aria-label={r.action+'状态'} value={checks[r.id]?.status??''} onChange={e=>setChecks({...checks,[r.id]:{status:e.target.value,evidence:checks[r.id]?.evidence??''}})}><option value="">待检查</option><option value="done">已完成</option><option value="skipped">跳过，需说明</option></select><input aria-label={r.action+'证据'} value={checks[r.id]?.evidence??''} onChange={e=>setChecks({...checks,[r.id]:{status:checks[r.id]?.status??'',evidence:e.target.value}})} placeholder="完成证据或跳过原因"/></div>)}<button disabled={busy} onClick={confirm}>确认并冻结版本</button></>}
          <details><summary>按成交数量关联</summary><p>核对账户、证券身份与方向，累计分配不能超过实际数量。</p><select aria-label="选择成交" value={allocationFill} onChange={e=>setAllocationFill(e.target.value)}><option value="">请选择本月成交</option>{data?.fills.map(f=><option key={f.id} value={f.id}>{f.symbol} · {f.open_close} · {f.qty} · {f.trade_date.slice(0,10)}</option>)}</select><input aria-label="分配数量" value={allocationQty} onChange={e=>setAllocationQty(e.target.value)} placeholder="十进制数量"/><button disabled={busy||!allocationFill} onClick={()=>void run(async()=>{await post(`cases/${current.id}/allocate`,{expected_version:current.version,fill_id:allocationFill,quantity:allocationQty});setAllocationQty('');})}>确认数量关联</button></details>
          <details><summary>版本与经验检查时间线</summary>{current.plans.map(p=><article key={p.number}><h4>计划 v{p.number} · {p.recorded_at}</h4><p>{p.reason} · {p.plan.thesis} · 风险 {amount(p.plan.max_loss,p.plan.budget_currency)}</p><p>有效时间 {p.effective_at}</p>{p.checks.map(c=><p key={c.rule.id}>经验 v{c.rule.version}：{c.rule.action} / {c.response.status} / {c.response.evidence}</p>)}</article>)}</details>
          <details><summary>补充复盘与事后回忆</summary><p>问题参考：判断、策略、执行、风控、改进。无需先回答才能查看账务。</p>{current.review.map((r,i)=><article key={i}><small>{r.recorded_at} · {r.confirmed?'本人已确认':'未确认'}</small>{r.entries.map((e,n)=><p key={n}>{e.text} / 证据 {e.evidence_ids.join(', ')}</p>)}</article>)}<textarea aria-label="补充复盘" rows={3} value={review} onChange={e=>setReview(e.target.value)} placeholder="记录执行差异及下一次具体动作"/><button disabled={busy||!review.trim()||!current.plans.length} onClick={()=>void run(async()=>{await post(`cases/${current.id}/review`,{expected_version:current.version,entries:[{text:review,evidence_ids:[`plan:${saved?.number}`,...current.allocations.map(a=>a.fill_id)]}],confirmed:true});setReview('');})}>本人确认并保存复盘</button>
          {current.recalls.map((r,i)=><p key={i}>事后回忆 · {r.recorded_at}：{r.text}</p>)}<textarea aria-label="事后回忆" rows={2} value={recall} onChange={e=>setRecall(e.target.value)} placeholder="无原始记录时，回忆单独保存"/><button className="secondary" disabled={busy||!recall.trim()} onClick={()=>void run(async()=>{await post(`cases/${current.id}/recall`,{expected_version:current.version,text:recall});setRecall('');})}>保存为事后回忆</button></details>
          <details><summary>从此案例提炼新规则（支持直接回写左侧 /rules）</summary><label>发现的问题<input value={ruleText} onChange={e=>setRuleText(e.target.value)} placeholder="例如：财报前 5 天卖 Put 被跳空击穿"/></label><label>下一次具体动作（规则标题）<input value={ruleAction} onChange={e=>setRuleAction(e.target.value)} placeholder="例如：到期日前有财报严禁开 BPS/CSP"/></label><label>验证方式<input value={ruleVerify} onChange={e=>setRuleVerify(e.target.value)} placeholder="例如：开仓前核对 FearDesk 财报日历"/></label><div className="review-actions"><button disabled={busy||!ruleAction.trim()} onClick={()=>void promoteToWatchRules(ruleAction,`${ruleText?`问题：${ruleText}；`:''}动作：${ruleAction}${ruleVerify?`；验证：${ruleVerify}`:''}`)}>一键写入左侧「交易规则（/rules）」</button><button className="secondary" disabled={busy||!ruleAction.trim()} onClick={()=>void run(async()=>{await post('rules',{rule:{problem:ruleText,action:ruleAction,verification:ruleVerify,enabled:false,conditions:{strategy:plan?.strategy},source_case_ids:[current.id]}});setRuleText('');setRuleAction('');setRuleVerify('');setNotice('已保存为档案专属经验。');})}>仅存为档案经验</button></div></details>
        </>}
        {editor&&<><p>{signalId?'来自已保存信号快照':'手工标的 · 来源未记录'}。草稿可不填完；确认前必须核对。当前表单用于普通股；期权多腿立案界面尚未实现。</p><div className="review-form">{Object.keys(editor.identity).map(k=><label key={k}>{({provider:'提供方',market:'市场',asset_type:'资产类型',symbol:'证券代码'} as Record<string,string>)[k]}<input value={(editor.identity as Record<string,string>)[k]} readOnly={!!signalId} onChange={e=>setEditor({...editor,identity:{...editor.identity,[k]:e.target.value}})}/></label>)}{Object.entries(fieldLabels).map(([k,label])=><label key={k}>{label}<input value={String(editor[k]??'')} onChange={e=>setEditor({...editor,[k]:e.target.value})}/></label>)}</div>{current&&<label>修订原因<input value={revisionReason} onChange={e=>setRevisionReason(e.target.value)}/></label>}<div className="review-actions"><button disabled={busy} onClick={current?update:create}>{current?'保存修订草稿':'保存草稿'}</button><button className="secondary" onClick={()=>setEditor(null)}>关闭编辑</button></div></>}
      </section>}
    </>}
    {tab==='monthly'&&<>
      <MonthlyDiagnosisPanel month={month} diagnosis={buildMonthlyDiagnosis(data?.cases??[],data?.fills??[],result?.attribution??[])}/>
      <section className="review-panel"><div className="review-section-heading"><h2>定时月度报告与历史版本</h2><button disabled={busy} onClick={()=>void run(async()=>{await post('tasks',{});setNotice('已排队，后台下一轮按月检查；内容未变化时复用旧报告。');})}>重新检查输入与漏跑</button></div><p>每月 3 日 09:00 北京时间自动生成上月报告。本机服务保持运行时关浏览器不影响任务；关机后在下次启动按月补跑。没有资料时生成草稿，不能视为核对完成。</p><table><thead><tr><th>月份</th><th>后台状态</th><th>尝试次数</th><th>错误</th></tr></thead><tbody>{data?.jobs.map(j=><tr key={j.month}><td><button className="review-link" onClick={()=>{setMonth(j.month);setTab('overview');}}>{j.month}</button></td><td>{labels[j.status]??j.status}</td><td>{j.attempts}</td><td>{j.error??'—'}</td></tr>)}</tbody></table><h3>{month} 报告版本</h3>{data?.report_versions.length?data.report_versions.map(r=><article key={r.id}><small>{r.recorded_at} · {r.status}</small><p className="review-hash">{r.id}</p><button className="secondary" onClick={()=>void run(async()=>{const saved=await api<Report>(`${space}/reports/${r.id}`);setData(x=>x?{...x,report:saved}:x);setTab('overview');setNotice('已读取保存版本。');},false)}>查看版本</button><button className="secondary" onClick={()=>void run(async()=>{await api(`${space}/reports/${r.id}/reproduce`);setNotice('保存输入与核算结果复算一致。');})}>验证复算</button><button className="secondary" onClick={()=>void run(async()=>{const saved=await api<Report>(`${space}/reports/${r.id}`);const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([JSON.stringify(saved,null,2)],{type:'application/json'}));a.download=`review-${month}-${r.id.slice(0,8)}.json`;a.click();URL.revokeObjectURL(a.href);})}>导出同口径 JSON</button></article>):<p className="review-empty">本月尚未生成冻结报告版本。可前往「损益与日历」点击「生成本月草稿」。</p>}</section>
    </>}
    {tab==='imports'&&<>
      <FutuSyncPanel space={space} month={month} csrf={csrf} onSynced={load}/>
      <details className="review-panel"><summary className="cursor-pointer font-semibold">高级手工 JSON 导入与资料版本追加（离线兜底）</summary><div className="mt-3"><p>按原币保存十进制字符串，不补零。原始行归档且稳定去重；同一成交键冲突会保留缺口。账户只填脱敏键。</p><label>账户脱敏键<input value={account} onChange={e=>setAccount(e.target.value)} placeholder="local-account-1"/></label><label>资料 JSON<textarea rows={10} value={importText} onChange={e=>setImportText(e.target.value)} placeholder="成交为对象数组；期初/覆盖等为对象"/></label><button disabled={busy} onClick={()=>void run(async()=>{const rows=JSON.parse(importText);const x=await post<{inserted:number;conflicts:number}>('imports',{account,provider:space==='live'?'futu':'synthetic',rows,source_name:'本人JSON导入'});setNotice(`导入 ${x.inserted} 条；冲突 ${x.conflicts} 条。请重新生成报告检查缺口。`);})}>导入成交数组</button><h3>追加期初 / 覆盖 / 事件 / 单据版本</h3><p>资料须包含 confirmed: true 与 evidence 来源说明；资料键按账户、标的及期间自动生成。汇率使用 currency/date/source/rate。单据尚须正式来源核对，导入不会自动晋升 FINAL。</p><div className="review-form"><label>类型<select value={documentKind} onChange={e=>setDocumentKind(e.target.value)}>{['opening','coverage','event','statement','fx'].map(x=><option key={x}>{x}</option>)}</select></label><label>预期已有版本<input value={documentVersion} onChange={e=>setDocumentVersion(e.target.value)}/></label></div><button disabled={busy} onClick={()=>void run(async()=>{await post('documents',{kind:documentKind,expected_version:Number(documentVersion),document:JSON.parse(importText)});setNotice('资料新版本已保存；原版保留，请重新生成月报。');})}>追加资料版本</button></div></details>
    </>}
    </>}
    {evidence&&<section className="review-panel review-evidence" aria-label="原始成交证据"><div className="review-section-heading"><h2>原始证据 · {evidence.fill.symbol}</h2><button className="secondary" onClick={()=>setEvidence(null)}>关闭</button></div><p>{evidence.source_name} · 成交 {evidence.fill.fill_id}</p><p className="review-hash">原始行 SHA256 {evidence.raw_hash}<br/>导入内容 SHA256 {evidence.source_hash}</p><pre>{JSON.stringify(evidence.raw,null,2)}</pre><p>标准化结果：{evidence.fill.qty} × {evidence.fill.price} · 发生费用 {amount(evidence.fill.fee,evidence.fill.currency)}</p>{evidence.fill.issues.length>0&&<p>缺口：{evidence.fill.issues.join(', ')}</p>}</section>}
    <footer className="review-footer">本机只读采集与确定性核算 · 示例和真实分库存储 · 未连接 OpenD 时不宣称“零成交” · 原收盘日报继续保留</footer></div></main>;
}
