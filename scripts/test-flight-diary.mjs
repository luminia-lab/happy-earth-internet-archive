import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {readFileSync} from 'node:fs';
const require=createRequire(import.meta.url);
const d=require('../site/assets/js/boarding-flight-diary.js');
assert.equal(d.COLUMNS.length,19);
assert.equal(d.dateFor('2024',60),'2024-02-29');
assert.equal(d.dateFor('2026',60),'2026-03-01');
assert.equal(d.dateFor('2026',366),'');
assert.equal(d.dateFor('2024',366),'2024-12-31');
assert.equal(d.dateFor('',1),'');
assert.equal(d.validDate('2026-02-29'),false);
assert.equal(d.flightNumber('CI 0054'),'CI54');
assert.equal(d.flightNumber('D7 0102'),'D7102');
assert.equal(d.airportCode('Taipei / Taoyuan (TPE/RCTP)'),'TPE');
const inspection={kind:'boarding-pass',decoded:{data:{passengerName:'PRIVATE-NAME',legs:[
  {departureAirport:'TPE',arrivalAirport:'AKL',operatingCarrierDesignator:'NZ',flightNumber:'0080',seatNumber:'023A',operatingCarrierPNR:'SECRET',compartmentCode:'Y'},
  {departureAirport:'AKL',arrivalAirport:'CHC',operatingCarrierDesignator:'NZ',flightNumber:'0551',seatNumber:'012D'}]}},dateCodes:{flightDays:[324,325]}};
const c=d.candidates(inspection);
assert.equal(c.length,2);
assert.equal(c[0].row['Flight number'],'NZ80');assert.equal(c[0].row['Seat number'],'23A');
assert.equal(c[0].row.Date,'');assert.equal(c[0].day,324);
assert.equal(c[0].row['Flight class'],'');
assert.ok(!JSON.stringify(c).includes('PRIVATE-NAME')&&!JSON.stringify(c).includes('SECRET'));
assert.equal(d.candidates({...inspection,kind:'itinerary'}).length,0);
assert.equal(d.candidates({...inspection,kind:'partial'}).length,0);
const r=d.normalize({...c[0].row,Date:'2026-11-20',Note:'flight, "sample"'});
assert.equal(d.validate(r),'');
assert.ok(d.duplicates(r,{...r,From:'Taipei / Taoyuan (TPE/RCTP)','Flight number':'NZ0080'}));
assert.ok(!d.duplicates(r,{...r,'Flight number':'NZ81'}));
assert.ok(d.duplicates(r,{...r,'Flight number':''}));
assert.ok(d.validate({...r,Date:'2026-02-29'}));
assert.ok(d.validate({...r,To:'TPE'}));
assert.ok(d.validate({...r,'Arr time':'25:00'}));
assert.equal(d.csvEncode([r]).split('\r\n')[0],d.COLUMNS.join(','));
assert.deepEqual(d.csvParse(d.csvEncode([r])),[r]);
const fifty=Array.from({length:50},(_,i)=>({...r,Date:d.dateFor('2026',i+1)}));
assert.deepEqual(d.csvParse(d.csvEncode(fifty)),fifty);
assert.ok(d.csvEncode([{...r,Note:'=1+1'}]).includes("'=1+1"));
assert.throws(()=>d.csvParse('bad,headers\n1,2\n'));
assert.throws(()=>d.csvParse('Date,From,To\n2026-02-29,TPE,AKL\n'));
assert.throws(()=>d.csvParse('Date,From,To\n2026-01-01,TPE,"AKL'));
assert.deepEqual(d.readState({getItem:()=>null}),{year:'',records:[],history:[]});
assert.equal(d.readState({getItem:()=>JSON.stringify({year:'2026',records:fifty.map((row,i)=>({id:String(i),row})),history:[]})}).records.length,50);
for(const path of ['../site/tools/boarding-pass-scanner/index.html','../site/tools/live-boarding-scanner/index.html']){
  const html=readFileSync(new URL(path,import.meta.url),'utf8');
  assert.ok(html.includes('boarding-flight-diary.js'));
  assert.ok(html.includes('boarding-flight-diary.css'));
  assert.ok(html.includes('boarding-scanner.js?v=20261015-ordinal'));
  assert.ok(html.includes('boarding-export.js?v=20261224'));
}
console.log('Flight diary: date, 19-column CSV, 50-record roundtrip, BCBP minimization, deduplication and integration checks passed.');

