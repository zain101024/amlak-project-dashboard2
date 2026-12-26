'use strict';
// A small DOM harness for UI state transitions, without a browser dependency.
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const read=name=>fs.readFileSync(path.join(__dirname,'..',name),'utf8');
class Element {
  value=''; textContent=''; children=[]; files=[]; parentElement={};
  setAttribute(k,v){this[k]=v;}
  append(...x){this.children.push(...x);}
  add(x){this.append(x);}
  replaceChildren(...x){this.children=x;}
  click(){this.onclick?.();}
}
function app() {
  const fields=Object.fromEntries([...read('index.html').matchAll(/id="([^"]+)"/g)].map(m=>[m[1],new Element()]));
  const document={getElementById:k=>fields[k],documentElement:{},querySelector:()=>new Element(),createElement:()=>new Element()};
  const context=vm.createContext({document,Option:Element,TextDecoder,Blob,URL,setTimeout:fn=>fn()});
  for (const f of ['core.js','sample.js','app.js']) vm.runInContext(read(f),context);
  return fields;
}
test('Filters, language toggle and project mode',()=>{
  const ui=app();
  assert.equal(ui.data.children.length,8);
  ui.filter.value='matched';ui.filter.onchange();
  assert.equal(ui.data.children.length,3);
  ui.search.value='١٠١';ui.search.oninput();
  assert.equal(ui.data.children.length,1);
  ui.lang.click();assert.equal(ui.title.textContent,'Bank reconciliation');
  ui.projectTab.click();assert.equal(ui.data.children.length,4);
  ui.filter.value='over';ui.filter.onchange();
  assert.equal(ui.data.children.length,1);
});
test('File import, export and removal of stale data on failed re-import',async()=>{
  const ui=app();
  for(const [k,name] of [['bank','bank'],['book','books']]){
    ui[k].files=[new Blob([read('examples/'+name+'.csv')])];ui[k].onchange();
  }
  await ui.run.onclick();
  assert.equal(ui.data.children.length,8);
  assert.equal(ui.export.disabled,false);
  ui.export.click();
  ui.book.files=[new Blob(['not a ledger'])];ui.book.onchange();
  await ui.run.onclick();assert.equal(ui.export.disabled,true);
  assert.ok(ui.error.textContent);assert.equal(ui.data.children.length,0);
});
