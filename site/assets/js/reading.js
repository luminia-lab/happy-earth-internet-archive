(()=>{
'use strict';
const {id,base,page}=document.currentScript.dataset;
if(location.origin+location.pathname!==page && location.origin+location.pathname!==page+'index.html')return;
if(!page.startsWith(base)||window.__readingSetup)return;
window.__readingSetup=true;
const path=new URL(base).pathname, key='reading_'+id.slice(2), en=document.documentElement.lang.startsWith('en');
const get=()=>{try{return document.cookie.split('; ').find(x=>x.startsWith(key+'='))?.split('=')[1]}catch{return 'no'}};
const set=v=>{try{document.cookie=key+'='+v+'; Path='+path+'; Max-Age=15552000; SameSite=Lax; Secure'}catch{}};
const area=document.createElement('aside'),panel=document.createElement('div');
area.style.cssText='position:relative;z-index:10;margin:auto;max-width:48rem;padding:14px 16px 64px;font:14px/1.6 system-ui;text-align:center;color:inherit';
panel.style.cssText='background:#fff;color:#222;padding:12px;border:1px solid #888;border-radius:8px';
const button=(parent,label,action)=>{const el=document.createElement('button');el.type='button';el.style.cssText='display:inline-block;position:static;width:auto;margin:4px;padding:7px 12px;color:#222;background:#fff;border:1px solid #888;border-radius:6px;font:inherit;cursor:pointer';el.textContent=label;el.onclick=action;parent.append(el)};
button(area,en?'Analytics settings':'分析設定',()=>{panel.hidden=!panel.hidden});
area.append(panel);document.body.append(area);
panel.textContent=en?'Allow Google Analytics cookies to measure page visits, referral domains, approximate region, device, time in focus and scrolling? No advertising. You can decline or withdraw here at any time. Your choice is saved for six months. ':'是否允許 Google Analytics 使用 Cookie 統計瀏覽頁面、來源網域、概略地區、裝置、前景時間及捲動深度？不用於廣告。可隨時在此拒絕或撤回，選擇保存六個月。 ';
const link=document.createElement('a');link.href='https://policies.google.com/technologies/partner-sites';link.textContent=en?'How Google uses data':'Google 如何使用資料';link.style.color='#165187';link.rel='noreferrer';link.target='_blank';panel.append(link,document.createElement('br'));
let started=false,blocked=false;
function stop(){
 blocked=true;window['ga-disable-'+id]=true;set('no');panel.hidden=true;
 for(const name of document.cookie.split('; ').map(v=>v.split('=')[0]))if(name===key+'_ga'||name.startsWith(key+'_ga_'))document.cookie=name+'=; Path='+path+'; Max-Age=0; Secure';
}
button(panel,en?'Decline / withdraw':'拒絕或撤回',stop);
button(panel,en?'Allow':'允許',()=>{set('yes');panel.hidden=true;if(blocked)location.reload();else start()});
panel.hidden=!!get();if(get()==='yes')start();
function start(){
 if(started||blocked||navigator.globalPrivacyControl===true)return;
 started=true;
 window.dataLayer=window.dataLayer||[];
 function tag(){window.dataLayer.push(arguments)}
 tag('consent','default',{analytics_storage:'granted',ad_storage:'denied',ad_user_data:'denied',ad_personalization:'denied'});
 tag('js',new Date());
 let ref='';try{ref=new URL(document.referrer).origin+'/'}catch{}
 tag('config',id,{page_location:page,page_referrer:ref,page_title:new URL(page).pathname,cookie_domain:'none',cookie_path:path,cookie_prefix:key,cookie_expires:15552000,allow_google_signals:false,allow_ad_personalization_signals:false});
 const lib=document.createElement('script');lib.async=true;lib.referrerPolicy='no-referrer';lib.src='https://www.googletagmanager.com/gtag/js?id='+id;document.head.append(lib);
 const send=name=>{if(!blocked&&get()==='yes')tag('event',name,{send_to:id})};
 let elapsed=0,last=performance.now(),active=!document.hidden&&document.hasFocus();
 const times=[30,60,180],depth=[50,90];
 function tick(){const now=performance.now();if(active)elapsed+=Math.min(now-last,1500);last=now;active=!document.hidden&&document.hasFocus();while(elapsed>=times[0]*1000)send('focus_'+times.shift()+'s')}
 for(const type of ['focus','blur','visibilitychange','pageshow','pagehide'])window.addEventListener(type,tick,true);
 setInterval(tick,1000);
 window.addEventListener('scroll',()=>{if(document.hidden||scrollY<=0)return;const pct=100*(innerHeight+scrollY)/document.documentElement.scrollHeight;while(pct>=depth[0])send('depth_'+depth.shift())},{passive:true});
}
})();