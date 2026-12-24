import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
const require=createRequire(import.meta.url);
const F=require('../site/assets/js/currency.js');
const E=require('../site/assets/js/boarding-export.js');
const testRates={USD:1,TWD:32,NZD:1.75,AUD:1.5,EUR:.9,JPY:150,GBP:.8,CHF:.85};
const frankRows=Object.entries(testRates).filter(([c])=>c!=='USD').map(([quote,rate])=>({base:'USD',quote,rate,date:'2026-12-23'}));
const data=F.fromFrank(frankRows);
assert.equal(F.parseAmount('1,000.50'),1000.5);
assert.ok(Number.isNaN(F.parseAmount('1,5')));assert.ok(Number.isNaN(F.parseAmount('-1')));assert.equal(F.parseAmount(''),null);
assert.ok(Math.abs(F.convert(100,'NZD','TWD',testRates)-1828.57142857)<1e-5);
assert.ok(Math.abs(F.received([{code:'NZD',text:'50'},{code:'TWD',text:'640'}],'NZD',testRates)-85)<1e-9);
assert.equal(F.received([{code:'NZD',text:'bad'}],'NZD',testRates),null);
assert.equal(F.convert(100,'ZZZ','TWD',testRates),null);
assert.throws(()=>F.fromFrank(frankRows.filter(r=>r.quote!=='TWD')));
const requests=[];
const backup=await F.fetchRates(async (url,opt)=>{
 requests.push({url,opt});if(url.includes('frankfurter'))return {ok:false,status:503};
 return {ok:true,json:async()=>({result:'success',base_code:'USD',rates:testRates,time_last_update_unix:1798041600})};
});
assert.equal(backup.provider,'ExchangeRate-API');assert.equal(requests.length,2);
assert.ok(requests.every(r=>r.opt.credentials==='omit'&&!r.url.includes('amount')));
class Element {
 constructor(tag=''){this.tag=tag;this.children=[];this.attrs={};this.handlers={};this.value='';this.textContent='';this.hidden=false;this.className='';this.dataset={};this.style={};this.classList={toggle:(key,yes)=>{this.attrs[key]=yes;},contains:k=>this.className.split(' ').includes(k)};}
 append(...nodes){this.children.push(...nodes);}
 replaceChildren(...nodes){this.children=[...nodes];}
 setAttribute(k,v){this.attrs[k]=v;}
 addEventListener(k,cb){this.handlers[k]=cb;}
 focus(){} select(){} remove(){}
 querySelector(sel){return this.children.find(x=>sel.startsWith('.')?x.classList.contains(sel.slice(1)):x.tag===sel);}
 querySelectorAll(sel){return this.children.filter(x=>sel.startsWith('.')?x.classList.contains(sel.slice(1)):x.tag===sel);}
}
const elements=new Map();
const doc={body:new Element('body'),getElementById(id){if(!elements.has(id))elements.set(id,new Element());return elements.get(id);},createElement(tag){return new Element(tag);}};
const el=id=>doc.getElementById(id);
F.init(doc,async()=>({ok:true,json:async()=>frankRows}));
await new Promise(resolve=>setTimeout(resolve,0));
assert.equal(el('fx-status').textContent,'參考匯率已更新');
assert.equal(el('fx-rows').children.length,6);
const row=code=>el('fx-rows').children.find(r=>r.children[1].attrs['aria-label'].startsWith(code+' '));
assert.equal(row('TWD').children[1].value,'1,828.57');
assert.equal(row('USD').children[1].value,'57.14');
const cad=row('NZD').children[1];cad.value='100';cad.handlers.input();
const payRows=el('fx-payments').children;
payRows[0].children[1].value='50';payRows[0].children[1].handlers.input();
payRows[1].children[1].value='640';payRows[1].children[1].handlers.input();
assert.equal(el('fx-balance').textContent,'NZD 15.00');
payRows[1].children[1].value='3200';payRows[1].children[1].handlers.input();
assert.equal(el('fx-balance-label').textContent,'多付／應找');
el('fx-add').handlers.click();assert.equal(el('fx-rows').children.length,7);
el('fx-reset').handlers.click();assert.equal(el('fx-rows').children.length,6);
el('fx-clear').handlers.click();assert.equal(row('NZD').children[1].value,'');
let clipboard='',shareData=null;
const navigator={clipboard:{writeText:async text=>{clipboard=text;}},share:async data=>{shareData=data;}};
const text='航空條碼｜測試\n旅客姓名：TEST/USER\n航班號碼：123';
const exportBox=E.createActions(doc,navigator,text);
await exportBox.children[0].children[0].handlers.click();assert.equal(clipboard,text);
await exportBox.children[0].children[1].handlers.click();assert.equal(shareData.text,text);
const fallback=E.createActions(doc,{clipboard:navigator.clipboard},'fallback');
await fallback.children[0].children[1].handlers.click();assert.equal(clipboard,'fallback');
const cancel=E.createActions(doc,{clipboard:navigator.clipboard,share:async()=>{const e=new Error();e.name='AbortError';throw e;}},'not sent');
await cancel.children[0].children[1].handlers.click();assert.equal(clipboard,'fallback');assert.equal(cancel.children[1].textContent,'已取消分享。');
const card=new Element('article'),dl=new Element('dl');dl.className='scanner-fields';
const field=new Element('div');field.className='scanner-field';
const dt=new Element('dt');dt.textContent='旅客姓名 / Passenger Name';
const value=new Element('span');value.className='scanner-source-value';value.textContent='TEST/USER';
field.append(dt,value);dl.append(field);card.append(dl);
const exported=E.readableCard(card,'登機證','PDF417');
assert.ok(exported.includes('旅客姓名：TEST/USER'));assert.ok(!exported.includes('完整條碼原文'));
assert.ok(E.readableCard(card,'未解析','QR','TEST RAW').endsWith('TEST RAW'));
console.log('PASS multi-currency cross-rate conversion, mixed payments, backup/error checks, editable rows, copy/share/cancel, decoded text export');

