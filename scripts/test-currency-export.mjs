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
