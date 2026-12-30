/* Optional flight diary; only confirmed flight fields stay in local browser storage. */
(function(global){
  'use strict';
  const COLUMNS=Object.freeze(['Date','Flight number','From','To','Dep time','Arr time','Duration','Airline','Aircraft','Registration','Seat number','Seat type','Flight class','Flight reason','Note','Dep_id','Arr_id','Airline_id','Aircraft_id']);
  const KEY='happy-earth.flight-diary.v1';
  const str=v=>String(v??'').trim();
  const upper=v=>str(v).toUpperCase();
  const blank=()=>Object.fromEntries(COLUMNS.map(c=>[c,'']));
  function dateFor(year,day){
    if(!/^\d{4}$/.test(str(year))||+year<1900||+year>2199||!Number.isInteger(day)||day<1||day>366)return '';
    const date=new Date(Date.UTC(+year,0,day));
    return date.getUTCFullYear()===+year?date.toISOString().slice(0,10):'';
  }
  function validDate(s){
    if(!/^\d{4}-\d{2}-\d{2}$/.test(s)||+s.slice(0,4)<1900||+s.slice(0,4)>2199)return false;
    const d=new Date(s+'T00:00:00Z');return !isNaN(d)&&d.toISOString().slice(0,10)===s;
  }
  function flightNumber(v){
    const raw=upper(v).replace(/\s+/g,'');const m=raw.match(/^([A-Z0-9]{2,3}?)(\d+)([A-Z]?)$/);
    return m?m[1]+String(Number(m[2]))+m[3]:raw;
  }
  function airportCode(v){
    const s=upper(v);
    const m=s.match(/\(([A-Z]{3})(?:\/[A-Z]{4})?\)$/);
    if(m)return m[1];
    const x=s.match(/^([A-Z]{3})(?:\/[A-Z]{4})?$/);if(x)return x[1];
    const y=s.match(/^[A-Z]{4}\/([A-Z]{3})$/);if(y)return y[1];
    return /^[A-Z]{4}$/.test(s)?s:'';
  }
  function normalize(row){
    const out=blank();for(const c of COLUMNS)out[c]=str(row?.[c]);return out;
  }
  function keyOf(row){
    return [str(row.Date),flightNumber(row['Flight number']),airportCode(row.From)||upper(row.From),airportCode(row.To)||upper(row.To)].join('|');
  }
  function duplicates(a,b){
    return a.Date===b.Date&&(airportCode(a.From)||upper(a.From))===(airportCode(b.From)||upper(b.From))
      &&(airportCode(a.To)||upper(a.To))===(airportCode(b.To)||upper(b.To))
      &&(!str(a['Flight number'])||!str(b['Flight number'])||flightNumber(a['Flight number'])===flightNumber(b['Flight number']));
  }
  function validate(row){
    if(!validDate(row.Date))return '請確認正確的航班日期（含年份）。';
    if(!airportCode(row.From)||!airportCode(row.To))return '請填寫有效的三碼 IATA／四碼 ICAO 機場代碼。';
    if(airportCode(row.From)===airportCode(row.To))return '出發與抵達機場不能相同。';
    if(row['Flight number']&&!/^[A-Z0-9]{2,3}\d{1,5}[A-Z]?$/.test(flightNumber(row['Flight number'])))return '請確認航班編號，例如 CI54。';
    for(const c of ['Dep time','Arr time'])if(row[c]&&!/^([01]\d|2[0-3]):[0-5]\d(?::[0-5]\d)?$/.test(row[c]))return '請確認起降時間（HH:MM 或 HH:MM:SS）。';
    if(row.Duration&&!/^\d{1,3}:[0-5]\d(?::[0-5]\d)?$/.test(row.Duration))return '請確認飛行時間（HH:MM 或 HH:MM:SS）。';
    return '';
  }
  function candidates(inspection){
    if(inspection?.kind!=='boarding-pass'||!Array.isArray(inspection.decoded?.data?.legs))return [];
    return inspection.decoded.data.legs.map((leg,i)=>{
      const row=blank(),carrier=upper(leg.operatingCarrierDesignator);
      const no=upper(leg.flightNumber);
      row['Flight number']=carrier&&no?flightNumber(carrier+no):'';
      row.From=upper(leg.departureAirport);row.To=upper(leg.arrivalAirport);
      row.Airline=carrier;row['Seat number']=upper(leg.seatNumber).replace(/^0+(?=\d)/,'');
      return {row,day:Number.isInteger(inspection.dateCodes?.flightDays?.[i])?inspection.dateCodes.flightDays[i]:null,
        compartment:upper(leg.compartmentCode)};
    });
  }
  function csvEncode(rows){
    // Spreadsheet-formula injection guard without changing ordinary flight data.
    const cell=value=>{
      let s=String(value??'');
      if(/^[\s\uFEFF]*[=+@-]/.test(s))s="'"+s;
      return /[",\r\n]/.test(s)?'"'+s.replace(/"/g,'""')+'"':s;
    };
    return [COLUMNS.join(','),...rows.map(row=>COLUMNS.map(c=>cell(row[c])).join(','))].join('\r\n')+'\r\n';
  }
  function csvParse(text){
    text=String(text).replace(/^\uFEFF/,'');const lines=[];let fields=[],value='',quoted=false,closed=false;
    for(let i=0;i<text.length;i++){
      const ch=text[i];
      if(quoted){if(ch==='"'){if(text[i+1]==='"'){value+='"';i++;}else{quoted=false;closed=true;}}else value+=ch;continue;}
      if(ch==='"'){if(value||closed)throw Error('CSV 引號格式錯誤。');quoted=true;continue;}
      if(ch===','||ch==='\n'||ch==='\r'){
        fields.push(value);value='';closed=false;
        if(ch!==','){if(ch==='\r'&&text[i+1]==='\n')i++;lines.push(fields);fields=[];}continue;
      }
      if(closed)throw Error('CSV 引號格式錯誤。');value+=ch;
    }
    if(quoted)throw Error('CSV 有未關閉的引號。');
    if(fields.length||value||closed){fields.push(value);lines.push(fields);}
    const header=lines.shift()||[];
    if(!['Date','From','To'].every(c=>header.includes(c))||new Set(header).size!==header.length)throw Error('請選擇 myFlightradar24 匯出的 CSV（需有 Date、From、To 欄）。');
    return lines.filter(r=>r.some(v=>v!=='')).map(r=>{
      if(r.length!==header.length)throw Error('CSV 欄位數不一致。');
      const row=normalize(Object.fromEntries(header.map((h,i)=>[h,r[i]])));
      if(!validDate(row.Date)||!airportCode(row.From)||!airportCode(row.To))throw Error('CSV 有無法確認的日期或機場代碼，未匯入。');
      return row;
    });
  }
  function readState(storage){
    const raw=storage.getItem(KEY);
    if(!raw)return {year:'',records:[],history:[]};
    const s=JSON.parse(raw);
    if(!Array.isArray(s.records)||!Array.isArray(s.history))throw Error('日誌格式不符。');
    return {year:/^\d{4}$/.test(str(s.year))?s.year:'',records:s.records.map(x=>({id:String(x.id),row:normalize(x.row)})),history:s.history.map(normalize)};
  }
  const api={COLUMNS,KEY,dateFor,validDate,flightNumber,airportCode,normalize,keyOf,duplicates,validate,candidates,csvEncode,csvParse,readState};
  if(typeof module!=='undefined'&&module.exports)module.exports=api;
  if(!global.document)return;
  const doc=global.document, root=doc.querySelector('[data-scanner]');
  if(!root)return;
  let state={year:'',records:[],history:[]},storageOK=true,storageProblem=false;
  let enabled=false,queue=[],current=null,editId=null,editing=false;
  const make=(tag,text,cls)=>{const e=doc.createElement(tag);if(text!==undefined)e.textContent=text;if(cls)e.className=cls;return e;};
  const button=(text,handler,primary=false)=>{const b=make('button',text,primary?'button':'button ghost');b.type='button';b.addEventListener('click',handler);return b;};
  const mode=make('section',undefined,'diary-mode');
  const normalBtn=button('原有條碼解讀',()=>setMode(false));
  const diaryBtn=button('飛行日誌',()=>setMode(true),true);
  mode.append(normalBtn,diaryBtn);
  const panel=make('section',undefined,'scanner-panel diary-panel');panel.hidden=true;
  const title=make('div',undefined,'diary-title');
  const counter=make('span','','diary-counter');counter.setAttribute('aria-live','polite');
  title.append(make('h2','我的飛行日誌'),counter);
  const hint=make('p','只會在按下登錄時儲存已確認的航班資料。年份請自行確認，下一張沿用；相機影像及原始條碼不存入日誌。','scanner-hint');
  const status=make('p','','diary-status');status.setAttribute('role','status');
  const quick=make('div',undefined,'scanner-actions');
  const nextScan=()=>{const scan=root.querySelector('[data-live-start]')||root.querySelector('[data-photo]');scan?.scrollIntoView({block:'center'});scan?.click();};
  const scanBtn=button('掃描下一張',nextScan,true);
  const manualBtn=button('手動新增',()=>begin({row:blank(),day:null,compartment:''}));
  quick.append(scanBtn,manualBtn);
  if(!root.querySelector('[data-live-scanner]')){
    const liveLink=make('a','使用即時相機（測試版）','button ghost');liveLink.href='../live-boarding-scanner/?diary=1';quick.append(liveLink);
  }
  const form=make('form',undefined,'diary-form');form.hidden=true;
  const formTitle=make('h3','確認航班');const formHint=make('p','','scanner-hint');
  const fields=make('div',undefined,'diary-fields');
  const inputs={};
  const field=(parent,key,label,type='text',placeholder='')=>{
    const wrap=make('label',undefined,'diary-field');wrap.append(make('span',label));
    const inp=make('input');inp.type=type;inp.name=key;inp.placeholder=placeholder;inp.autocomplete='off';
    if(type==='text')inp.maxLength=180;
    wrap.append(inp);parent.append(wrap);inputs[key]=inp;return inp;
  };
  const yearInput=field(fields,'year','年份（下次沿用）','number','例如 2026');yearInput.min='1900';yearInput.max='2199';yearInput.step='1';yearInput.required=true;
  const dateInput=field(fields,'Date','航班日期','date');dateInput.required=true;
  field(fields,'Flight number','航班編號','text','CI54');
  field(fields,'Airline','航空公司代碼／名稱','text','CI');
  field(fields,'From','出發機場','text','TPE').required=true;
  field(fields,'To','抵達機場','text','AKL').required=true;
  field(fields,'Seat number','座位','text','32A');
  const optional=make('details',undefined,'diary-optional');optional.append(make('summary','其他欄位（有資料再填）'));
  const extra=make('div',undefined,'diary-fields');
  for(const [k,l,p] of [['Dep time','出發時間（當地）','HH:MM'],['Arr time','抵達時間（當地）','HH:MM'],['Duration','飛行時間','HH:MM'],['Aircraft','飛機型號','A359'],['Registration','飛機註冊編號',''],['Seat type','座位類型（FR24 代碼）',''],['Flight class','艙等（FR24 代碼）',''],['Flight reason','飛行原因（FR24 代碼）',''],['Note','備註','']])field(extra,k,l,'text',p);
  optional.append(extra);
  const formActions=make('div',undefined,'scanner-actions');
  const register=button('確認登錄',()=>{},true);register.type='submit';
  const registerNext=button('登錄並掃下一張',()=>save(true),true);
  const cancel=button('略過／取消',()=>{if(editing&& !global.confirm('放棄這筆尚未登錄的修改？'))return;finish(false);say('這筆未寫入日誌。');});
  formActions.append(register,registerNext,cancel);
  form.append(formTitle,formHint,fields,optional,formActions);
  const recordsArea=make('div',undefined,'diary-records');
  const list=make('div',undefined,'diary-list');
  const exportActions=make('div',undefined,'scanner-actions');
  const exportNew=button('匯出新增航班 CSV',()=>download(false),true);
  const exportAll=button('匯出完整紀錄 CSV',()=>download(true));
  const importBtn=button('匯入既有 FR24 CSV（選用）',()=>fileInput.click());
  const fileInput=make('input');fileInput.type='file';fileInput.accept='.csv,text/csv';fileInput.hidden=true;
  const clearBtn=button('移除本機新增紀錄',()=>{
    if(!state.records.length)return;
    if(!global.confirm('確定清除本機所有新增紀錄？請先匯出備份。這不會影響 FR24 帳戶。'))return;
    if(change(s=>{s.records=[];return s;})){render();say('本機新增紀錄已清除。');}
  });
  const removeHistory=button('移除已匯入的舊紀錄',()=>{
    if(!state.history.length)return;if(!global.confirm('移除本機的舊紀錄對照檔？新增紀錄不會被刪除。'))return;
    if(change(s=>{s.history=[];return s;})){render();say('已移除舊紀錄對照。');}
  });
  exportActions.append(exportNew,exportAll,importBtn,fileInput,clearBtn,removeHistory);
  recordsArea.append(make('h3','已登錄航班'),list,exportActions,make('p','資料保存在此裝置、此瀏覽器。清除網站資料、使用無痕模式或更換裝置可能遺失，請定期匯出備份。不會直接同步或登入 myFlightradar24。','scanner-hint'));
  panel.append(title,hint,quick,form,status,recordsArea);
  root.querySelector('.scanner-head')?.after(mode,panel);
  function say(message,error=false){status.textContent=message;status.classList.toggle('is-error',error);}
  function reload(){
    try{state=readState(global.localStorage);storageOK=true;storageProblem=false;}
    catch(e){storageOK=false;storageProblem=true;say('本機儲存無法讀取；請勿清除網站資料。現有資料未覆寫。',true);}
  }
  function change(fn){
    try{
      const previous=readState(global.localStorage);
      const updated=fn(previous);
      if(!updated)return false;
      global.localStorage.setItem(KEY,JSON.stringify(updated));state=updated;storageOK=true;storageProblem=false;return true;
    }catch(e){storageOK=false;storageProblem=true;say('無法儲存：'+e.message+'。本筆未登錄，請勿關閉頁面，先確認瀏覽器儲存權限。',true);return false;}
  }
  function render(){
    counter.textContent=state.records.length+' 筆新增'+(state.history.length?' · '+state.history.length+' 筆既有':'');
    list.replaceChildren();
    if(!state.records.length)list.append(make('p','尚無新增紀錄。','scanner-hint'));
    [...state.records].reverse().forEach(item=>{
      const r=item.row;const row=make('div',undefined,'diary-row');
      const body=make('div');body.append(make('strong',[(r['Flight number']||'未填航班'),r.From+' → '+r.To].join(' · ')),make('small',r.Date+(r['Seat number']?' · '+r['Seat number']:'')));
      const actions=make('div',undefined,'diary-row-actions');
      actions.append(button('編輯',()=>{
        if(current&&!global.confirm('放棄目前尚未登錄的修改？'))return;
        if(current&&!editing)queue.unshift(current);
        begin({row:normalize(r),day:null,compartment:''},item.id,true);
      }),button('刪除',()=>{
        if(!global.confirm('刪除這筆航班？'))return;
        if(change(s=>{s.records=s.records.filter(x=>x.id!==item.id);return s;})){
          if(editId===item.id)finish(false);render();say('已刪除一筆航班。');
        }
      }));
      row.append(body,actions);list.append(row);
    });
    exportNew.disabled=!state.records.length;exportAll.disabled=!state.records.length&&!state.history.length;clearBtn.disabled=!state.records.length;removeHistory.disabled=!state.history.length;
  }
  function setMode(active){
    if(active&&!enabled) global.countToolUse?.('diary_open');
    enabled=active;panel.hidden=!active;normalBtn.setAttribute('aria-pressed',String(!active));diaryBtn.setAttribute('aria-pressed',String(active));
    if(active){reload();render();if(!storageProblem)say(current?'請確認目前航班，再登錄。':'準備掃描。');}
  }
  function setOrdinal(){
    if(!current)return;
    if(current.day!==null&&current.day!==undefined){
      dateInput.value=dateFor(yearInput.value,current.day);
      formHint.textContent='條碼日期：第 '+current.day+' 天'+(dateInput.value?' · 已按所選年份換算':' · 請確認年份（第366天需閏年）')+(current.compartment?'；掃描艙等代碼 '+current.compartment:'')+'。請核對登機證。';
    }else if(dateInput.value&&/^\d{4}$/.test(yearInput.value)){
      const shifted=yearInput.value+dateInput.value.slice(4);dateInput.value=validDate(shifted)?shifted:'';
    }
  }
  yearInput.addEventListener('input',setOrdinal);
  dateInput.addEventListener('input',()=>{if(dateInput.value)yearInput.value=dateInput.value.slice(0,4);});
  function begin(candidate,id=null,force=false){
    if(current&&!force){queue.push(candidate);say('已排入待確認：'+(queue.length+1)+' 筆。');return;}
    current=candidate;editId=id;editing=!!id;form.hidden=false;
    for(const c of Object.keys(inputs))inputs[c].value=c==='year'?(candidate.row.Date?.slice(0,4)||state.year||''):candidate.row[c]||'';
    formTitle.textContent=(id?'編輯已登錄航班':'確認登錄')+(queue.length?' · 另有 '+queue.length+' 筆待確認':'');
    formHint.textContent=candidate.compartment?'掃描艙等代碼 '+candidate.compartment+'，未自動轉成 FR24 艙等。':'請核對後按登錄。';
    if(candidate.day!==null&&candidate.day!==undefined)setOrdinal();
    optional.open=false;
    register.textContent=id?'儲存修改':'確認登錄';
    registerNext.hidden=!!id||queue.length>0;
    scanBtn.disabled=true;manualBtn.disabled=true;
    form.scrollIntoView({block:'start',behavior:'smooth'});
  }
  function enqueue(items){
    for(const item of items){if(!current)begin(item);else queue.push(item);}
    if(current){formTitle.textContent=(editing?'編輯已登錄航班':'確認登錄')+(queue.length?' · 另有 '+queue.length+' 筆待確認':'');registerNext.hidden=editing||queue.length>0;}
    say('已帶入 '+items.length+' 個航段，請逐筆確認。');
  }
  function finish(scan){
    current=null;editId=null;editing=false;form.hidden=true;scanBtn.disabled=false;manualBtn.disabled=false;
    if(queue.length){begin(queue.shift());return;}
    if(scan)nextScan();else quick.scrollIntoView({block:'nearest'});
  }
  function save(scan){
    if(!current||!form.reportValidity())return;
    const row=normalize(current.row);
    for(const c of Object.keys(inputs))if(c!=='year')row[c]=str(inputs[c].value);
    row.From=upper(row.From);row.To=upper(row.To);row['Flight number']=flightNumber(row['Flight number']);row['Seat number']=upper(row['Seat number']);
    for(const c of ['Dep time','Arr time','Duration'])if(/^\d{2}:\d{2}$/.test(row[c]))row[c]+=':00';
    // Imported IDs are never reused after changing corresponding fields.
    for(const [id,c] of [['Dep_id','From'],['Arr_id','To'],['Airline_id','Airline'],['Aircraft_id','Aircraft']])if(row[c]!==current.row[c])row[id]='';
    const problem=validate(row);if(problem){say(problem,true);return;}
    if(row.Date.slice(0,4)!==str(yearInput.value)){say('年份與航班日期不一致，請確認。',true);return;}
    const id=editId||global.crypto?.randomUUID?.()||Date.now()+'-'+Math.random().toString(36).slice(2);
    let duplicate=false;
    const saved=change(s=>{
      if(editId&&!s.records.some(x=>x.id===editId))throw Error('這筆在另一頁已被刪除，請重新登錄。');
      duplicate=s.records.some(x=>x.id!==editId&&duplicates(x.row,row))||s.history.some(x=>duplicates(x,row));
      if(duplicate)return null;
      const pos=s.records.findIndex(x=>x.id===id);if(pos>=0)s.records[pos]={id,row};else s.records.push({id,row});
      s.year=row.Date.slice(0,4);return s;
    });
    if(!saved){if(duplicate)say('疑似重複：已有同日期、相同航線及相同或缺漏航班號的紀錄。請核對後取消本筆，或修正資料。',true);return;}
    render();say(editId?'已儲存修改。':'已登錄 '+row.Date+' '+row.From+' → '+row.To+'。');finish(scan);
  }
  form.addEventListener('submit',e=>{e.preventDefault();save(false);});
  function download(all){
    reload();render();if(storageProblem)return;
    let rows=state.records.map(x=>x.row).filter(r=>!state.history.some(x=>duplicates(x,r)));
    if(all)rows=[...state.history,...rows];
    if(!rows.length){say('沒有待匯出的航班。');return;}
    rows.sort((a,b)=>a.Date.localeCompare(b.Date)||str(a['Dep time']).localeCompare(str(b['Dep time'])));
    const url=URL.createObjectURL(new Blob([csvEncode(rows)],{type:'text/csv;charset=utf-8'}));
    const a=make('a');a.href=url;a.download='flightdiary_'+(all?'all_':'new_')+new Date().toISOString().slice(0,10)+'.csv';doc.body.append(a);a.click();global.countToolUse?.('diary_csv_export');a.remove();setTimeout(()=>URL.revokeObjectURL(url),3000);
    say('已建立 '+rows.length+' 筆航班的 CSV 下載；請在下載資料夾確認。');
  }
  fileInput.addEventListener('change',async()=>{
    const file=fileInput.files?.[0];fileInput.value='';if(!file)return;
    try{
      if(file.size>10*1024*1024)throw Error('檔案大於 10 MB。');
      const rows=csvParse(await file.text());
      if(!global.confirm('將 '+rows.length+' 筆既有記錄合併到本機對照？檔案不會上傳；現有新增紀錄不會被刪除。'))return;
      let count=0;
      if(change(s=>{const seen=new Set(s.history.map(keyOf));for(const r of rows)if(!seen.has(keyOf(r))){s.history.push(r);seen.add(keyOf(r));count++;}return s;})){
        render();say('已增加 '+count+' 筆舊紀錄對照；與舊紀錄重複的新增航班不會匯出。');
      }
    }catch(e){say('無法匯入：'+e.message,true);}
  });
  global.addEventListener('storage',e=>{if(e.key===KEY||e.key===null){reload();render();}});
  function offer(inspection,target){
    if(inspection?.decoded?.data?.legs?.length) global.countToolUse?.('boarding_scan');
    const items=candidates(inspection);if(!items.length)return;
    const b=button('帶入飛行日誌',()=>{setMode(true);enqueue(items);b.disabled=true;});
    const block=make('div',undefined,'scanner-actions diary-offer');block.append(b);target.append(block);
    if(enabled){enqueue(items);b.disabled=true;}
  }
  global.BoardingFlightDiary={offer};
  reload();render();setMode(new URLSearchParams(global.location.search).get('diary')==='1');
})(typeof window!=='undefined'?window:globalThis);
