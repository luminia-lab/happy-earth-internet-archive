import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
const require=createRequire(import.meta.url);
const {Solar}=require('../site/assets/vendor/calendar/lunar.js');
const A=require('../site/assets/vendor/calendar/astronomy.js');
const C=require('../site/assets/js/calendar.js');
for (const [day,lunar,festival] of [
 ['2024-02-10','農曆 正月初一','春節'],
 ['2024-09-17','農曆 八月十五','中秋節'],
 ['2025-07-25','農曆 閏六月初一',''],
 ['2026-12-24','農曆 十一月十六',''],
 ['2026-02-16','農曆 十二月廿九','除夕'],
]) {
 const d=C.daily(day,Solar,A);assert.equal(d.lunar,lunar);assert.equal(d.festival,festival);
 assert.ok(d.illumination>=0&&d.illumination<=1);assert.equal(d.quarters.length,4);
 assert.ok(d.yi.length&&d.ji.length);
}
assert.equal(C.valid('2024-02-29'),true);assert.equal(C.valid('2023-02-29'),false);assert.equal(C.valid('1900-12-31'),false);assert.equal(C.valid('2100-01-01'),false);
for(const day of ['1901-01-01','2099-12-31'])assert.ok(C.daily(day,Solar,A).lunar);
assert.match(C.trend(0),/大潮/);assert.match(C.trend(180),/大潮/);assert.match(C.trend(90),/小潮/);assert.match(C.trend(270),/小潮/);
assert.equal(C.taiwanDate(new Date('2026-12-30T19:00:00Z')),'2026-12-31');
// Independently tabulated USNO UTC phase times (minute resolution); tolerance 2 min.
const expected=[
 [0,'2026-12-09T00:52:00Z'],[1,'2026-12-17T05:42:00Z'],
 [2,'2026-12-24T01:28:00Z'],[3,'2026-12-30T18:59:00Z']
];
const quarters=C.quartersAfter(new Date('2026-12-02T00:00:00Z'),A);
for(let i=0;i<4;i++){
 assert.equal(quarters[i].quarter,expected[i][0]);
 assert.ok(Math.abs(quarters[i].time.date-Date.parse(expected[i][1]))<120000);
}
const ev=C.eventsForMonth(2026,12,A);assert.equal(ev['2026-12-24'],2);assert.equal(ev['2026-12-31'],3);
console.log('PASS lunar dates, leap month, dates/limits, Taiwan midnight, traditional almanac data, tide tendency, USNO phase comparison');

// Exercise the exact browser bundles as classic scripts, including date and month controls.
const {readFileSync}=await import('node:fs');
const {createContext,runInContext}=await import('node:vm');
class Element {
 constructor(tag=''){this.tag=tag;this.children=[];this.attrs={};this.handlers={};this.value='';this.textContent='';this.hidden=true;}
 append(...nodes){this.children.push(...nodes);}
 replaceChildren(){this.children=[];}
 setAttribute(k,v){this.attrs[k]=v;}
 addEventListener(k,cb){this.handlers[k]=cb;}
 querySelector(s){return this.children.find(n=>n.attrs['aria-pressed']==='true');}
 focus(){}
 getContext(){return null;}
}
const elements=new Map();
const document={getElementById(id){if(!elements.has(id))elements.set(id,new Element());return elements.get(id);},createElement(tag){return new Element(tag);}};
const context=createContext({document,console,Intl,Date,Math});
for(const p of ['../site/assets/vendor/calendar/lunar.js','../site/assets/vendor/calendar/astronomy.js','../site/assets/data/calendar-daily.js','../site/assets/js/calendar.js']){
 runInContext(readFileSync(new URL(p,import.meta.url),'utf8'),context,{filename:p});
}
const el=id=>document.getElementById(id);
assert.equal(el('calendar-error').hidden,true);
el('selected-date').value='2026-12-24';el('selected-date').handlers.change();
assert.match(el('lunar-date').textContent,/十一月十六/);assert.match(el('moon-name').textContent,/滿月/);
assert.equal(el('month-grid').children.filter(x=>x.tag==='button').length,31);
el('next').handlers.click();assert.match(el('month-title').textContent,/2027 年 1 月/);
el('prev').handlers.click();assert.match(el('month-title').textContent,/2026 年 12 月/);
const firstButton=el('month-grid').children.find(e=>e.tag==='button');firstButton.handlers.click();
assert.equal(el('selected-date').value,'2026-12-01');
assert.equal(el('moon-quarters').children.length,4);
console.log('PASS browser-global script execution and date/month interactions (DOM simulation)');

const extraMap=context.calendarDailyExtra;
assert.equal(Object.keys(extraMap).length,36160);
let date=new Date('1952-01-01T00:00:00Z');let dual=0;
for(const [iso,value] of Object.entries(extraMap)){
 assert.equal(iso,date.toISOString().slice(0,10));
 assert.match(value,/^[+−]\d+\.\d{3}(?: ／ [+−]\d+\.\d{3})?$/u);
 if(value.includes(' ／ '))dual++;
 date.setUTCDate(date.getUTCDate()+1);
}
assert.equal(date.toISOString().slice(0,10),'2051-01-01');
assert.equal(dual,65);
for(const [day,value] of [
 ['1952-01-01','−4.285'],
 ['1951-12-31',''],
 ['1952-08-06','+0.755 ／ −0.375'],
 ['1950-06-15',''],
 ['2050-12-31','−2.404'],
 ['2051-01-01',''],
 ['2026-12-24',extraMap['2026-12-24']]
]){
 el('selected-date').value=day;el('selected-date').handlers.change();
 assert.equal(el('calendar-daily-extra').textContent,value);
 assert.equal(el('calendar-daily-extra').hidden,!value);
 assert.match(el('elongation').textContent,/日月黃經差/);
 assert.match(el('tide-trend').textContent,/大潮|小潮/);
}
console.log('PASS daily display range, exact sign/precision, dual display, and missing-value reset');
