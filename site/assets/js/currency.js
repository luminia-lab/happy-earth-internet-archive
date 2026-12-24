/* Happy Earth: fetch public reference rates only; all amounts stay on the device. */
(function(root){
'use strict';
const DEFAULT=['TWD','USD','NZD','AUD','EUR','JPY'];
const NAMES={TWD:'新臺幣',USD:'美元',NZD:'紐西蘭幣',AUD:'澳幣',EUR:'歐元',JPY:'日圓',GBP:'英鎊',CAD:'加幣',CHF:'瑞士法郎',HKD:'港幣',MOP:'澳門幣',SGD:'新加坡幣',CNY:'人民幣',KRW:'韓元',THB:'泰銖',MYR:'馬來西亞令吉',VND:'越南盾',IDR:'印尼盾',PHP:'菲律賓披索',INR:'印度盧比',DKK:'丹麥克朗',NOK:'挪威克朗',SEK:'瑞典克朗',ISK:'冰島克朗',PLN:'波蘭茲羅提',CZK:'捷克克朗',HUF:'匈牙利福林',RON:'羅馬尼亞列伊',TRY:'土耳其里拉',AED:'阿聯迪拉姆',SAR:'沙烏地里亞爾',QAR:'卡達里亞爾',ILS:'以色列新謝克爾',ZAR:'南非蘭特',MXN:'墨西哥披索',BRL:'巴西里亞爾',CLP:'智利披索',ARS:'阿根廷披索',PEN:'秘魯索爾',COP:'哥倫比亞披索',FJD:'斐濟幣',XPF:'太平洋法郎',BND:'汶萊幣',LAK:'寮國基普',KHR:'柬埔寨瑞爾',NPR:'尼泊爾盧比',LKR:'斯里蘭卡盧比',EGP:'埃及鎊',MAD:'摩洛哥迪拉姆'};
const COMMON=Object.keys(NAMES);
const EXCLUDED=new Set(['XAU','XAG','XPT','XPD','XDR','XTS','XXX','BTC','ETH','XBT']);
const FRANK='https://api.frankfurter.dev/v2/rates?base=USD';
const BACKUP='https://open.er-api.com/v6/latest/USD';
const MAX=1e12;
const goodRate=v=>typeof v==='number'&&Number.isFinite(v)&&v>0;
const goodCode=c=>typeof c==='string'&&/^[A-Z]{3}$/.test(c)&&!EXCLUDED.has(c);
let dn;try{dn=new Intl.DisplayNames(['zh-TW'],{type:'currency',fallback:'code'});}catch(_){}
function name(code){return NAMES[code]||dn?.of(code)||code;}
function parseAmount(raw){const original=String(raw).trim();if(!original)return null;if(original.includes(',')&&!/^\d{1,3}(?:,\d{3})+(?:\.\d*)?$/.test(original))return NaN;const s=original.replace(/,/g,'');if(!/^(?:\d+(?:\.\d*)?|\.\d+)$/.test(s))return NaN;const n=Number(s);return Number.isFinite(n)&&n<=MAX?n:NaN;}
function convert(amount,from,to,rates){if(!Number.isFinite(amount)||!goodRate(rates[from])||!goodRate(rates[to]))return null;const result=amount/rates[from]*rates[to];return Number.isFinite(result)?result:null;}
function format(value){if(value===null||!Number.isFinite(value))return '—';if(value===0)return '0.00';const abs=Math.abs(value);let max=abs<.01?5:2;if(abs<.00001)return value.toExponential(3);return new Intl.NumberFormat('en-US',{minimumFractionDigits:2,maximumFractionDigits:max}).format(value);}
function editableFormat(value){return value===null||!Number.isFinite(value)?'':format(value).includes('e')?value.toFixed(10):format(value);}
function validDates(s){return /^\d{4}-\d{2}-\d{2}$/.test(s)&&!Number.isNaN(Date.parse(s));}
function validateRequired(data){if(!DEFAULT.every(c=>goodRate(data.rates[c])))throw Error('基本幣別資料不完整');return data;}
function fromFrank(rows){
 if(!Array.isArray(rows))throw Error('匯率資料格式錯誤');
 const rates={USD:1},dates={};
 for(const row of rows){if(row.base!=='USD'||!goodCode(row.quote)||row.quote==='USD'||!goodRate(row.rate)||!validDates(row.date))continue;
 if(!dates[row.quote]||row.date>=dates[row.quote]){rates[row.quote]=row.rate;dates[row.quote]=row.date;}}
 const unique=Object.values(dates).sort();if(!unique.length)throw Error('沒有可用匯率');dates.USD=unique.at(-1);
 return validateRequired({rates,dates,provider:'Frankfurter',time:null});
}
function fromBackup(json){
 if(json?.result!=='success'||json.base_code!=='USD'||!json.rates||!Number.isFinite(json.time_last_update_unix)||json.time_last_update_unix<=0)throw Error('備援匯率資料格式錯誤');
 const time=new Date(json.time_last_update_unix*1000);if(!Number.isFinite(time.getTime()))throw Error('更新時間無效');
 const rates={USD:1},dates={USD:time.toISOString().slice(0,10)};
 for(const [k,v] of Object.entries(json.rates))if(goodCode(k)&&goodRate(v)&&k!=='USD'){rates[k]=v;dates[k]=dates.USD;}
 return validateRequired({rates,dates,provider:'ExchangeRate-API',time:time.toISOString()});
}
function received(payments,base,rates){
 let sum=0;for(const item of payments){const amt=parseAmount(item.text);
 if(amt===null)continue;if(!Number.isFinite(amt))return null;
 const converted=convert(amt,item.code,base,rates);if(converted===null)return null;sum+=converted;}
 return sum;
}
async function fetchJson(url,fetcher){
 const ctl=new AbortController();const timer=setTimeout(()=>ctl.abort(),8000);
 try{const res=await fetcher(url,{signal:ctl.signal,cache:'no-store',credentials:'omit',referrerPolicy:'no-referrer'});if(!res.ok)throw Error('HTTP '+res.status);return await res.json();}finally{clearTimeout(timer);}
}
async function fetchRates(fetcher){
 try{return fromFrank(await fetchJson(FRANK,fetcher));}catch(_){return fromBackup(await fetchJson(BACKUP,fetcher));}
}
function init(doc,fetcher){
 const $=id=>doc.getElementById(id);
 const rows=$('fx-rows'),paymentsBox=$('fx-payments'),status=$('fx-status'),refresh=$('fx-refresh');
 let data=null,loading=false,selected=[...DEFAULT],base='NZD',raw='100',payments=[{code:'NZD',text:''},{code:'TWD',text:''},{code:'USD',text:''}];
 const rowInputs=new Map(),paymentInputs=[];
 const make=(tag,klass,text)=>{const el=doc.createElement(tag);if(klass)el.className=klass;if(text!==undefined)el.textContent=text;return el;};
 function setStatus(text,error=false){status.textContent=text;status.dataset.error=String(error);}
 function options(){
   const available=data?Object.keys(data.rates).filter(goodCode):COMMON;
   const priority=COMMON.filter(c=>available.includes(c));
   return [...priority,...available.filter(c=>!priority.includes(c)).sort()];
 }
 function selectCurrency(code,exclude,label){
  const select=make('select','fx-select');select.setAttribute('aria-label',label);
  const opts=options();if(!opts.includes(code))opts.push(code);
  for(const c of opts){if(exclude.includes(c)&&c!==code)continue;const o=make('option',null,c+' · '+name(c));o.value=c;select.append(o);}
  select.value=code;return select;
 }
 function validAmountInput(input,text){const val=parseAmount(text);input.setAttribute('aria-invalid',String(Number.isNaN(val)));return val;}
 function renderRows(){
  rows.replaceChildren();rowInputs.clear();
  for(const code of selected){
    const index=selected.indexOf(code),row=make('div','fx-row'),currency=make('div','fx-currency');
    if(index<2){currency.append(make('span','fx-code',code),make('span','fx-name',name(code)));}
    else{const select=selectCurrency(code,selected.filter(c=>c!==code),'第 '+(index+1)+' 列貨幣');select.addEventListener('change',()=>{
      const next=select.value;if(selected.includes(next))return;
      if(base===code){const old=parseAmount(raw);const v=data&&old!==null&&Number.isFinite(old)?convert(old,base,next,data.rates):null;if(v!==null)raw=editableFormat(v);base=next;}
      selected[index]=next;renderRows();updateValues();});currency.append(select,make('span','fx-name',name(code)));}
    const input=make('input','fx-value');input.type='text';input.inputMode='decimal';input.autocomplete='off';input.setAttribute('aria-label',code+' '+name(code)+'金額');input.placeholder='—';
    input.addEventListener('input',()=>{base=code;raw=input.value;updateValues(input);});
    input.addEventListener('focus',()=>{input.select();});
    const remove=make('button','fx-remove','×');remove.type='button';remove.setAttribute('aria-label','移除 '+code);
    if(index<2)remove.style.visibility='hidden';else remove.addEventListener('click',()=>{if(code===base){const old=parseAmount(raw);const v=data&&old!==null&&Number.isFinite(old)?convert(old,base,'TWD',data.rates):null;if(v!==null)raw=editableFormat(v);base='TWD';}selected=selected.filter(c=>c!==code);renderRows();updateValues();});
    row.append(currency,input,remove);rows.append(row);rowInputs.set(code,{row,input});
  }
  $('fx-add').disabled=selected.length>=12||!options().some(c=>!selected.includes(c));
 }
 function renderPayments(){
  paymentsBox.replaceChildren();paymentInputs.length=0;
  for(const [i,item] of payments.entries()){
    const row=make('div','fx-payment'),sel=selectCurrency(item.code,[],'第 '+(i+1)+' 筆付款貨幣');
    const input=make('input');input.type='text';input.inputMode='decimal';input.autocomplete='off';input.placeholder='已付金額';input.value=item.text;input.setAttribute('aria-label','第 '+(i+1)+' 筆已付金額');
    sel.addEventListener('change',()=>{item.code=sel.value;dateStatus();updateMixed();});
    input.addEventListener('input',()=>{item.text=input.value;dateStatus();updateMixed();});input.addEventListener('focus',()=>input.select());
    const remove=make('button','fx-remove','×');remove.type='button';remove.setAttribute('aria-label','移除第 '+(i+1)+' 筆付款');remove.addEventListener('click',()=>{payments.splice(i,1);renderPayments();updateMixed();});
    row.append(sel,input,remove);paymentsBox.append(row);paymentInputs.push(input);
  }
  $('fx-add-payment').disabled=payments.length>=12;
 }
 function dateStatus(){
  if(!data){$('fx-source-date').textContent='';return;}
  const relevant=[...new Set([...selected,...payments.filter(p=>p.text.trim()).map(p=>p.code)])];const days=relevant.map(c=>data.dates[c]).filter(Boolean).sort();
  const dayText=days.length?(days[0]===days.at(-1)?days[0]:days[0]+' 至 '+days.at(-1)):'日期不明';
  const oldest=days[0];const age=oldest?(Date.now()-Date.parse(oldest+'T00:00:00Z'))/86400000:0;
  $('fx-source-date').textContent=data.provider+'｜匯率日期 '+dayText+(age>4?'（部分資料已超過 4 天，請自行確認）':'')+'｜估算';
 }
 function updateMixed(){
  const due=parseAmount(raw),valid=Number.isFinite(due);
  $('fx-total').textContent='應收金額：'+base+' '+(valid?format(due):'—');
  paymentInputs.forEach((input,i)=>validAmountInput(input,payments[i].text));
  const paid=data&&valid?received(payments,base,data.rates):null;
  $('fx-payment-error').textContent=paid===null&&valid&&data?'付款金額或幣別匯率無法使用，請檢查輸入。':'';
  let balance=paid===null?null:due-paid;if(balance!==null&&Math.abs(balance)<1e-9)balance=0;
  $('fx-paid').textContent=paid===null?'—':base+' '+format(paid);
  $('fx-balance-label').textContent=balance!==null&&balance<0?'多付／應找':'尚餘應收';
  $('fx-balance').textContent=balance===null?'—':base+' '+format(Math.abs(balance));
  const eq=$('fx-equivalents');eq.replaceChildren();
  if(balance!==null)for(const code of selected){const line=make('div'),dt=make('dt',null,code+' '+name(code)),dd=make('dd',null,format(convert(Math.abs(balance),base,code,data.rates)));line.append(dt,dd);eq.append(line);}
 }
 function updateValues(preserve=null){
   const amount=parseAmount(raw);
   for(const [code,{row,input}] of rowInputs){
    const isBase=code===base;row.classList.toggle('fx-base',isBase);
    if(input!==preserve){
     if(isBase)input.value=raw;
     else input.value=data&&Number.isFinite(amount)?editableFormat(convert(amount,base,code,data.rates)):'';
    }
    if(isBase)validAmountInput(input,raw);else input.setAttribute('aria-invalid','false');
   }
   $('fx-active').textContent=Number.isNaN(amount)?'請輸入 0 至 1 兆之間的有效數字。':'目前以 '+base+' '+name(base)+' 的輸入金額為基準。';
   dateStatus();updateMixed();
 }
 async function refreshRates(){
  if(loading)return;loading=true;refresh.disabled=true;setStatus('正在取得最新參考匯率……');
  try{data=await fetchRates(fetcher);const fallbackCode=options().find(c=>c==='TWD')||options()[0];
    selected=selected.filter(c=>c==='TWD'||c==='USD'||goodRate(data.rates[c]));
    if(!selected.includes(base))base=fallbackCode;
    // Keep any previously typed payment currency visible even if the new source lacks it.
    renderRows();renderPayments();updateValues();setStatus('參考匯率已更新');
  }catch(_){setStatus(data?'更新失敗，仍使用本次開頁已取得的匯率。':'暫時無法取得匯率。請確認網路並重試；不使用假設匯率。',true);updateValues();}
  finally{loading=false;refresh.disabled=false;}
 }
 refresh.addEventListener('click',refreshRates);
 $('fx-add').addEventListener('click',()=>{const c=options().find(c=>!selected.includes(c));if(c&&selected.length<12){selected.push(c);renderRows();updateValues();}});
 $('fx-reset').addEventListener('click',()=>{if(!DEFAULT.includes(base)){const old=parseAmount(raw);const v=data&&Number.isFinite(old)?convert(old,base,'TWD',data.rates):null;if(v!==null)raw=editableFormat(v);else raw='';base='TWD';}selected=[...DEFAULT];renderRows();updateValues();});
 $('fx-clear').addEventListener('click',()=>{raw='';updateValues();rowInputs.get(base)?.input.focus();});
 $('fx-add-payment').addEventListener('click',()=>{if(payments.length<12){payments.push({code:base,text:''});renderPayments();updateMixed();paymentInputs.at(-1)?.focus();}});
 $('fx-clear-payments').addEventListener('click',()=>{for(const p of payments)p.text='';renderPayments();updateMixed();});
 renderRows();renderPayments();updateValues();refreshRates();
}
const api={parseAmount,convert,format,fromFrank,fromBackup,received,fetchRates,init,DEFAULT};
if(typeof module!=='undefined'&&module.exports)module.exports=api;
if(root.document) init(root.document,root.fetch.bind(root));
})(typeof globalThis!=='undefined'?globalThis:this);
