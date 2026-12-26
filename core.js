/* Apache-2.0 | Amlak. Integer minor units, one currency per import. */
(function (root, build) {
  const api = build();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.Amlak = api;
})(globalThis, function () {
  'use strict';
  const fail = (message) => { throw new Error(message); };
  const digits = (s) => String(s).normalize('NFC')
    .replace(/[٠-٩۰-۹]/g, ch => String(ch.charCodeAt(0) & 15))
    .replace(/[\u061c\u200e\u200f]/g, '').trim();
  const safe = n => Number.isSafeInteger(n) ? n : fail('Amount too large / المبلغ أكبر من الحد المسموح');
  function cents(raw) {
    let s = digits(raw).replace(/٫/g, '.').replace(/٬/g, ',').replace(/−/g, '-');
    if (/^\([^()]+\)$/.test(s)) s = '-' + s.slice(1, -1);
    if (!/^[+-]?(?:\d+|\d{1,3}(?:,\d{3})+)(?:\.\d{1,2})?$/.test(s))
      fail('Invalid amount / مبلغ غير صالح');
    const [whole, part = ''] = s.replaceAll(',', '').replace(/^[+-]/,'').split('.');
    const n = safe(Number(whole + part.padEnd(2,'0')));
    return s.startsWith('-') && n ? -n : n;
  }
  function money(n) {
    const str = String(Math.abs(safe(n))).padStart(3,'0');
    return (n < 0 ? '-' : '') + str.slice(0,-2) + '.' + str.slice(-2);
  }
  function day(raw) {
    const s = digits(raw);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(s) || !Number.isFinite(Date.parse(s)) ||
        new Date(s).toISOString().slice(0,10) !== s) fail('Use YYYY-MM-DD / تاريخ غير صالح');
    return s;
  }
  // RFC-style escaped fields with comma, semicolon, Arabic comma or tab separators.
  function parse(text) {
    if (typeof text !== 'string' || text.length > 2_000_000) fail('CSV too large / الملف كبير');
    let source = text.replace(/^\uFEFF/, '').replace(/\r\n?/g,'\n');
    const sep = source.split('\n',1)[0].match(/[;,،\t]/)?.[0] || ',';
    const table = [];
    let cells = [], value = '', quoted = false, closed = false;
    for (let i = 0; i <= source.length; i++) {
      const c = i === source.length ? '\n' : source[i];
      if (quoted) {
        if (c !== '"') value += c;
        else if (source[i+1] === '"') { value += '"'; i++; }
        else { quoted = false; closed = true; }
      } else if (c === sep || c === '\n') {
        cells.push(value.trim()); value = ''; closed = false;
        if (c === '\n') {
          if (cells.length > 1 || cells[0]) table.push(cells);
          cells = [];
        }
      } else if (closed && !/\s/.test(c)) fail('Bad CSV quote / خطأ بعد علامة الاقتباس');
      else if (!closed && c === '"') {
        if (value.trim()) fail('Bad CSV quote / اقتباس داخل الحقل');
        value = ''; quoted = true;
      } else if (!closed) value += c;
      if (table.length > 10001 || cells.length > 50) fail('CSV limit / تجاوزت حد الصفوف أو الأعمدة');
    }
    if (quoted) fail('Unclosed CSV quote / اقتباس غير مكتمل');
    if (!table.length) fail('Empty CSV / الملف فارغ');
    return table;
  }
  const aliases = {
    date: ['التاريخ','تاريخ'], reference: ['المرجع','مرجع','ref'],
    amount: ['المبلغ','مبلغ'], project: ['المشروع','مشروع'],
    budget: ['الميزانية','الموازنة'], actual: ['الفعلي','المصروف'],
    committed: ['الالتزامات','التزامات']
  };
  function rows(text, fields, convert) {
    const [header,...data] = parse(text);
    const keys = header.map(x => x.trim().toLowerCase());
    const at = fields.map(k => {
      const matches = keys.map((x,i) => x===k || aliases[k].includes(x) ? i : -1).filter(i=>i>=0);
      if (matches.length !== 1) fail('Missing or duplicate column / عمود ناقص أو مكرر: '+k);
      return matches[0];
    });
    return data.map((row,i)=>{
      try {
        if (row.length !== keys.length) fail('Check column count / راجع عدد الأعمدة');
        return convert(...at.map(k=>row[k]),i+2);
      } catch (e) { fail('Row / صف '+(i+2)+' — '+e.message); }
    });
  }
  function ledger(text) {
    return rows(text,['date','reference','amount'],(date,ref,amount,row)=>({
      date:day(date), ref:digits(ref), amount:cents(amount), row
    }));
  }
  const total = (list,field) => list.reduce((sum,x)=>safe(sum+x[field]),0);
  // Match only a single line on each side. Keep ambiguous records for review.
  function reconcile(bankCSV,bookCSV) {
    const bank = ledger(bankCSV), book = ledger(bookCSV), groups = new Map();
    for (const [side,items] of [['bank',bank],['book',book]]) for (const x of items) {
      const k = JSON.stringify([x.date,x.ref.toUpperCase(),x.amount]);
      if (!groups.has(k)) groups.set(k,{bank:[],book:[]});
      groups.get(k)[side].push(x);
    }
    const records = [];
    for (const pair of groups.values()) {
      const b=pair.bank, l=pair.book;
      if (b.length===1 && l.length===1 && b[0].ref) {
        records.push({...b[0],status:'matched',bankRow:b[0].row,bookRow:l[0].row});
      } else {
        const review = b.length>1 || l.length>1;
        for (const x of b) records.push({...x,status:review || !x.ref ? 'review':'bankOnly',bankRow:x.row,bookRow:''});
        for (const x of l) records.push({...x,status:review || !x.ref ? 'review':'bookOnly',bankRow:'',bookRow:x.row});
      }
    }
    const bankTotal=total(bank,'amount'), bookTotal=total(book,'amount');
    return {bankTotal,bookTotal,delta:safe(bankTotal-bookTotal),records,
      matched:records.filter(x=>x.status==='matched').length};
  }
  function budgets(text) {
    const seen = new Set();
    const projects=rows(text,['project','budget','actual','committed'],(project,b,a,c)=>{
      const key=digits(project).toUpperCase();
      if (!key || seen.has(key)) fail('Missing or duplicate project / مشروع فارغ أو مكرر');
      seen.add(key);
      const [budget,actual,committed]=[b,a,c].map(cents);
      if (Math.min(budget,actual,committed)<0) fail('Negative project amount / استخدم مبالغ موجبة أو صفر');
      const used=safe(actual+committed);
      return {project,budget,actual,committed,used,remaining:safe(budget-used)};
    });
    const budget=total(projects,'budget'), used=total(projects,'used');
    return {projects,budget,used,remaining:safe(budget-used),over:projects.filter(x=>x.remaining<0).length};
  }
  function csv(data) {
    return '\uFEFF'+data.map(line=>line.map(x=>{
      let s=String(x);
      if (/^[\s\u0000-\u001f\uFEFF]*[=+@-]/.test(s) && !/^-\d+\.\d{2}$/.test(s)) s="'"+s;
      return '"'+s.replaceAll('"','""')+'"';
    }).join(',')).join('\r\n')+'\r\n';
  }
  return {digits,cents,money,day,parse,ledger,reconcile,budgets,csv};
});