// Two independent locks; reference refresh must not change the frozen snapshot.
const map2=new Map();
const doc2={body:new Element('body'),getElementById(id){if(!map2.has(id))map2.set(id,new Element());return map2.get(id);},createElement(tag){return new Element(tag);}};
const el2=id=>doc2.getElementById(id);
let currentRows=frankRows,stored=null;
const storage={getItem:()=>stored,setItem:(k,v)=>{assert.equal(k,'happy-earth-fx-settings-v1');stored=v;},removeItem:()=>{stored=null;}};
F.init(doc2,async()=>({ok:true,json:async()=>currentRows}),storage);
await new Promise(resolve=>setTimeout(resolve,0));
const row2=code=>el2('fx-rows').children.find(r=>r.children[1].attrs['aria-label'].startsWith(code+' ')).children[1];
el2('fx-base-lock').checked=true;el2('fx-base-lock').handlers.change();
assert.equal(row2('NZD').readOnly,false);assert.equal(row2('TWD').readOnly,true);
row2('TWD').value='900';row2('TWD').handlers.input();
assert.equal(row2('NZD').value,'100');assert.equal(row2('TWD').value,'1,828.57');
el2('fx-base-select').value='AUD';el2('fx-base-select').handlers.change();
assert.equal(row2('AUD').readOnly,false);assert.equal(row2('NZD').readOnly,true);
el2('fx-base-select').value='NZD';el2('fx-base-select').handlers.change();
row2('NZD').value='100';row2('NZD').handlers.input();
el2('fx-custom-lock').checked=true;el2('fx-custom-lock').handlers.change();
const manual=code=>el2('fx-manual-rates').children.find(r=>r.children[1].id==='fx-custom-'+code).children[1];
manual('TWD').value='18';manual('TWD').handlers.input();
assert.equal(row2('TWD').value,'1,800.00');
const frozenAud=row2('AUD').value;
const pays=el2('fx-payments').children;pays[0].children[1].value='50';pays[0].children[1].handlers.input();pays[1].children[1].value='800';pays[1].children[1].handlers.input();
assert.equal(el2('fx-balance').textContent,'NZD 5.56');
manual('TWD').value='0';manual('TWD').handlers.input();
assert.equal(row2('TWD').value,'');assert.equal(el2('fx-balance').textContent,'—');
manual('TWD').value='18';manual('TWD').handlers.input();
currentRows=frankRows.map(row=>row.quote==='AUD'?{...row,rate:1.6}:row);
await el2('fx-refresh').handlers.click();
assert.equal(row2('AUD').value,frozenAud);assert.equal(row2('TWD').value,'1,800.00');
el2('fx-refresh-snapshot').handlers.click();
assert.notEqual(row2('AUD').value,frozenAud);assert.equal(row2('TWD').value,'1,800.00');
el2('fx-remember').checked=true;el2('fx-remember').handlers.change();
const prefs=JSON.parse(stored);
assert.equal(prefs.baseLocked,true);assert.equal(prefs.customOn,true);assert.equal(prefs.sets.NZD.TWD,'18');
assert.ok(!('raw'in prefs)&&!('payments'in prefs));
const map3=new Map(),doc3={body:new Element('body'),getElementById(id){if(!map3.has(id))map3.set(id,new Element());return map3.get(id);},createElement(tag){return new Element(tag);}};
F.init(doc3,async()=>({ok:true,json:async()=>currentRows}),storage);
await new Promise(resolve=>setTimeout(resolve,0));
const el3=id=>doc3.getElementById(id);
const row3=code=>el3('fx-rows').children.find(r=>r.children[1].attrs['aria-label'].startsWith(code+' ')).children[1];
assert.equal(row3('TWD').value,'1,800.00');assert.equal(row3('TWD').readOnly,true);
assert.equal(el3('fx-payments').children[0].children[1].value,'');
el3('fx-remember').checked=false;el3('fx-remember').handlers.change();assert.equal(stored,null);
assert.deepEqual(F.lockedRates(null,'NZD',{TWD:'18',USD:'0'}),{NZD:1,TWD:18});
console.log('PASS fixed base, independent custom/frozen rates, refresh isolation, mixed-payment manual rate, opt-in settings without amounts, clearing memory');

