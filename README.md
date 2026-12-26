# أملاك · Amlak

An interactive financial and project management dashboard designed to analyze business performance, monitor KPIs, and support data-driven decision-making.

**Arabic and English bank reconciliation and project budgets.** Run entirely offline, with no login, tracking, third-party scripts or build step. Includes an independent JavaScript module and a command-line interface.

## التشغيل السريع

نزّل المشروع من **Code → Download ZIP**، وفك الضغط ثم افتح **index.html**. يبدأ التطبيق بأمثلة وهمية. غيّر اللغة من أعلى الشاشة. اختر ملفين للتسوية أو ملفًا واحدًا للميزانيات ثم اضغط **تحليل الملفات**. تستطيع البحث بالمرجع وتصفية النتائج وتصدير الصفوف المطابقة لكل الصفحات.

- اجعل المبالغ الخارجة سالبة في الملفين. استخدم عملة واحدة بدقتين عشريتين، وتاريخًا مثل 2026-01-04.
- استخدم عناوين الأعمدة في [كشف البنك](examples/bank.csv) و[دفتر الحسابات](examples/books.csv) و[ميزانيات المشاريع](examples/projects.csv). يمكنك تبديل ترتيب الأعمدة.
- في العينة، توجد ثلاث مطابقات وثلاثة أسطر مكررة للمراجعة، وحركة منفردة في كل ملف. فرق صافي الحركات يساوي سالب 2,005.00.
- الميزانية المتاحة تساوي الميزانية ناقص المصروف الفعلي والالتزامات التي لم تُدرج في المصروف. في المثال، مشروع واحد تجاوز الميزانية بمقدار 3,000.00.
- عند تبديل الأداة أو تحديث الصفحة تُمسح النتائج الحالية. لا ترفع كشوفك الحقيقية أو بيانات العملاء إلى GitHub.

## Use it in another project

Use **Code → Download ZIP**, extract the whole folder and open **index.html**. Switch to English in the header. Or with Node.js 18+ from the repository root, without installing packages:

~~~sh
node --test
node cli.js match examples/bank.csv examples/books.csv
node cli.js budget examples/projects.csv
~~~

~~~js
const {reconcile, budgets, cents, money} = require('./core.js');
const bank = 'التاريخ,المرجع,المبلغ\n2026-01-01,PO-١,١٢٫٣٤';
const books = 'date,reference,amount\n2026-01-01,po-1,12.34';
const report = reconcile(bank, books);
console.log(report.matched, money(report.delta)); // 1, "0.00"
console.log(cents('(١٬٢٣٤٫٥٠)')); // -123450
console.log(budgets('project,budget,actual,committed\nA,10,8,3').over); // 1
~~~

### Input and guarantees

| Input | Required columns | Interpretation |
| --- | --- | --- |
| Bank and ledger | date, reference, amount | ISO calendar date, text identifier and signed amount |
| Budget | project, budget, actual, committed | One unique name per project, nonnegative monetary amounts |

- CSV encoded as UTF-8, optionally with BOM. Comma, Arabic comma, tab and semicolon are supported. Quote values containing the separator. Limit of 10,000 data records and 2 million characters per file. The interface also limits each file to 4 MB.
- Western, Arabic-Indic and Persian digits work together. Decimal separators are dot or ٫. Thousands separators are comma or ٬. Fractions beyond two decimal places are rejected. The API returns safe integer minor units, with 100 units per whole. Unsupported currency scales and conversion are out of scope.
- Dates, signed amounts and normalized references must agree. References are trimmed, uppercased and normalized for digits. Only a unique pair matches. Missing references and duplicates are sent to review. There is no speculative date matching or one-to-many allocation.
- Source row numbers refer to parsed CSV records, starting at 2 after the header. Blank physical lines are skipped. Net difference means bank activity minus ledger activity. It does not incorporate opening balances.
- The CSV export uses the active filter across all pages. Review suggestions before posting entries. Treat imported and exported files as confidential. This tool does not post to an accounting system.

See [CONTRIBUTING.md](CONTRIBUTING.md) to report an edge case. Apache-2.0, see [LICENSE](LICENSE).
