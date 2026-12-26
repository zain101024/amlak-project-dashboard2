'use strict';
const $ = id => document.getElementById(id);
const {money, budgets, reconcile, csv} = Amlak;
let en=false, mode='bank', result, demo=true, page=0, view=[], columns=[], version=0;
const t=(ar,eng)=>en?eng:ar;
const statusName = key=>({
  matched:t('مطابق','Matched'), bankOnly:t('البنك فقط','Bank only'), bookOnly:t('الدفاتر فقط','Books only'),
  review:t('للمراجعة','Review'), over:t('تجاوز','Over budget'), within:t('ضمن الميزانية','Within budget')
})[key];
const fmt=n=>money(n).replace(/\B(?=(\d{3})+\.)/g,',');
function el(tag, value, cls) {
  const node=document.createElement(tag);
  node.textContent=value;
  if (cls) node.className=cls;
  return node;
}
function labels(){
  const bank=mode==='bank';
  document.documentElement.lang=en?'en':'ar';
  document.documentElement.dir=en?'ltr':'rtl';
  const copy={
    lang:t('English','العربية'), local:t('معالجة محلية على جهازك','Files stay on this device'),
    bankTab:t('التسوية البنكية','Reconciliation'), projectTab:t('ميزانية المشاريع','Project budgets'),
    title:bank?t('مطابقة كشف البنك والدفاتر','Bank reconciliation'):t('مراقبة تكاليف المشاريع','Project cost control'),
    sub:bank?t('نطابق التاريخ والمرجع والمبلغ الموقّع، ونترك الحالات الملتبسة لمراجعتك.','We match date, reference and signed amount. Ambiguous rows stay open.'):
      t('المتاح يساوي الميزانية بعد خصم المصروف الفعلي والالتزامات غير المسددة.','Available funds equal budget less actual costs and outstanding commitments.'),
    export:t('تصدير النتائج CSV','Export results CSV'), demo:t('استعادة المثال','Reset sample'),
    inputTitle:t('استيراد ملفات CSV','Import CSV files'),bankLabel:t('كشف البنك','Bank statement'),
    bookLabel:t('دفتر الحسابات','Cash ledger'),projectLabel:t('تكاليف المشاريع','Project costs'),
    run:t('تحليل الملفات','Analyze files'),detail:t('التفاصيل','Details'),
    hint:(bank?t('الأعمدة المطلوبة هي التاريخ، المرجع، المبلغ. المصروف سالب في الملفين.','Columns are date, reference, amount. Outflows are negative on both sides.'):
      t('الأعمدة المطلوبة هي المشروع، الميزانية، الفعلي، الالتزامات. صف واحد لكل مشروع.','Columns are project, budget, actual, committed. One row per project.'))+
      '\n'+t('عملة واحدة لكل تحليل. ترميز UTF-8. الحد الأقصى ١٠ آلاف صف لكل ملف.','One currency per run. UTF-8. Up to 10,000 records per file.'),
    prev:t('السابق','Previous'),next:t('التالي','Next'),
    foot:t('لا تُرفع الملفات إلى خادم. راجع النتائج قبل اعتماد القيود. إعادة تحميل الصفحة تمسح الجلسة.','No server upload. Review before posting. Reload to clear this session.')
  };
  for (const k in copy) $(k).textContent=copy[k];
  $('search').placeholder=bank?t('ابحث بالمرجع','Find a reference'):t('اسم المشروع','Project name');
  $('search').setAttribute('aria-label',$('search').placeholder);
  $('filter').setAttribute('aria-label',t('حالة الصف','Row status'));
  $('bankTab').setAttribute('aria-pressed',String(bank));
  $('projectTab').setAttribute('aria-pressed',String(!bank));
  for (const k of ['bank','book','project']) $(k).parentElement.hidden=bank===(k==='project');
  const old=$('filter').value;
  $('filter').replaceChildren(new Option(t('كل الحالات','All statuses'),''));
  for (const key of bank?['matched','review','bankOnly','bookOnly']:['over','within'])
    $('filter').add(new Option(statusName(key),key));
  $('filter').value=old;
  show();
}
function show(){
  const b=mode==='bank', r=result;
  $('origin').textContent=r?(demo?t('عينة تجريبية','Sample data'):t('ملفاتك','Your files')):t('بانتظار التحليل','Awaiting analysis');
  $('origin').className=demo?'sample':'';
  $('metrics').replaceChildren();
  if(r) {
    const metrics=b?[[t('صافي حركة البنك','Net bank activity'),fmt(r.bankTotal)],[t('صافي حركة الدفاتر','Net ledger activity'),fmt(r.bookTotal)],[t('الفرق','Difference'),fmt(r.delta)],[t('مطابقات مؤكدة بالقواعد','Unique matches'),r.matched]]:
      [[t('إجمالي الميزانيات','Total budget'),fmt(r.budget)],[t('المصروف والالتزامات','Used & committed'),fmt(r.used)],[t('المتاح','Available'),fmt(r.remaining)],[t('مشاريع تجاوزت الميزانية','Over budget'),r.over]];
    for(const [label,value] of metrics){
      const card=el('article',''),num=el('b',value);
      num.dir='ltr';card.append(el('small',label),num);$('metrics').append(card);
    }
  }
  columns=b?[t('الحالة','Status'),t('المرجع','Reference'),t('التاريخ','Date'),t('المبلغ','Amount'),t('صف البنك','Bank row'),t('صف الدفتر','Book row')]:
    [t('الحالة','Status'),t('المشروع','Project'),t('الميزانية','Budget'),t('الفعلي','Actual'),t('الالتزامات','Committed'),t('المتاح','Remaining'),t('الاستخدام','Utilization')];
  const h=el('tr','');for (const name of columns) h.append(el('th',name));$('head').replaceChildren(h);
  update();
}
function update(){
  const q=Amlak.digits($('search').value).toLowerCase();
  const a=result?(mode==='bank'?result.records:result.projects.map(x=>({...x,status:x.remaining<0?'over':'within'}))):[];
  view=a.filter(x=>(!$('filter').value || x.status===$('filter').value) &&
    Amlak.digits(x.project??x.ref).toLowerCase().includes(q));
  page=0; paint();
}
function line(x){
  return mode==='bank'?[statusName(x.status),x.ref,x.date,money(x.amount),x.bankRow,x.bookRow]:
    [statusName(x.status),x.project,money(x.budget),money(x.actual),money(x.committed),money(x.remaining),
     x.budget?(100*x.used/x.budget).toFixed(1)+'%':'—'];
}
function paint(){
  $('data').replaceChildren();
  for (const x of view.slice(page*50,page*50+50)){
    const tr=el('tr','');
    line(x).forEach((v,i)=>{
      const td=el('td',''),value=el('bdi',v,i===0?'tag '+x.status:'');
      if (i>1) value.dir='ltr';
      td.append(value);
      if (i===6 && x.budget) {
        const bar=el('progress','');bar.max=x.budget;bar.value=x.used;bar.setAttribute('aria-label',v);td.append(bar);
      }
      tr.append(td);
    });
    $('data').append(tr);
  }
  $('count').textContent=view.length?(page*50+1)+'–'+Math.min(page*50+50,view.length)+' / '+view.length:t('لا توجد نتائج','No results');
  $('prev').disabled=page===0;$('next').disabled=(page+1)*50>=view.length;
  $('export').disabled=!view.length;
  document.querySelector('.scroll').scrollTop=0;
}
function reset(){
  version++;
  for (const k of ['bank','book','project','filter','search']) $(k).value='';
  $('error').textContent='';demo=true;
  result=mode==='bank'?reconcile(sample.bank,sample.book):budgets(sample.project);
  labels();
}
function clearResults(){
  version++; demo=false;result=null;$('error').textContent='';$('filter').value='';$('search').value='';show();
}
async function readFile(key) {
  const file=$(key).files[0];
  if (!file) throw Error(t('اختر جميع الملفات المطلوبة.','Choose all required files.'));
  if (file.size>4_000_000) throw Error(t('حجم الملف أكبر من ٤ ميجابايت.','File exceeds 4 MB.'));
  return new TextDecoder('utf-8',{fatal:true}).decode(await file.arrayBuffer());
}
$('run').onclick=async()=>{
  clearResults();const current=version;
  try {
    const data=mode==='bank'?await Promise.all(['bank','book'].map(readFile)): [await readFile('project')];
    if (version!==current) return;
    result=mode==='bank'?reconcile(...data):budgets(...data);show();
  }catch(e){if(current===version) $('error').textContent=e.message;}
};
$('export').onclick=()=>{
  const url=URL.createObjectURL(new Blob([csv([columns,...view.map(line)])],{type:'text/csv;charset=utf-8'}));
  const a=el('a','');a.href=url;a.download='amlak-'+mode+(demo?'-sample':'')+'.csv';a.click();
  setTimeout(()=>URL.revokeObjectURL(url),1000);
};
for(const k of ['bank','book','project']) $(k).onchange=clearResults;
$('lang').onclick=()=>{en=!en;labels();};
$('bankTab').onclick=()=>{if(mode!=='bank'){mode='bank';reset();}};
$('projectTab').onclick=()=>{if(mode!=='project'){mode='project';reset();}};
$('search').oninput=update;$('filter').onchange=update;
$('prev').onclick=()=>{page--;paint();};$('next').onclick=()=>{page++;paint();};$('demo').onclick=reset;
reset();
