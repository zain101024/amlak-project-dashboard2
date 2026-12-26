'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const {cents,money,day,parse,ledger,reconcile,budgets,csv}=require('../core');
const file=n=>fs.readFileSync(path.join(__dirname,'../examples',n+'.csv'),'utf8');
const h='date,reference,amount\n', record='2026-05-10,a1,54.22\n';
const p='project,budget,actual,committed\n';

test('Arabic, Persian and Latin numbers',()=>{
  for(const v of ['١٢٬٣٤٥٫٦٠','۱۲۳۴۵.۶','12,345.60']) assert.equal(cents(v),1234560);
});
test('Parentheses and signed refunds',()=>{
  assert.equal(cents('(١٫٢٥)'),-125);
  assert.equal(cents('−20.12'),-2012);
  assert.equal(money(-5),'-0.05');
});
test('Round trips in the safe integer range',()=>{
  for(const n of [0,23,-100,Number.MAX_SAFE_INTEGER,Number.MIN_SAFE_INTEGER]) assert.equal(cents(money(n)),n);
});
test('No rounding, malformed grouping, exponential notation or blank amounts',()=>{
  for(const x of ['','1.005','2,40','1e3','--1','1.','99999999999999999']) assert.throws(()=>cents(x));
});
test('Calendar validation',()=>{
  assert.equal(day('٢٠٢٤-٠٢-٢٩'),'2024-02-29');
  assert.throws(()=>day('2025-02-29'));
  assert.throws(()=>day('1/2/2026'));
});
test('CSV quoting, multiline values and BOM',()=>{
  assert.deepEqual(parse('\uFEFFa,b\r\n"foo, ""bar""","one\ntwo"'),[['a','b'],['foo, "bar"','one\ntwo']]);
});
test('Arabic headers and alternate separators',()=>{
  for(const d of ['\t',';','،']) assert.equal(ledger(['المبلغ','المرجع','التاريخ'].join(d)+'\n'+['٢٥','X','2025-09-20'].join(d))[0].amount,2500);
});
test('Reject truncated, misaligned, oversized or ambiguous input',()=>{
  for(const raw of ['','a\n"q','date,date,amount,ref','date,foo,amount',h+'a,b',h+record.repeat(10001)]) assert.throws(()=>ledger(raw));
});
test('The examples leave three duplicate lines for review',()=>{
  const r=reconcile(file('bank'),file('books'));
  assert.equal(r.matched,3);assert.equal(r.delta,-200500);
  assert.equal(r.records.filter(x=>x.status==='review').length,3);
  assert.equal(r.records.filter(x=>x.status==='bookOnly').length,1);
  assert.equal(r.records.filter(x=>x.status==='bankOnly').length,1);
});
test('Arabic reference digits match regardless of letter case',()=>{
  assert.equal(reconcile(h+record,h+record.replace('a1','A١')).matched,1);
});
test('Missing references are never auto-matched',()=>{
  const empty=h+record.replace('a1','');
  assert.deepEqual(reconcile(empty,empty).records.map(x=>x.status),['review','review']);
});
test('A different date or direction breaks a match',()=>{
  for(const other of [record.replace('05-10','05-12'),record.replace('54','-54')])
    assert.equal(reconcile(h+record,h+other).matched,0);
});
test('No duplicates consumed when both files repeat the same line',()=>{
  const x=h+record+record;
  assert.equal(reconcile(x,x).matched,0);assert.equal(reconcile(x,x).records.length,4);
});
test('Reconciled output retains all source row references',()=>{
  const x=reconcile(file('bank'),file('books')).records;
  assert.deepEqual(x.map(r=>r.bankRow).filter(Boolean).sort(),[2,3,4,5,6,7]);
  assert.deepEqual(x.map(r=>r.bookRow).filter(Boolean).sort(),[2,3,4,5,6]);
});
test('Accounting totals reject overflow',()=>{
  assert.throws(()=>budgets(p+'a,90071992547409.91,0,0\nb,0.01,0,0'));
});
test('Committed cost affects remaining funds',()=>{
  const r=budgets(file('projects'));
  assert.equal(r.over,1);assert.equal(r.remaining,8620000);
  assert.equal(r.projects[1].remaining,-300000);
});
test('Zero budget stays measurable',()=>assert.equal(budgets(p+'a,0,0,1').over,1));
test('Do not double-count repeated or invalid projects',()=>{
  for(const row of ['x,-1,1,1','x,1,1,1\nX,1,1,1',',0,0,0']) assert.throws(()=>budgets(p+row));
});
test('Export protects formula-like text and preserves negative amounts',()=>{
  assert.deepEqual(parse(csv([['name','amount'],[' =7','-1.22'],['@test','2.00']])),
    [['name','amount'],["' =7",'-1.22'],["'@test",'2.00']]);
});