// Safe expressions, live conversion, calculator buttons and percentage presets.
for(const [expr,result] of [['156×4',624],['156*4=',624],['1,200 + 30 × 2',1260],['(10+5)÷3',5],['10−2.5',7.5],['.5*2',1],['1/1000000000000',1e-12]])assert.equal(F.parseExpression(expr),result,expr);
for(const expr of ['156×','2/0','6-9','1,2+5','1 2','alert(1)','2**3','1e3+2','(2+3','1000000000000*2','3=4'])assert.ok(Number.isNaN(F.parseExpression(expr)),expr);
assert.equal(F.parseExpression(''),null);
assert.deepEqual(F.percentage(624,'fee',1.5),{primary:633.36,other:9.36});
assert.deepEqual(F.percentage(624,'reward',2),{primary:12.48,other:611.52});
assert.deepEqual(F.percentage(624,'deposit',15),{primary:93.6,other:530.4});
el3('fx-base-select').value='USD';el3('fx-base-select').handlers.change();
const usd=row3('USD');
usd.value='156×4';usd.handlers.input();
assert.equal(el3('fx-total').textContent,'應收金額：USD 624.00');
assert.equal(usd.attrs['aria-invalid'],'false');
const usdRow=el3('fx-rows').children.find(r=>r.children[1]===usd);
assert.equal(usdRow.children[3].hidden,false);
assert.equal(usdRow.children[3].children[1].textContent,'= 624.00');
usdRow.children[3].children[0].children[4].handlers.click();
assert.equal(usd.value,'624');
el3('fx-fee-15').handlers.click();assert.equal(usd.value,'633.36');
assert.equal(el3('fx-total').textContent,'應收金額：USD 633.36');
el3('fx-reward-2').handlers.click();assert.equal(usd.value,'12.48');
assert.ok(el3('fx-percent-result').textContent.includes('扣除回饋後 611.52'));
el3('fx-percent-other').handlers.click();assert.equal(usd.value,'611.52');
el3('fx-deposit-15').handlers.click();assert.equal(usd.value,'93.6');
el3('fx-percent-other').handlers.click();assert.equal(usd.value,'530.4');
el3('fx-calc-undo').handlers.click();assert.equal(usd.value,'624');
usd.value='156';usd.handlers.input();
usdRow.children[3].children[0].children[2].handlers.click();
assert.equal(usd.value,'156×');
assert.equal(el3('fx-total').textContent,'應收金額：USD —');
usd.value+='4';usd.handlers.input();
assert.equal(el3('fx-total').textContent,'應收金額：USD 624.00');
usd.handlers.keydown({key:'Enter',preventDefault(){}});
assert.equal(usd.value,'624');
usd.value='1/0';usd.handlers.input();assert.equal(el3('fx-fee-15').disabled,true);
assert.equal(row3('TWD').value,'');
assert.equal(el3('fx-total').textContent,'應收金額：USD —');
console.log('PASS bounded expressions, active-row arithmetic controls, live cross-rate and payment totals, fee/reward/deposit, compare/undo, invalid input');
