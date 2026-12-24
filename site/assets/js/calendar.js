/* Happy Earth calendar. Dates displayed in Taiwan standard time; no network or persistence. */
(function (root) {
  'use strict';
  const MIN = '1901-01-01', MAX = '2099-12-31';
  const QUARTERS = ['新月（朔）', '上弦月', '滿月（望）', '下弦月'];
  const SHORT = ['朔', '上弦', '望', '下弦'];
  const WEEK = '日一二三四五六';
  // Only convert the known almanac vocabulary; preserve the source rule set.
  const pairs='闰閏 节節 开開 纳納 殓殮 坟墳 动動 种種 桥橋 迁遷 扫掃 门門 户戶 买買 卖賣 签簽 约約 会會 亲親 财財 礼禮 结結 订訂 针針 织織 补補 仓倉 库庫 养養 鱼魚 渔漁 猎獵 网網 酝醞 酿釀 谢謝 树樹 饰飾 墙牆 头頭 发髮 时時 龙龍 马馬 鸡雞 猪豬 阳陽 阴陰 东東 冲沖 劳勞 务務 习習 艺藝 斋齋 归歸 宁寧 进進 见見 贵貴 问問 烧燒 炉爐 疗療 药藥 损損 坏壞 馀餘 余餘 复復 盖蓋 楼樓 础礎 厂廠 竖豎 经經 络絡 启啟 钻鑽 断斷 蚁蟻 绘繪 齐齊 庙廟 灶灶 帐帳 寿壽 厕廁 筑築 车車 产產 货貨 机機 铸鑄 学學 医醫 词詞 讼訟 诸諸 丧喪 无無 惊驚 蛰蟄 满滿 谷穀 处處 腊臘';
  const map=Object.fromEntries(pairs.split(' ').map(pair=>[pair[0],pair[1]]));
  const zh = s => String(s ?? '').replace(/[\u3400-\u9fff]/g, c => map[c] || c);
  const pad = n => String(n).padStart(2,'0');
  const ymd = (y,m,d) => y+'-'+pad(m)+'-'+pad(d);
  function taiwanDate(date) {
    const parts = new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Taipei',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(date);
    const p = Object.fromEntries(parts.map(p=>[p.type,p.value]));
    return p.year+'-'+p.month+'-'+p.day;
  }
  const TW_FMT = new Intl.DateTimeFormat('zh-TW',{timeZone:'Asia/Taipei',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'});
  function valid(iso) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)||iso<MIN||iso>MAX) return false;
    const dt=new Date(iso+'T00:00:00Z');
    return !isNaN(dt)&&dt.toISOString().slice(0,10)===iso;
  }
  const noon = iso => new Date(iso+'T12:00:00+08:00');
  const start = iso => new Date(iso+'T00:00:00+08:00');
  function getLunar(iso,Solar) {
    const [y,m,d]=iso.split('-').map(Number);
    return Solar.fromYmdHms(y,m,d,12,0,0).getLunar();
  }
  function trend(angle) {
    const spring=Math.min(angle,Math.abs(180-angle),360-angle);
    const neap=Math.min(Math.abs(90-angle),Math.abs(270-angle));
    if (spring<=22.5) return '接近大潮：天文潮差偏大趨勢';
    if (neap<=22.5) return '接近小潮：天文潮差偏小趨勢';
    return spring<neap ? '過渡期：較接近大潮一側' : '過渡期：較接近小潮一側';
  }
  function moonName(angle) {
    const names=['接近新月','眉月（漸盈）','接近上弦','盈凸月','接近滿月','虧凸月','接近下弦','殘月（漸虧）'];
    return names[Math.round(angle/45)%8];
  }
  function quartersAfter(date,A,count=4) {
    const out=[];let q=A.SearchMoonQuarter(date);
    for(let i=0;i<count;i++){out.push(q);q=A.NextMoonQuarter(q);}
    return out;
  }
  function eventsForMonth(y,m,A) {
    const first=ymd(y,m,1);
    const next=new Date(Date.UTC(y,m,1)).toISOString().slice(0,10);
    let q=A.SearchMoonQuarter(start(first));const result={};
    for(let i=0;i<6;i++){
      const day=taiwanDate(q.time.date);
      if(day>=next)break;
      if(day>=first)result[day]=q.quarter;
      q=A.NextMoonQuarter(q);
    }
    return result;
  }
  function daily(iso,Solar,A) {
    if(!valid(iso))throw new Error('不支援此日期');
    const l=getLunar(iso,Solar);const d=noon(iso);
    const angle=A.MoonPhase(d);
    const events=eventsForMonth(...iso.split('-').slice(0,2).map(Number),A);
    const next=l.getNextJieQi();
    const holidays={'1-1':'春節','1-15':'元宵節','5-5':'端午節','7-7':'七夕','7-15':'中元節','8-15':'中秋節','9-9':'重陽節','12-8':'臘八節'};
    let festival=l.getMonth()>0 ? holidays[l.getMonth()+'-'+l.getDay()]||'' : '';
    const following=l.next(1);
    if(l.getMonth()===12&&following.getMonth()===1&&following.getDay()===1)festival='除夕';
    const rawLunar=zh(l.getMonthInChinese());const mon=rawLunar.replace('冬','十一').replace('腊','十二').replace('臘','十二');
    return {iso,lunar:'農曆 '+mon+'月'+zh(l.getDayInChinese()),ganzhi:zh(l.getYearInGanZhi()+'年（'+l.getYearShengXiao()+'） · '+l.getMonthInGanZhi()+'月 · '+l.getDayInGanZhi()+'日'),festival,term:zh(l.getJieQi())||'無',nextTerm:zh(next.getName())+' '+next.getSolar().toYmdHms().slice(0,16),chong:zh('沖'+l.getDayChongDesc()+' · 煞'+l.getDaySha()),yi:l.getDayYi().map(zh),ji:l.getDayJi().map(zh),angle,illumination:A.Illumination(A.Body.Moon,d).phase_fraction,moon:events[iso]!==undefined ? QUARTERS[events[iso]]+'（當日發生）' : moonName(angle),trend:trend(angle),quarters:quartersAfter(start(iso),A)};
  }
  function drawMoon(canvas,angle){
    const ctx=canvas.getContext('2d');if(!ctx)return;
    const r=canvas.width*.435,c=canvas.width/2;ctx.clearRect(0,0,canvas.width,canvas.height);
    ctx.fillStyle='#31434e';ctx.beginPath();ctx.arc(c,c,r,0,2*Math.PI);ctx.fill();
    const wax=angle<=180, k=Math.cos(angle*Math.PI/180), side=wax?1:-1;
    ctx.beginPath();
    for(let y=-r;y<=r;y+=.5){const x=Math.sqrt(Math.max(0,r*r-y*y));ctx.lineTo(c+side*x,c+y);}
    for(let y=r;y>=-r;y-=.5){const x=Math.sqrt(Math.max(0,r*r-y*y));ctx.lineTo(c+side*k*x,c+y);}
    ctx.closePath();ctx.fillStyle='#f5ecd1';ctx.fill();
  }
  function init(doc,Solar,A) {
    const $=id=>doc.getElementById(id);
    const input=$('selected-date');const today=taiwanDate(new Date());let chosen=valid(today)?today:'2026-01-01';
    const setText=(id,value)=>{$(id).textContent=value;};
    function render(){
      const [y,m,d]=chosen.split('-').map(Number);
      const data=daily(chosen,Solar,A);
      input.value=chosen;
      setText('month-title',y+' 年 '+m+' 月');
      const grid=$('month-grid');grid.replaceChildren();const first=new Date(Date.UTC(y,m-1,1)).getUTCDay();
      const days=new Date(Date.UTC(y,m,0)).getUTCDate();
      const events=eventsForMonth(y,m,A);
      for(let i=0;i<first;i++){const blank=doc.createElement('span');blank.setAttribute('aria-hidden','true');grid.append(blank);}
      for(let day=1;day<=days;day++){
        const iso=ymd(y,m,day),l=getLunar(iso,Solar);
        const button=doc.createElement('button');button.type='button';button.className='calendar-day';
        button.setAttribute('aria-pressed',String(iso===chosen));
        if(iso===today)button.setAttribute('aria-current','date');
        const num=doc.createElement('strong');num.textContent=day;
        const detail=doc.createElement('small');detail.textContent=zh(l.getJieQi())||zh(l.getDay()===1?l.getMonthInChinese()+'月':l.getDayInChinese());
        button.append(num,detail);
        if(events[iso]!==undefined){const mark=doc.createElement('small');mark.className='phase-mark';mark.textContent=SHORT[events[iso]];button.append(mark);}
        button.setAttribute('aria-label',iso+' 農曆 '+zh(l.getMonthInChinese()+'月'+l.getDayInChinese())+(events[iso]!==undefined?' '+QUARTERS[events[iso]]:''));
        button.addEventListener('click',()=>{choose(iso);grid.querySelector('[aria-pressed=true]')?.focus();});grid.append(button);
      }
      $('prev').disabled=y===1901&&m===1;$('next').disabled=y===2099&&m===12;
      setText('solar-date',chosen+'　星期'+WEEK[noon(chosen).getUTCDay()]);
      setText('lunar-date',data.lunar);setText('ganzhi',data.ganzhi);setText('festival',data.festival);$('festival').hidden=!data.festival;
      setText('term',data.term);setText('next-term',data.nextTerm);setText('chong',data.chong);
      setText('yi',data.yi.join('、')||'無');setText('ji',data.ji.join('、')||'無');
      setText('moon-name',data.moon);setText('illumination','月面照亮 '+(100*data.illumination).toFixed(1)+'%');setText('elongation','日月黃經差 '+data.angle.toFixed(1)+'° · 臺灣 12:00');
      const extra=root.calendarDailyExtra?.[chosen]||'';
      setText('calendar-daily-extra',extra);$('calendar-daily-extra').hidden=!extra;
      setText('tide-trend',data.trend);drawMoon($('moon-picture'),data.angle);
      const qlist=$('moon-quarters');qlist.replaceChildren();
      for(const q of data.quarters){const item=doc.createElement('div'),dt=doc.createElement('dt'),dd=doc.createElement('dd');dt.textContent=QUARTERS[q.quarter];dd.textContent=TW_FMT.format(q.time.date);item.append(dt,dd);qlist.append(item);}
    }
    function choose(iso){if(!valid(iso)){input.value=chosen;return;}chosen=iso;render();}
    function changeMonth(delta){const [y,m,d]=chosen.split('-').map(Number);const dt=new Date(Date.UTC(y,m-1+delta,1));const ny=dt.getUTCFullYear(),nm=dt.getUTCMonth()+1;choose(ymd(ny,nm,Math.min(d,new Date(Date.UTC(ny,nm,0)).getUTCDate())));}
    input.addEventListener('change',()=>choose(input.value));$('today').addEventListener('click',()=>choose(today));
    $('prev').addEventListener('click',()=>changeMonth(-1));$('next').addEventListener('click',()=>changeMonth(1));
    render();
  }
  const api={daily,valid,trend,moonName,eventsForMonth,taiwanDate,quartersAfter};
  if(typeof module!=='undefined'&&module.exports)module.exports=api;
  if(root.document){
    try{init(root.document,root.Solar,root.Astronomy);}
    catch(err){const el=root.document.getElementById('calendar-error');el.hidden=false;el.textContent='日曆暫時無法計算，請重新整理；實際潮汐可直接查氣象署。';console.error(err);}
  }
})(typeof globalThis!=='undefined'?globalThis:this);
