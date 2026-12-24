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
// Amount expressions: bounded arithmetic only, never eval or arbitrary code.
// Keep strict parseAmount for payment/rate numeric entry and persisted overrides.
function parseExpression(raw){
 const original=String(raw).trim();if(!original)return null;
 if(original.length>160||/[0-9.,]\s+[0-9.,]/.test(original))return NaN;
 const source=original.replace(/[×✕]/g,'*').replace(/÷/g,'/').replace(/[−–]/g,'-').replace(/\s/g,'').replace(/=$/,'');
 if(!source||!/^[0-9.,+*/()-]+$/.test(source))return NaN;
 let i=0;
 function number(){
  if(source[i]==='('){i++;const result=expression();if(source[i++]!==')')throw Error('parenthesis');return result;}
  if(source[i]==='+'||source[i]==='-'){const op=source[i++],result=number();return op==='-'?-result:result;}
  const match=source.slice(i).match(/^(?:[0-9,]+(?:\.[0-9]*)?|\.[0-9]+)/);if(!match)throw Error('number');
  i+=match[0].length;const result=parseAmount(match[0]);if(!Number.isFinite(result))throw Error('amount');return result;
 }
 function product(){let value=number();while(source[i]==='*'||source[i]==='/'){const op=source[i++],next=number();value=op==='*'?value*next:value/next;if(!Number.isFinite(value))throw Error('nonfinite');}return value;}
 function expression(){let value=product();while(source[i]==='+'||source[i]==='-'){const op=source[i++],next=product();value=op==='+'?value+next:value-next;}return value;}
 try{const result=expression();return i===source.length&&Number.isFinite(result)&&result>=0&&result<=MAX?Number(result.toPrecision(15)):NaN;}catch(_){return NaN;}
}
function calculationText(value){
 // Expand exponent notation so results remain valid editable decimal expressions.
 const s=String(Number(value.toPrecision(15)));if(!s.includes('e'))return s;
 const [m,eText]=s.split('e'),exp=Number(eText),digits=m.replace('.',''),point=(m.includes('.')?m.indexOf('.'):m.length)+exp;
 return point<=0?'0.'+'0'.repeat(-point)+digits:point>=digits.length?digits+'0'.repeat(point-digits.length):digits.slice(0,point)+'.'+digits.slice(point);
}
function percentage(amount,kind,rate){
 const increase=kind==='fee'||kind==='add',decrease=kind==='deduct';
 if(!['fee','reward','deposit','portion','add','deduct'].includes(kind)||!Number.isFinite(amount)||amount<0||amount>MAX||!Number.isFinite(rate)||rate<0||(!increase&&rate>100))return null;
 const part=amount*rate/100,primary=increase?amount+part:decrease?amount-part:part,other=increase||decrease?part:amount-part;
 if(!Number.isFinite(primary)||!Number.isFinite(other)||primary>MAX)return null;
 return {primary:Number(primary.toPrecision(15)),other:Number(other.toPrecision(15))};
}
function convert(amount,from,to,rates){if(!Number.isFinite(amount))return null;if(from===to)return amount;if(!goodRate(rates[from])||!goodRate(rates[to]))return null;const result=amount/rates[from]*rates[to];return Number.isFinite(result)?result:null;}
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
 const converted=convert(amt,item.code,base,rates);if(converted===null)return null;sum+=converted;if(!Number.isFinite(sum))return null;}
 return sum;
}
async function fetchJson(url,fetcher){
 const ctl=new AbortController();const timer=setTimeout(()=>ctl.abort(),8000);
 try{const res=await fetcher(url,{signal:ctl.signal,cache:'no-store',credentials:'omit',referrerPolicy:'no-referrer'});if(!res.ok)throw Error('HTTP '+res.status);return await res.json();}finally{clearTimeout(timer);}
}
async function fetchRates(fetcher){
 try{return fromFrank(await fetchJson(FRANK,fetcher));}catch(_){return fromBackup(await fetchJson(BACKUP,fetcher));}
}
// All effective rates share the custom anchor as unit. Blank manual fields
// keep the frozen reference value, invalid fields deliberately have no rate.
function lockedRates(snapshot,anchor,overrides={}){
 const result={};
 const input=snapshot?.rates||{};
 if(goodRate(input[anchor]))for(const [code,value] of Object.entries(input))if(goodCode(code)&&goodRate(value))result[code]=value/input[anchor];
 result[anchor]=1;
 for(const [code,raw] of Object.entries(overrides)){
  if(!goodCode(code)||code===anchor)continue;
  if(String(raw).trim()==='')continue;
  const value=parseAmount(raw);
  if(goodRate(value))result[code]=value;else delete result[code];
 }
 return result;
}
const PREF_KEY='happy-earth-fx-settings-v1';
function cleanSnapshot(snapshot){
 if(!snapshot||typeof snapshot!=='object'||!snapshot.rates)return null;
 const rates={},dates={};
 for(const [code,value] of Object.entries(snapshot.rates).slice(0,300))if(goodCode(code)&&goodRate(value)){rates[code]=value;if(validDates(snapshot.dates?.[code]||''))dates[code]=snapshot.dates[code];}
 if(!Object.keys(rates).length)return null;
 return {rates,dates,provider:snapshot.provider==='ExchangeRate-API'?'ExchangeRate-API':'Frankfurter',time:typeof snapshot.time==='string'?snapshot.time:null};
}
function cleanSets(sets){
 const out={};
 if(sets&&typeof sets==='object')for(const [anchor,entries] of Object.entries(sets).slice(0,100)){
  if(!goodCode(anchor)||!entries||typeof entries!=='object')continue;
  const set={};for(const [code,raw] of Object.entries(entries).slice(0,100)){
   if(goodCode(code)&&code!==anchor&&goodRate(parseAmount(raw)))set[code]=String(raw);
  }
  if(Object.keys(set).length)out[anchor]=set;
 }
 return out;
}
function init(doc,fetcher,storage=null){
 const $=id=>doc.getElementById(id);
 const rows=$('fx-rows'),paymentsBox=$('fx-payments'),status=$('fx-status'),refresh=$('fx-refresh');
 let data=null,loading=false,selected=[...DEFAULT],base='NZD',raw='100',payments=[{code:'NZD',text:''},{code:'TWD',text:''},{code:'USD',text:''}];
 let baseLocked=false,customOn=false,anchor='NZD',sets={},snapshot=null,remember=false;
 let quick=null,undo=null,mixedMode='subtract';
 try{
  const saved=JSON.parse(storage?.getItem(PREF_KEY)||'null');
  if(saved?.version===1){
   selected=['TWD',...new Set((Array.isArray(saved.selected)?saved.selected:DEFAULT).filter(c=>goodCode(c)&&c!=='TWD'))].slice(0,12);
   if(goodCode(saved.base)&&selected.includes(saved.base))base=saved.base;else base=selected.includes('NZD')?'NZD':'TWD';
   baseLocked=saved.baseLocked===true;customOn=saved.customOn===true;anchor=goodCode(saved.anchor)?saved.anchor:base;
   sets=cleanSets(saved.sets);snapshot=cleanSnapshot(saved.snapshot);remember=true;
  }
 }catch(_){}
 payments=[{code:base,text:''},{code:base==='TWD'?'NZD':'TWD',text:''},{code:'USD',text:''}];
 const rowInputs=new Map(),paymentInputs=[],customInputs=new Map();
 const make=(tag,klass,text)=>{const el=doc.createElement(tag);if(klass)el.className=klass;if(text!==undefined)el.textContent=text;return el;};
 const activeSet=()=>sets[anchor]||(sets[anchor]={});
 const effective=()=>customOn?lockedRates(snapshot,anchor,activeSet()):(data?.rates||{});
 function persist(){
  try{
   if(remember){
    if(!storage)throw Error('unavailable');
    storage.setItem(PREF_KEY,JSON.stringify({version:1,selected,base,baseLocked,customOn,anchor,sets:cleanSets(sets),snapshot:cleanSnapshot(snapshot)}));
    $('fx-remember-status').textContent='已記住幣別與鎖定設定；金額、付款紀錄不儲存。';
   }else{
    storage?.removeItem(PREF_KEY);
    $('fx-remember-status').textContent='只記住設定及鎖定匯率，不儲存輸入金額或付款紀錄。';
   }
  }catch(_){$('fx-remember-status').textContent='瀏覽器無法保存設定；本頁內仍可使用。';}
 }
 function setStatus(text,error=false){status.textContent=text;status.dataset.error=String(error);}
 function options(){
   const available=data||snapshot?[...new Set([...Object.keys(data?.rates||{}),...Object.keys(snapshot?.rates||{}),...selected,...Object.keys(activeSet()),anchor])].filter(goodCode):[...new Set([...COMMON,...selected,anchor,...Object.keys(activeSet())])];
   const priority=COMMON.filter(c=>available.includes(c));
   return [...priority,...available.filter(c=>!priority.includes(c)).sort()];
 }
 function fillSelect(select,code,opts){
  select.replaceChildren();
  for(const c of [...new Set([...opts,code])]){const o=make('option',null,c+' · '+name(c));o.value=c;select.append(o);}
  select.value=code;
 }
 function selectCurrency(code,exclude,label){
  const select=make('select','fx-select');select.setAttribute('aria-label',label);
  fillSelect(select,code,options().filter(c=>!exclude.includes(c)||c===code));return select;
 }
 function validAmountInput(input,text){const val=parseAmount(text);input.setAttribute('aria-invalid',String(Number.isNaN(val)));return val;}
 function switchBase(next){
  if(next===base)return;
  const rates=effective(),amount=parseExpression(raw),value=Number.isFinite(amount)?convert(amount,base,next,rates):null;
  // A selected percentage belongs to the original amount, even after changing currency.
  if(quick){
   const original=convert(quick.original,base,next,rates);
   const result=percentage(original,quick.kind,quick.rate);
   if(result){quick={...quick,base:next,original,...result};undo={base:next,raw:calculationText(original)};raw=calculationText(quick.showOther?quick.other:quick.primary);base=next;return;}
  }
  quick=null;undo=null;
  raw=value===null?'':editableFormat(value);base=next;
 }
 function renderControls(){
  fillSelect($('fx-base-select'),base,selected);$('fx-base-lock').checked=baseLocked;
  $('fx-custom-lock').checked=customOn;$('fx-remember').checked=remember;$('fx-custom-controls').hidden=!customOn;
  fillSelect($('fx-custom-anchor'),anchor,options());
  $('fx-custom-badge').textContent=customOn?'已鎖定':'未鎖定';
  $('fx-refresh-snapshot').disabled=!data||!customOn;
  const area=$('fx-manual-rates');area.replaceChildren();customInputs.clear();
  if(!customOn)return;
  const set=activeSet(),codes=[...new Set([...selected,...payments.map(p=>p.code),...Object.keys(set)])].filter(c=>c!==anchor);
  const reference=lockedRates(snapshot,anchor,{});
  for(const code of codes){
   const row=make('div','fx-manual-row'),label=make('label',null,'1 '+anchor+' = '+code);
   const input=make('input');input.type='text';input.inputMode='decimal';input.autocomplete='off';input.id='fx-custom-'+code;
   label.setAttribute('for',input.id);input.setAttribute('aria-label','自訂 1 '+anchor+' 等於 '+code);
   input.value=set[code]??'';input.placeholder=goodRate(reference[code])?String(Number(reference[code].toPrecision(8))):'未有參考匯率';
   input.addEventListener('input',()=>{if(input.value.trim()==='')delete set[code];else set[code]=input.value;updateValues();persist();});
   row.append(label,input);area.append(row);customInputs.set(code,input);
  }
 }
 function commitExpression(){
  const amount=parseExpression(raw);if(!Number.isFinite(amount))return;
  if(raw!==calculationText(amount)){undo={base,raw};quick=null;raw=calculationText(amount);updateValues();}
 }
 function shortcut(kind,rate){
  const amount=quick?.base===base?quick.original:parseExpression(raw);
  const result=percentage(amount,kind,rate);if(!result)return;
  if(!quick||quick.base!==base)undo={base,raw};
  quick={base,original:amount,kind,rate,...result,showOther:false};
  raw=calculationText(result.primary);updateValues();
 }
 function customPercentage(){
  const rate=parseAmount($('fx-percent-custom-rate').value);
  const kind=$('fx-percent-custom-kind').value||'portion';
  const amount=quick?.base===base?quick.original:parseExpression(raw);
  const invalid=rate!==null&&(!Number.isFinite(rate)||(kind!=='add'&&rate>100));
  const result=invalid?'請輸入有效百分比；取比例及扣除須介於 0 至 100%。':'';
  $('fx-percent-custom-error').hidden=!result;$('fx-percent-custom-error').textContent=result;
  $('fx-percent-custom-rate').setAttribute('aria-invalid',String(invalid));
  $('fx-percent-custom-apply').disabled=!percentage(amount,kind,rate);
  return {kind,rate};
 }
 function showQuick(){
  $('fx-percent-title').textContent='百分比快捷鍵 · '+base;
  const result=$('fx-percent-result'),other=$('fx-percent-other'),peek=$('fx-percent-equivalent'),values=$('fx-percent-equivalent-values');
  const amount=quick?.base===base?quick.original:parseExpression(raw);
  for(const [id,kind,rate] of [['fx-fee-15','fee',1.5],['fx-reward-1','reward',1],['fx-reward-2','reward',2],['fx-reward-3','reward',3],['fx-deposit-10','deposit',10],['fx-deposit-15','deposit',15],['fx-deposit-20','deposit',20]])$(id).disabled=!percentage(amount,kind,rate);
  customPercentage();
  $('fx-calc-undo').disabled=!undo||undo.base!==base;
  result.hidden=!quick;other.hidden=!quick||quick.kind==='fee';peek.hidden=!quick||quick.kind==='fee';values.replaceChildren();
  if(!quick){result.textContent='';peek.open=false;return;}
  const labels={fee:['加收後總額','手續費'],reward:['回饋金額','扣除回饋後'],deposit:['定金金額','剩餘款'],portion:['比例金額','剩餘金額'],add:['加上後總額','增加金額'],deduct:['扣除後金額','扣除金額']};
  const [first,second]=labels[quick.kind];
  result.textContent='原金額 '+base+' '+format(quick.original)+'｜'+quick.rate+'% '+first+' '+format(quick.primary)+'｜'+second+' '+format(quick.other);
  other.textContent=quick.showOther?'改算'+first:'改算'+second;
  if(quick.kind!=='fee'){
   const label=quick.showOther?first:second,amount=quick.showOther?quick.primary:quick.other;
   $('fx-percent-equivalent-label').textContent='查看'+label+'的各幣別金額';
   const rates=effective();
   for(const code of selected){
    const line=make('div'),dt=make('dt',null,code+' '+name(code)),dd=make('dd',null,format(convert(amount,base,code,rates)));
    line.append(dt,dd);values.append(line);
   }
  }
 }
 function renderRows(){
  rows.replaceChildren();rowInputs.clear();
  for(const code of selected){
    const index=selected.indexOf(code),row=make('div','fx-row'),currency=make('div','fx-currency');
    let select=null;
    if(index===0){currency.append(make('span','fx-code',code),make('span','fx-name',name(code)));}
    else{select=selectCurrency(code,selected.filter(c=>c!==code),'第 '+(index+1)+' 列貨幣');select.addEventListener('change',()=>{
      const next=select.value;if(selected.includes(next)||(baseLocked&&base===code))return;
      if(base===code)switchBase(next);
      selected[index]=next;renderRows();renderControls();updateValues();persist();});currency.append(select,make('span','fx-name',name(code)));}
    const input=make('input','fx-value');input.type='text';input.inputMode='decimal';input.autocomplete='off';input.setAttribute('aria-label',code+' '+name(code)+'金額');input.placeholder='—';
    input.addEventListener('input',()=>{if(baseLocked&&base!==code){updateValues();return;}if(code!==base||raw!==input.value){quick=null;undo=null;}base=code;raw=input.value;$('fx-base-select').value=base;updateValues(input);persist();});
    input.addEventListener('focus',()=>{
     if(base===code||baseLocked||input.readOnly)return;
     const amount=parseExpression(raw);
     // Selecting an available conversion preserves its value. If no rate is available,
     // keep the previous base until the user explicitly edits this field.
     if(!Number.isFinite(amount)||convert(amount,base,code,effective())===null){input.select();return;}
     switchBase(code);updateValues();persist();input.select();
    });
    input.addEventListener('keydown',event=>{if((event.key==='Enter'||event.key==='=')&&base===code&&!input.readOnly){event.preventDefault();commitExpression();}});
    const inline=make('div','fx-calc-inline'),keys=make('div','fx-calc-keys'),preview=make('span','fx-calc-preview');
    inline.setAttribute('aria-label',code+' 算式操作');
    for(const [symbol,label] of [['+','加'],['−','減'],['×','乘'],['÷','除'],['=','等於']]){
     const key=make('button','fx-calc-key',symbol);key.type='button';key.setAttribute('aria-label',code+' '+label);
     key.addEventListener('click',()=>{
      if(base!==code||input.readOnly)return;
      if(symbol==='='){commitExpression();return;}
      if(!raw.trim())return;
      quick=null;undo=null;raw=raw.trim().replace(/=$/,'').replace(/[+−×÷*/-]$/,'')+symbol;updateValues();
      input.focus();if(input.setSelectionRange)input.setSelectionRange(raw.length,raw.length);
     });keys.append(key);
    }
    inline.append(keys,preview);
    const remove=make('button','fx-remove','×');remove.type='button';remove.setAttribute('aria-label','移除 '+code);
    if(index===0)remove.style.visibility='hidden';else remove.addEventListener('click',()=>{if(baseLocked&&code===base)return;if(code===base)switchBase('TWD');selected=selected.filter(c=>c!==code);renderRows();renderControls();updateValues();persist();});
    row.append(currency,input,remove,inline);rows.append(row);rowInputs.set(code,{row,input,select,remove,inline,preview});
  }
  $('fx-add').disabled=selected.length>=12||!options().some(c=>!selected.includes(c));
 }
 function renderPayments(){
  paymentsBox.replaceChildren();paymentInputs.length=0;
  for(const [i,item] of payments.entries()){
    const row=make('div','fx-payment'),sel=selectCurrency(item.code,[],'第 '+(i+1)+' 筆'+(mixedMode==='sum'?'':'付款')+'貨幣');
    const input=make('input');input.type='text';input.inputMode='decimal';input.autocomplete='off';input.placeholder=mixedMode==='sum'?'金額':'已付金額';input.value=item.text;input.setAttribute('aria-label','第 '+(i+1)+' 筆'+(mixedMode==='sum'?'':'已付')+'金額');
    sel.addEventListener('change',()=>{item.code=sel.value;renderControls();updateValues();});
    input.addEventListener('input',()=>{item.text=input.value;dateStatus();updateMixed();});input.addEventListener('focus',()=>input.select());
    const remove=make('button','fx-remove','×');remove.type='button';remove.setAttribute('aria-label','移除第 '+(i+1)+' 筆'+(mixedMode==='sum'?'金額':'付款'));remove.addEventListener('click',()=>{payments.splice(i,1);renderPayments();renderControls();updateValues();});
    row.append(sel,input,remove);paymentsBox.append(row);paymentInputs.push(input);
  }
  $('fx-add-payment').disabled=payments.length>=12;
 }
 function dateStatus(){
  const source=customOn?snapshot:data,set=activeSet();
  const manual=customOn?Object.entries(set).filter(([,v])=>goodRate(parseAmount(v))).length:0;
  const prefix=customOn?'已鎖定匯率'+(manual?'（'+manual+' 組自訂）':'')+'｜':'';
  if(!source){$('fx-source-date').textContent=customOn?prefix+'尚無參考快照；僅可使用有效的自訂匯率。':'';return;}
  const relevant=[...new Set([...selected,...payments.filter(p=>p.text.trim()).map(p=>p.code)])];const days=relevant.map(c=>source.dates[c]).filter(Boolean).sort();
  const dayText=days.length?(days[0]===days.at(-1)?days[0]:days[0]+' 至 '+days.at(-1)):'日期不明';
  const oldest=days[0];const age=oldest?(Date.now()-Date.parse(oldest+'T00:00:00Z'))/86400000:0;
  $('fx-source-date').textContent=prefix+source.provider+'｜'+(customOn?'參考快照日期 ':'匯率日期 ')+dayText+(age>4?'（部分資料已超過 4 天，請自行確認）':'')+'｜估算';
 }
 function updateMixed(){
  const rates=effective(),due=parseExpression(raw),valid=Number.isFinite(due),summing=mixedMode==='sum';
  $('fx-mixed-sum').setAttribute('aria-pressed',String(summing));
  $('fx-mixed-subtract').setAttribute('aria-pressed',String(!summing));
  $('fx-total').hidden=summing;
  $('fx-mixed-help').textContent=summing?'輸入各幣別金額，即可換算合計；不需要先輸入上方金額。':'先在上方輸入應收金額，再於下方填已付的各種貨幣。剩餘金額會同步以目前選定的幣別顯示；同一幣別可以分次付款。';
  $('fx-add-payment').textContent=summing?'＋ 新增金額':'＋ 新增付款';
  $('fx-clear-payments').textContent=summing?'清除金額':'清除付款';
  $('fx-paid-label').textContent=summing?'加總金額':'已收合計';
  $('fx-balance-box').hidden=summing;
  $('fx-balance-wrap').classList.toggle('fx-sum',summing);
  $('fx-total').textContent='應收金額：'+base+' '+(valid?format(due):'—');
  paymentInputs.forEach((input,i)=>validAmountInput(input,payments[i].text));
  const paid=(summing||valid)?received(payments,base,rates):null;
  $('fx-payment-error').textContent=paid===null&&(valid||summing)?'金額或幣別匯率無法使用，請檢查輸入。':'';
  let balance=paid===null||summing?null:due-paid;if(balance!==null&&Math.abs(balance)<1e-9)balance=0;
  $('fx-paid').textContent=paid===null?'—':base+' '+format(paid);
  $('fx-balance-label').textContent=balance!==null&&balance<0?'多付／應找':'尚餘應收';
  $('fx-balance').textContent=balance===null?'—':base+' '+format(Math.abs(balance));
  const result=summing?paid:balance===null?null:Math.abs(balance);
  const eq=$('fx-equivalents');eq.replaceChildren();
  if(result!==null)for(const code of selected){const line=make('div'),dt=make('dt',null,code+' '+name(code)),dd=make('dd',null,format(convert(result,base,code,rates)));line.append(dt,dd);eq.append(line);}
 }
 function updateValues(preserve=null){
   const amount=parseExpression(raw),rates=effective(),set=activeSet();let bad=false;
   for(const [code,input] of customInputs){
    const value=String(set[code]??'').trim(),invalid=value!==''&&!goodRate(parseAmount(value));
    input.setAttribute('aria-invalid',String(invalid));bad=bad||invalid;
   }
   $('fx-custom-error').textContent=bad?'自訂匯率必須是大於 0 的數字；格式錯誤的幣別暫停換算。':'';
   for(const [code,{row,input,select,remove,inline,preview}] of rowInputs){
    const isBase=code===base;row.classList.toggle('fx-base',isBase);
    input.readOnly=baseLocked&&!isBase;
    if(select)select.disabled=baseLocked&&isBase;
    remove.disabled=baseLocked&&isBase;
    if(input!==preserve){
     if(isBase)input.value=raw;
     else input.value=Number.isFinite(amount)?editableFormat(convert(amount,base,code,rates)):'';
    }
    inline.hidden=!isBase;
    const hasExpression=/[+−×÷*/()=-]/.test(raw);
    preview.textContent=isBase&&hasExpression?(Number.isFinite(amount)?'= '+format(amount):'輸入完整算式'):'例如 156×4';
    input.setAttribute('aria-invalid',String(isBase&&Number.isNaN(amount)));
   }
   $('fx-base-select').value=base;
   $('fx-lock-hint').textContent=baseLocked?'已鎖定 '+base+'：只有基準金額可修改；可在上方選擇其他基準貨幣。':'未鎖定時，點選或編輯任一金額可切換基準。';
   $('fx-settings-badge').textContent=[baseLocked?'基準 '+base+' 已鎖定':'',customOn?'匯率已鎖定':''].filter(Boolean).join('｜');
   $('fx-active').textContent=Number.isNaN(amount)?'請輸入有效數字或完整算式（結果須介於 0 至 1 兆）。':(baseLocked?'已鎖定基準：':'目前基準：')+base+' '+name(base)+(customOn?'｜使用鎖定匯率':'｜使用參考匯率');
   showQuick();dateStatus();updateMixed();
 }
 async function refreshRates(){
  if(loading)return;loading=true;refresh.disabled=true;setStatus('正在取得最新參考匯率……');
  try{data=await fetchRates(fetcher);if(customOn&&!snapshot)snapshot=cleanSnapshot(data);
    // Do not silently remove a locked/remembered currency or overwrite a frozen snapshot.
    renderRows();renderPayments();renderControls();updateValues();persist();setStatus(customOn?'參考匯率已更新；目前鎖定匯率不變。':'參考匯率已更新');
  }catch(_){setStatus(data?'更新失敗，仍使用本次開頁已取得的匯率。':customOn?'暫時無法取得新匯率；鎖定資料仍可使用（如已設定）。':'暫時無法取得匯率。請確認網路並重試；不使用假設匯率。',true);updateValues();}
  finally{loading=false;refresh.disabled=false;}
 }
 refresh.addEventListener('click',refreshRates);
 $('fx-base-select').addEventListener('change',()=>{switchBase($('fx-base-select').value);renderControls();updateValues();persist();});
 $('fx-base-lock').addEventListener('change',()=>{baseLocked=$('fx-base-lock').checked;updateValues();persist();});
 $('fx-custom-lock').addEventListener('change',()=>{
  customOn=$('fx-custom-lock').checked;if(customOn&&data)snapshot=cleanSnapshot(data);
  renderRows();renderPayments();renderControls();updateValues();persist();
 });
 $('fx-custom-anchor').addEventListener('change',()=>{anchor=$('fx-custom-anchor').value;renderControls();updateValues();persist();});
 $('fx-refresh-snapshot').addEventListener('click',()=>{if(customOn&&data){snapshot=cleanSnapshot(data);renderControls();updateValues();persist();}});
 $('fx-clear-overrides').addEventListener('click',()=>{sets[anchor]={};renderControls();updateValues();persist();});
 $('fx-remember').addEventListener('change',()=>{remember=$('fx-remember').checked;persist();});
 $('fx-add').addEventListener('click',()=>{const c=options().find(c=>!selected.includes(c));if(c&&selected.length<12){selected.push(c);renderRows();renderControls();updateValues();persist();}});
 $('fx-reset').addEventListener('click',()=>{if(!DEFAULT.includes(base)&&!baseLocked)switchBase('TWD');selected=[...DEFAULT];if(baseLocked&&!selected.includes(base))selected.push(base);renderRows();renderControls();updateValues();persist();});
 $('fx-clear').addEventListener('click',()=>{quick=null;undo=null;raw='';updateValues();rowInputs.get(base)?.input.focus();});
 for(const [id,kind,rate] of [['fx-fee-15','fee',1.5],['fx-reward-1','reward',1],['fx-reward-2','reward',2],['fx-reward-3','reward',3],['fx-deposit-10','deposit',10],['fx-deposit-15','deposit',15],['fx-deposit-20','deposit',20]])$(id).addEventListener('click',()=>shortcut(kind,rate));
 $('fx-percent-custom-rate').addEventListener('input',customPercentage);
 $('fx-percent-custom-kind').addEventListener('change',customPercentage);
 $('fx-percent-custom-apply').addEventListener('click',()=>{const {kind,rate}=customPercentage();shortcut(kind,rate);});
 $('fx-percent-custom-rate').addEventListener('keydown',event=>{if(event.key==='Enter'){event.preventDefault();const {kind,rate}=customPercentage();shortcut(kind,rate);}});
 $('fx-mixed-sum').addEventListener('click',()=>{if(mixedMode!=='sum'){mixedMode='sum';renderPayments();updateMixed();}});
 $('fx-mixed-subtract').addEventListener('click',()=>{if(mixedMode!=='subtract'){mixedMode='subtract';renderPayments();updateMixed();}});
 $('fx-calc-undo').addEventListener('click',()=>{if(undo?.base===base){raw=undo.raw;undo=null;quick=null;updateValues();}});
 $('fx-percent-other').addEventListener('click',()=>{if(quick&&quick.kind!=='fee'){quick.showOther=!quick.showOther;raw=calculationText(quick.showOther?quick.other:quick.primary);updateValues();}});
 $('fx-add-payment').addEventListener('click',()=>{if(payments.length<12){payments.push({code:base,text:''});renderPayments();renderControls();updateValues();paymentInputs.at(-1)?.focus();}});
 $('fx-clear-payments').addEventListener('click',()=>{for(const p of payments)p.text='';renderPayments();updateValues();});
 renderRows();renderPayments();renderControls();updateValues();if(remember)persist();refreshRates();
}
const api={parseAmount,parseExpression,percentage,convert,format,fromFrank,fromBackup,received,fetchRates,lockedRates,init,DEFAULT};
if(typeof module!=='undefined'&&module.exports)module.exports=api;
if(root.document){let storage=null;try{storage=root.localStorage;}catch(_){}init(root.document,root.fetch.bind(root),storage);}
})(typeof globalThis!=='undefined'?globalThis:this);