// Exercise the actual page controller (no camera, network or private input).
const {runInNewContext}=await import('node:vm');
class El{
  constructor(tag){this.tagName=tag.toUpperCase();this.children=[];this.listeners={};this.value='';this.hidden=false;this.disabled=false;this.className='';this.attrs={};this.classList={toggle:()=>{}};}
  append(...els){this.children.push(...els);}
  after(...els){this.parent.children.splice(this.parent.children.indexOf(this)+1,0,...els);els.forEach(e=>e.parent=this.parent);}
  replaceChildren(...els){this.children=els;}
  setAttribute(k,v){this.attrs[k]=v;}
  addEventListener(name,fn){(this.listeners[name]??=[]).push(fn);}
  click(){if(!this.disabled){for(const fn of this.listeners.click||[])fn({preventDefault(){}});}}
  fire(name){for(const fn of this.listeners[name]||[])fn({preventDefault(){}});}
  reportValidity(){return true;}
  scrollIntoView(){}
  remove(){}
  descendants(){return this.children.flatMap(e=>[e,...e.descendants()]);}
  querySelector(s){return this.descendants().find(x=>s==='.scanner-head'?x.className==='scanner-head':false)||null;}
}
const main=new El('main'),head=new El('div');head.className='scanner-head';head.parent=main;main.append(head);
const storage=new Map();
const document={querySelector:()=>main,createElement:t=>new El(t),body:new El('body')};
const window={document,location:{search:'?diary=1'},localStorage:{getItem:k=>storage.get(k)||null,setItem:(k,v)=>storage.set(k,v)},
  addEventListener(){},confirm:()=>true,crypto:{randomUUID:()=>String(Math.random())}};
runInNewContext(readFileSync(new URL('../site/assets/js/boarding-flight-diary.js',import.meta.url),'utf8'),{window,URLSearchParams,Date,Math,JSON,Number,Error,Object,Set,String,Array,RegExp});
const find=(pred)=>main.descendants().find(pred);
const inp=k=>find(e=>e.name===k);
const form=find(e=>e.tagName==='FORM');
const sc=day=>({...inspection,decoded:{data:{...inspection.decoded.data,legs:[inspection.decoded.data.legs[0]]}},dateCodes:{flightDays:[day]}});
for(let day=1;day<=50;day++){
  window.BoardingFlightDiary.offer(sc(day),new El('div'));
  if(day===1){inp('year').value='2026';inp('year').fire('input');}
  assert.equal(inp('year').value,'2026');
  assert.equal(inp('Date').value,d.dateFor('2026',day));
  form.fire('submit');
  assert.equal(JSON.parse(storage.get(d.KEY)).records.length,day);
}
const persisted=JSON.parse(storage.get(d.KEY));
assert.equal(persisted.records.length,50);
assert.ok(!storage.get(d.KEY).includes('PRIVATE-NAME')&&!storage.get(d.KEY).includes('SECRET'));
window.BoardingFlightDiary.offer(sc(1),new El('div'));form.fire('submit');
assert.equal(JSON.parse(storage.get(d.KEY)).records.length,50);
assert.match(find(e=>e.className==='diary-status').textContent,/疑似重複/);
find(e=>e.tagName==='BUTTON'&&e.textContent==='略過／取消').click();
find(e=>e.tagName==='BUTTON'&&e.textContent==='編輯').click();
inp('Seat number').value='21B';form.fire('submit');
assert.equal(JSON.parse(storage.get(d.KEY)).records.at(-1).row['Seat number'],'21B');
assert.equal(JSON.parse(storage.get(d.KEY)).records.length,50);
console.log('Flight diary page controller: 50 confirmed scans, year reuse, duplicate rejection, edit, and private field exclusion passed.');
