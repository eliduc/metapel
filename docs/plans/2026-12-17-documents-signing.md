# Вкладка «Документы» (v6.16, шаг 1 — только подписи) — план реализации

> **For agentic workers:** Implement this plan task-by-task, in order. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** вкладка «✍️ Документы»: Лев загружает PDF или фото, отмечает места подписей; Джамшид и Григорий расписываются пальцем по местам; подписанный PDF лежит в облачном архиве, его можно скачать/поделиться, прислать Льву на почту и отметить «Отослано».

**Architecture:** документ — запись массива `timesheets` с `kind: 'doc'` без `month` (спецификация: `docs/specs/2026-12-17-documents-signing-design.md`). Подписи документа хранятся в формате «по местам» (как у бланка Claims), поэтому сохранение подписей (`tsCommitSigned` / `tsSaveSignedGroup` с CAS), сведение с облаком, файлы `-sigs` / `-signed` и защиты v6.14 работают без изменений. Места документа превращаются в «слоты» модуля подписи (`kind: 'care-day'` у Джамшида, `'family-week'` у Григория, плюс `page` и `doc: true`), и существующий `tsBuildSigned` собирает подписанный PDF. Интерфейс вкладки — новый файл `js/docs.js`; общие части `app.js` отдаёт через `window.MetapelAppKit`.

**Tech Stack:** ваниль ES5 без сборки, GitHub Pages, GitHub Contents API, pdf.js + pdf-lib (vendored, грузятся лениво), EmailJS. Тесты: `tests/test.html` (синхронные `eq()`), браузерный стенд `.spike/e2e/harness616.js` (headless Chrome через playwright-core из npx-кэша).

---

## Что нужно знать до начала (прочитать один раз)

- **Две среды в одном репо:** прод — корень (`/metapel/`), stage — папка `stage/` (`/metapel/stage/`). Среду определяет `js/env.js` по пути. `git push` в `main` выкатывает обе. **Разработка — в ветке `feat/docs-v616` (файлы корня).** Выкатка на stage — копирование файлов ветки в `stage/` на `main` (Task 15). Прод — слияние ветки (Task 16), только после «ок» Льва по stage.
- **Локальный сервер:** `.claude/launch.json` → конфигурация `static` (порт 8123, `node .spike/serve.cjs`). Запускать инструментом `preview_start` с `{name: "static"}`, не через Bash.
- **`.spike/` в `.gitignore`** — стенды и скрипты прогона не коммитятся. Реальных документов, подписей и номеров нет ни в репо, ни в стенде: все PDF и подписи синтетические.
- **Тесты `tests/test.html`:** синхронные; итог — в `<title>`: `PASS N/N`. Асинхронное (PDF, pdf.js) проверяется только на стенде.
- **Не трогать:** `.spike/e2e/harness613.js`, `.claude/worktrees` (параллельная сессия).
- **Коммиты:** автор уже `eliduc`. Последняя строка сообщения: `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.
- **Цвета чернил:** Джамшид `#1d4ed8`, Григорий `#000000` (`tsInkColor('caregiver' | 'family')`).

## Файлы

| Файл | Что меняется |
|---|---|
| `js/calc.js` | `isDoc`, `tsOnly`, `docsOnly`, `tsPerPlace` (замена проверок `claims === true`), `timesheetsOfMonth` пропускает документы; функции документов `docPlacesOf`, `docSlots`, `docProgress`, `docStatus`, `docValid`, `docOrderPlaces`; `emailjs.docsRecipient` в настройках по умолчанию |
| `js/timesheet-sign.js` | чистые `placeRect`, `fitSize`, `photoPage`, `signHintMatch`, `hintPlace`; `stampMulti` рисует места документа на своей странице с учётом поворота; `loadDoc`, `renderDocPage`, `findSignHints`, `imageToPdf`; `apiLevel: 4` |
| `js/app.js` | `tsOnly` в путях табелей, `tsName` для документов, документ не получает `claims`, `tsFreshen` без месяца, `tsSentPatch` через `tsPerPlace`, `tsShowPreview` с `opts.renderFn`, вкладка `docs` и бейдж, поле настроек, `window.MetapelAppKit`, версия |
| `js/docs.js` (новый) | список и карточки, загрузка, разметка мест, подписание, скачивание/«Поделиться», письмо себе, «Отослано», удаление |
| `index.html` | вкладка, `#doc-file-input`, окно `#modal-doc-markup`, `<script src="js/docs.js">` |
| `css/styles.css` | стили вкладки, разметки, фрагмента, бейджа |
| `sw.js` | `js/docs.js` в SHELL, новые версии кэша |
| `tests/test.html` | тесты чистых функций |
| `.spike/e2e/runtests.cjs`, `run616.cjs`, `harness616.js`, `old615.cjs` (не в git) | прогон тестов и стенд |

---

### Task 0: Подготовка — ветка, сервер, прогон тестов

**Files:**
- Create: `.spike/e2e/runtests.cjs`

- [ ] **Step 1: Ветка**

```bash
cd /c/work/Sandbox/PaymentToMetapel && git status --short && git checkout -b feat/docs-v616
```
Ожидается: в `git status` только `?? .claude/`; переключение на новую ветку.

- [ ] **Step 2: Запустить сервер** — `preview_start` с `{name: "static"}`.

- [ ] **Step 3: Скрипт прогона `tests/test.html` в headless Chrome**

```js
// .spike/e2e/runtests.cjs — прогон tests/test.html (сервер «static», порт 8123)
const path = require('path');
const fs = require('fs');
function findPw() {
  const base = path.join(process.env.LOCALAPPDATA || '', 'npm-cache', '_npx');
  for (const d of fs.readdirSync(base)) {
    const p = path.join(base, d, 'node_modules', 'playwright-core');
    if (fs.existsSync(p)) return require(p);
  }
  throw new Error('playwright-core не найден в npx-кэше');
}
const { chromium } = findPw();
(async () => {
  const b = await chromium.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true });
  const p = await b.newPage();
  await p.goto('http://localhost:8123/tests/test.html');
  await p.waitForFunction(() => /^(PASS|FAIL)/.test(document.title), null, { timeout: 30000 });
  const t = await p.title();
  console.log(t);
  if (!/^PASS/.test(t)) {
    const fails = await p.$$eval('tr.fail', rs => rs.map(r => r.innerText.replace(/\s+/g, ' ')).slice(0, 40));
    console.log(fails.join('\n'));
  }
  await b.close();
  process.exit(/^PASS/.test(t) ? 0 : 1);
})().catch(e => { console.error('ERR', e.stack || e.message); process.exit(1); });
```

- [ ] **Step 4: Базовый прогон**

Run: `node .spike/e2e/runtests.cjs` и `node .spike/e2e/run614.cjs`
Expected: `PASS N/N` (по памяти N = 278) и итог стенда v6.14 (`ИТОГО …`). **Записать оба фактических итога** — это база; дальше каждая задача только добавляет проверки, а итог стенда v6.14 не должен ухудшиться.

---

### Task 1: calc.js — документы не попадают в табели; `tsPerPlace`

**Files:**
- Modify: `js/calc.js` (`timesheetCareDone`/`timesheetFamilyDone` ~345–352, `tsRecordWins` ~207, `timesheetMergeRecord` ~397–400, `timesheetsOfMonth` ~511, экспорт ~1440)
- Test: `tests/test.html` (перед `// ---------- вывод ----------`)

- [ ] **Step 1: Тесты (падают)**

```js
    // ---------- документы: отделение от табелей (v6.16) ----------
    function DREC(extra) {
      var r = { id: 'doc-1', kind: 'doc', title: 'Тест', places: [
        { id: 'p1', page: 0, cx: 100, cy: 200, w: 110, h: 35, type: 'sig', signer: 'care' },
        { id: 'p2', page: 1, cx: 300, cy: 100, w: 110, h: 35, type: 'sig', signer: 'care' },
        { id: 'p3', page: 1, cx: 300, cy: 50, w: 110, h: 35, type: 'sig', signer: 'fam' }],
        caregiverSigned: false, familySigned: false, sentMarked: false };
      for (var k in (extra || {})) r[k] = extra[k];
      return r;
    }
    var TSD = [{ id: 'ts-1', month: '2026-12' }, DREC(), { id: 'ts-2', month: '2026-12', claims: true }];
    eq('tsOnly: документ не попадает в табели', C.tsOnly(TSD).map(function (t) { return t.id; }), ['ts-1', 'ts-2']);
    eq('docsOnly: только документы', C.docsOnly(TSD).map(function (t) { return t.id; }), ['doc-1']);
    eq('docsOnly: новые сверху', C.docsOnly([{ id: 'doc-100', kind: 'doc' }, { id: 'doc-200', kind: 'doc' }]).map(function (t) { return t.id; }), ['doc-200', 'doc-100']);
    eq('isDoc', [C.isDoc(DREC()), C.isDoc({ id: 'ts-1' }), C.isDoc(null)], [true, false, false]);
    eq('timesheetsOfMonth: месяц undefined не собирает документы', C.timesheetsOfMonth(TSD, undefined).length, 0);
    eq('timesheetsOfMonth: документы не мешают месяцу', C.timesheetsOfMonth(TSD, '2026-12').map(function (t) { return t.id; }), ['ts-1', 'ts-2']);
    eq('tsPerPlace: документ / Claims / обычный', [C.tsPerPlace(DREC()), C.tsPerPlace({ claims: true }), C.tsPerPlace({ claims: false })], [true, true, false]);
    eq('timesheetCareDone: документ — только с подписями по местам', C.timesheetCareDone(DREC({ caregiverSigned: true })), false);
    eq('timesheetCareDone: документ с подписями по местам', C.timesheetCareDone(DREC({ caregiverSigned: true, caregiverSigsN: 2 })), true);
    var dl = DREC({ caregiverSigned: true, caregiverSignedDate: '2026-12-18', caregiverSig: C.TS_SIG_MARK,
      caregiverSigs: [C.TS_SIG_MARK + '#1', C.TS_SIG_MARK + '#2'], caregiverSigsN: 2, sigsArchived: true, sigKey: 'k1' });
    var dc = DREC({ familySigned: true, familySignedDate: '2026-12-18', familySig: C.TS_SIG_MARK,
      familySigs: [C.TS_SIG_MARK + '#1'], familySigsN: 1, sigsArchived: true, sigKey: 'k2' });
    var dm = C.timesheetsMerge([dl], [dc], [], null, null).list[0];
    eq('timesheetsMerge(документ): роль с другого устройства взята целиком', [dm.caregiverSigsN, dm.familySigsN, dm.familySigned], [2, 1, true]);
    eq('timesheetsMerge(документ): поле claims не появляется', dm.hasOwnProperty('claims'), false);
    eq('timesheetsMerge(документ): удалённый здесь не возвращается', C.timesheetsMerge([], [dc], ['doc-1'], null, null).list.length, 0);
```

- [ ] **Step 2: Прогон** — `node .spike/e2e/runtests.cjs` → `FAIL`, строки «C.tsOnly is not a function» и т.п.

- [ ] **Step 3: Реализация в `js/calc.js`**

(а) Сразу после `function timesheetSigsRoleSame(...)` (~строка 172) добавить:

```js
  // ---------- документы (вкладка «Документы», v6.16) ----------
  // Документ — запись архива табелей с kind: 'doc' и БЕЗ месяца
  // (docs/specs/2026-12-17-documents-signing-design.md). Подписи документа — «по
  // местам», как у бланка Claims: своя картинка на каждое место.
  var DOC_MAX_PLACES = 20;
  function isDoc(t) { return !!(t && t.kind === 'doc'); }
  function tsOnly(list) { return (list || []).filter(function (t) { return t && !isDoc(t); }); }
  // id = 'doc-<миллисекунды>': обратная строковая сортировка — новые сверху
  function docsOnly(list) {
    return (list || []).filter(isDoc).sort(function (a, b) { return String(a.id) < String(b.id) ? 1 : -1; });
  }
  // подписи «по местам» (своя картинка на каждое место): бланк Claims и документ
  function tsPerPlace(rec) { return !!(rec && (rec.claims === true || rec.kind === 'doc')); }
```

(б) В `tsRecordWins` первую строку заменить:

```js
    if (tsPerPlace(rec) && !!inRec.sigs !== !!inFile.sigs) return !!inRec.sigs;
```

(в) `timesheetCareDone` / `timesheetFamilyDone`:

```js
  function timesheetCareDone(rec) {
    return !!(rec && rec.caregiverSigned &&
      (!tsPerPlace(rec) || timesheetSigsCount(rec, 'care') > 0));
  }
  function timesheetFamilyDone(rec) {
    return !!(rec && rec.familySigned &&
      (!tsPerPlace(rec) || timesheetSigsCount(rec, 'fam') > 0));
  }
```

(г) В `timesheetMergeRecord` первые строки:

```js
  function timesheetMergeRecord(l, c) {
    var out = tsCopy(l);
    // правило «по местам» — у Claims и у документа; отметку claims ставит только Claims
    var claims = tsPerPlace(l) || tsPerPlace(c);
    if (l.claims === true || c.claims === true) out.claims = true;
```

(д) `timesheetsOfMonth`:

```js
  function timesheetsOfMonth(list, month) {
    return (list || []).filter(function (t) { return t && !isDoc(t) && t.month === month; })
      .sort(function (a, b) { return String(a.id) < String(b.id) ? -1 : 1; });
  }
```

(е) В объект экспорта (рядом с `timesheetsOfMonth: timesheetsOfMonth,`) добавить:

```js
    isDoc: isDoc,
    tsOnly: tsOnly,
    docsOnly: docsOnly,
    tsPerPlace: tsPerPlace,
    DOC_MAX_PLACES: DOC_MAX_PLACES,
```

- [ ] **Step 4: Прогон** — `node .spike/e2e/runtests.cjs` → `PASS (N+12)/(N+12)`.

- [ ] **Step 5: Коммит**

```bash
git add js/calc.js tests/test.html
git commit -m "v6.16: документы не попадают в табели; правило «по местам» и для документа

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 2: calc.js — функции документа (места, статус, проверка, порядок)

**Files:**
- Modify: `js/calc.js` (после блока Task 1; экспорт), `defaultSettings` (~562)
- Test: `tests/test.html`

- [ ] **Step 1: Тесты (падают)** — добавить после тестов Task 1:

```js
    // ---------- документы: места, статус, порядок (v6.16) ----------
    eq('docPlacesOf: места Джамшида по порядку записи', C.docPlacesOf(DREC(), 'care').map(function (p) { return p.id; }), ['p1', 'p2']);
    eq('docSlots: kind роли, страница, doc', C.docSlots(DREC()).map(function (s) { return s.kind + '@' + s.page + (s.doc ? '+' : ''); }),
      ['care-day@0+', 'care-day@1+', 'family-week@1+']);
    eq('docStatus: не подписан', C.docStatus(DREC()), 'waiting');
    eq('docStatus: только Джамшид', C.docStatus(DREC({ caregiverSigned: true, caregiverSigsN: 2 })), 'waiting');
    eq('docStatus: оба', C.docStatus(DREC({ caregiverSigned: true, caregiverSigsN: 2, familySigned: true, familySigsN: 1 })), 'full');
    eq('docStatus: отослан', C.docStatus(DREC({ caregiverSigned: true, caregiverSigsN: 2, familySigned: true, familySigsN: 1, sentMarked: true })), 'sent');
    eq('docStatus: «отослано» без всех подписей — ждёт подписей', C.docStatus(DREC({ caregiverSigned: true, caregiverSigsN: 2, sentMarked: true })), 'waiting');
    eq('docStatus: только Григорий (мест Джамшида нет)', C.docStatus(DREC({ places: [DREC().places[2]], familySigned: true, familySigsN: 1 })), 'full');
    eq('docStatus: без мест — ждёт', C.docStatus(DREC({ places: [] })), 'waiting');
    eq('docProgress: по ролям', C.docProgress(DREC({ caregiverSigned: true, caregiverSigsN: 2 })), { care: { done: 2, need: 2 }, fam: { done: 0, need: 1 } });
    eq('docProgress: счётчик без флага не считается', C.docProgress(DREC({ caregiverSigsN: 2 })).care.done, 0);
    eq('docValid: годная запись', C.docValid(DREC()), true);
    eq('docValid: без мест', C.docValid(DREC({ places: [] })), false);
    eq('docValid: чужая роль', C.docValid(DREC({ places: [{ page: 0, cx: 1, cy: 1, w: 1, h: 1, type: 'sig', signer: 'x' }] })), false);
    eq('docValid: дробная страница', C.docValid(DREC({ places: [{ page: 0.5, cx: 1, cy: 1, w: 1, h: 1, type: 'sig', signer: 'care' }] })), false);
    eq('docValid: 21 место — много', C.docValid(DREC({ places: Array.apply(null, Array(21)).map(function () {
      return { page: 0, cx: 1, cy: 1, w: 1, h: 1, type: 'sig', signer: 'care' }; }) })), false);
    eq('docValid: не документ', C.docValid({ id: 'ts-1', places: DREC().places }), false);
    eq('docOrderPlaces: страница → сверху вниз → в строке справа налево', C.docOrderPlaces([
      { page: 1, vx: 100, vy: 50, cx: 1, cy: 1, w: 110, h: 35, signer: 'fam' },
      { page: 0, vx: 100, vy: 500, cx: 2, cy: 2, w: 110, h: 35, signer: 'care' },
      { page: 0, vx: 100, vy: 100, cx: 3, cy: 3, w: 110, h: 35, signer: 'care' },
      { page: 0, vx: 400, vy: 105, cx: 4, cy: 4, w: 110, h: 35, signer: 'fam' }
    ]).map(function (p) { return p.id + ':' + p.cx; }), ['p1:4', 'p2:3', 'p3:2', 'p4:1']);
    eq('docOrderPlaces: поля места, без vx/vy, округление', C.docOrderPlaces([{ page: 0, vx: 1, vy: 1, cx: 10.04, cy: 20.06, w: 110, h: 35, signer: 'care' }])[0],
      { id: 'p1', page: 0, cx: 10, cy: 20.1, w: 110, h: 35, type: 'sig', signer: 'care' });
    eq('defaultSettings: e-mail для документов', C.defaultSettings().emailjs.docsRecipient, '');
```

- [ ] **Step 2: Прогон** — `FAIL` («C.docPlacesOf is not a function»).

- [ ] **Step 3: Реализация** — в `js/calc.js` сразу после `function tsPerPlace(...)` из Task 1:

```js
  var DOC_ROLE_KIND = { care: 'care-day', fam: 'family-week' };
  // места роли — в порядке записи (порядок фиксируется при сохранении документа)
  function docPlacesOf(rec, role) {
    return ((rec && rec.places) || []).filter(function (p) { return p && p.type === 'sig' && p.signer === role; });
  }
  // места документа как «слоты» модуля подписи: kind роли (по нему app.js
  // tsBuildSigned раскладывает подписи), страница, doc: true (поворот страницы и
  // вписывание подписи — см. timesheet-sign.js stampMulti)
  function docSlots(rec) {
    var out = [];
    ['care', 'fam'].forEach(function (role) {
      docPlacesOf(rec, role).forEach(function (p) {
        out.push({ kind: DOC_ROLE_KIND[role], page: p.page, cx: p.cx, cy: p.cy, w: p.w, h: p.h, doc: true });
      });
    });
    return out;
  }
  // { care: { done, need }, fam: { done, need } }; need 0 — у роли мест нет
  function docProgress(rec) {
    var out = {};
    ['care', 'fam'].forEach(function (role) {
      var need = docPlacesOf(rec, role).length;
      var flag = rec && rec[role === 'care' ? 'caregiverSigned' : 'familySigned'];
      out[role] = { done: flag ? Math.min(timesheetSigsCount(rec, role), need) : 0, need: need };
    });
    return out;
  }
  // 'waiting' — ждёт подписей; 'full' — подписаны все места; 'sent' — отослан
  function docStatus(rec) {
    var p = docProgress(rec);
    var roles = ['care', 'fam'].filter(function (r) { return p[r].need > 0; });
    var all = roles.length > 0 && roles.every(function (r) { return p[r].done === p[r].need; });
    if (!all) return 'waiting';
    return rec.sentMarked ? 'sent' : 'full';
  }
  // запись документа годится для подписания (защита от битой записи)
  function docValid(rec) {
    if (!isDoc(rec) || !Array.isArray(rec.places)) return false;
    if (rec.places.length < 1 || rec.places.length > DOC_MAX_PLACES) return false;
    return rec.places.every(function (p) {
      return !!p && p.type === 'sig' && (p.signer === 'care' || p.signer === 'fam') &&
        typeof p.page === 'number' && p.page >= 0 && p.page === Math.floor(p.page) &&
        [p.cx, p.cy, p.w, p.h].every(function (v) { return typeof v === 'number' && isFinite(v); }) &&
        p.w > 0 && p.h > 0;
    });
  }
  function docRound(v) { return Math.round(v * 10) / 10; }
  // Порядок мест (по нему идут подписи роли в файле подписей): по странице, затем
  // строками сверху вниз (одна строка — центры не дальше 10 pt по вертикали), в строке —
  // справа налево (бланки на иврите). vx, vy — центр места, как страницу видно на
  // экране (масштаб 1, начало сверху-слева). Возвращает места с id p1…pN без vx/vy.
  function docOrderPlaces(list) {
    var sorted = (list || []).slice().sort(function (a, b) { return (a.page - b.page) || (a.vy - b.vy); });
    var out = [], row = [];
    function flush() { row.sort(function (a, b) { return b.vx - a.vx; }); out = out.concat(row); row = []; }
    sorted.forEach(function (p) {
      if (row.length && (p.page !== row[0].page || p.vy - row[0].vy > 10)) flush();
      row.push(p);
    });
    flush();
    return out.map(function (p, i) {
      return { id: 'p' + (i + 1), page: p.page, cx: docRound(p.cx), cy: docRound(p.cy),
        w: docRound(p.w), h: docRound(p.h), type: 'sig', signer: p.signer };
    });
  }
```

В `defaultSettings` строку `emailjs` заменить:

```js
      emailjs: { serviceId: '', templateId: '', publicKey: '', recipient: '', testRecipient: '', docsRecipient: '' },
```

В экспорт добавить:

```js
    docPlacesOf: docPlacesOf,
    docSlots: docSlots,
    docProgress: docProgress,
    docStatus: docStatus,
    docValid: docValid,
    docOrderPlaces: docOrderPlaces,
```

- [ ] **Step 4: Прогон** — `PASS (N+32)/(N+32)`.

- [ ] **Step 5: Коммит**

```bash
git add js/calc.js tests/test.html
git commit -m "v6.16: функции документа — места, статус, проверка записи, порядок мест

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 3: timesheet-sign.js — чистая геометрия и подсказки

**Files:**
- Modify: `js/timesheet-sign.js` (новые функции перед `return {`, экспорт)
- Test: `tests/test.html` (переменная `TSG` уже объявлена в файле — `window.MetapelTimesheet`)

- [ ] **Step 1: Тесты (падают)**

```js
    // ---------- документы: геометрия и подсказки модуля подписи (v6.16) ----------
    eq('placeRect: без поворота', TSG.placeRect(100, 200, 80, 30, 0), { x: 60, y: 185, rotate: 0 });
    eq('placeRect: 90°', TSG.placeRect(100, 200, 80, 30, 90), { x: 115, y: 160, rotate: 90 });
    eq('placeRect: 180°', TSG.placeRect(100, 200, 80, 30, 180), { x: 140, y: 215, rotate: 180 });
    eq('placeRect: 270°', TSG.placeRect(100, 200, 80, 30, 270), { x: 85, y: 240, rotate: 270 });
    var fs1 = TSG.fitSize(120, 40, 80, 30);
    eq('fitSize: подпись вписана с пропорциями', [Math.round(fs1.w * 10) / 10, Math.round(fs1.h * 10) / 10], [80, 26.7]);
    var pp = TSG.photoPage(3000, 4000);
    eq('photoPage: книжное фото — книжная A4 с полями', [pp.pw, Math.round(pp.x), Math.round(pp.y), Math.round(pp.w)], [595.28, 20, 51, 555]);
    var pl = TSG.photoPage(4000, 3000);
    eq('photoPage: альбомное фото — альбомная A4', [pl.pw, Math.round(pl.x), Math.round(pl.y)], [841.89, 51, 20]);
    eq('signHintMatch: иврит / английский / русский / не подпись',
      [TSG.signHintMatch('חתימת העובד'), TSG.signHintMatch('Signature of employer'), TSG.signHintMatch('Подпись'), TSG.signHintMatch('תאריך')],
      [true, true, true, false]);
    eq('hintPlace: иврит — слева от надписи', TSG.hintPlace({ str: 'חתימה', x: 400, y: 300, width: 30, height: 12 }, [0, 0, 595, 842]),
      { cx: 339, cy: 304, w: 110, h: 35 });
    eq('hintPlace: латиница — справа', TSG.hintPlace({ str: 'Signature:', x: 50, y: 100, width: 60, height: 12 }, [0, 0, 595, 842]),
      { cx: 171, cy: 104, w: 110, h: 35 });
    eq('hintPlace: не выходит за край страницы', TSG.hintPlace({ str: 'Signature', x: 550, y: 100, width: 40, height: 12 }, [0, 0, 595, 842]).cx, 540);
```

- [ ] **Step 2: Прогон** — `FAIL` («TSG.placeRect is not a function»).

- [ ] **Step 3: Реализация** — в `js/timesheet-sign.js` перед `return {`:

```js
  // ---------- документы (вкладка «Документы», v6.16) ----------

  // Прямоугольник картинки места на странице с поворотом rot (/Rotate страницы: 0, 90,
  // 180, 270). w×h — размер, как место видно на экране; (cx, cy) — центр в координатах
  // страницы. pdf-lib рисует картинку от угла (x, y), повёрнутую на rotate против
  // часовой; страница на экране повёрнута на rot по часовой — подпись стоит прямо.
  function placeRect(cx, cy, w, h, rot) {
    var r = ((rot || 0) % 360 + 360) % 360, a = r * Math.PI / 180;
    var c = Math.round(Math.cos(a)), s = Math.round(Math.sin(a));
    return { x: cx - (w / 2 * c - h / 2 * s), y: cy - (w / 2 * s + h / 2 * c), rotate: r };
  }
  // вписать картинку iw×ih в рамку w×h с сохранением пропорций
  function fitSize(iw, ih, w, h) {
    var k = Math.min(w / iw, h / ih);
    return { w: iw * k, h: ih * k };
  }
  // лист A4 под фото: книжный или альбомный по фото; фото вписано с полями 20 pt
  function photoPage(iw, ih) {
    var land = iw > ih, pw = land ? 841.89 : 595.28, ph = land ? 595.28 : 841.89, m = 20;
    var f = fitSize(iw, ih, pw - 2 * m, ph - 2 * m);
    return { pw: pw, ph: ph, x: (pw - f.w) / 2, y: (ph - f.h) / 2, w: f.w, h: f.h };
  }
  var HINT_RE = /חתימ|signature|подпис/i;
  function signHintMatch(str) { return HINT_RE.test(String(str || '')); }
  // Место-подсказка у надписи «подпись»: у ивритской надписи — слева (в бланках на
  // иврите строка подписи левее надписи), у остальных — справа. item — { str, x, y,
  // width, height } в координатах страницы; view — [x0, y0, x1, y1] границы страницы.
  var HINT_W = 110, HINT_H = 35;
  function hintPlace(item, view) {
    var rtl = /[\u0590-\u05FF]/.test(item.str);
    var cx = rtl ? item.x - 6 - HINT_W / 2 : item.x + item.width + 6 + HINT_W / 2;
    var cy = item.y + (item.height || 10) / 3;
    cx = Math.max(view[0] + HINT_W / 2, Math.min(view[2] - HINT_W / 2, cx));
    cy = Math.max(view[1] + HINT_H / 2, Math.min(view[3] - HINT_H / 2, cy));
    return { cx: cx, cy: cy, w: HINT_W, h: HINT_H };
  }
```

В объект `return { ... }` добавить:

```js
    placeRect: placeRect,
    fitSize: fitSize,
    photoPage: photoPage,
    signHintMatch: signHintMatch,
    hintPlace: hintPlace,
```

- [ ] **Step 4: Прогон** — `PASS (N+43)/(N+43)`.

- [ ] **Step 5: Коммит**

```bash
git add js/timesheet-sign.js tests/test.html
git commit -m "v6.16: модуль подписи — геометрия мест документа, лист под фото, подсказки

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 4: Стенд `harness616` и модульные PDF-проверки (D1, D2) — пишем до реализации

**Files:**
- Create: `.spike/e2e/harness616.js`, `.spike/e2e/run616.cjs`

- [ ] **Step 1: `run616.cjs`** — копия запуска стенда v6.14 с другим файлом стенда:

```bash
sed 's/harness614/harness616/g' .spike/e2e/run614.cjs > .spike/e2e/run616.cjs && grep -c harness616 .spike/e2e/run616.cjs
```
Ожидается: `2` (две вставки стенда в страницу).

- [ ] **Step 2: Каркас стенда + D1, D2** — создать `.spike/e2e/harness616.js`:

```js
// Стенд v6.16 «Документы»: модуль подписи (страницы, поворот, подсказки, фото) и путь
// вкладки целиком — загрузка → разметка → подписи двух «устройств» → письмо →
// «Отослано» → удаление. Только localhost. GitHub Contents API — фальшивый (перехват
// fetch, как в harness614), EmailJS — заглушка. Все PDF и подписи — синтетические.
window.H = (function () {
  var RES = [];
  function ok(scn, name, cond, detail) {
    RES.push({ scn: scn, name: name, pass: !!cond, detail: detail === undefined ? '' : String(detail) });
    return !!cond;
  }
  function sleep(ms) { return new Promise(function (r) { setTimeout(r, ms); }); }
  async function waitFor(fn, ms) {
    var t0 = Date.now();
    while (Date.now() - t0 < (ms || 10000)) { try { if (fn()) return true; } catch (e) {} await sleep(60); }
    return false;
  }
  function isOpen(id) { var m = document.getElementById(id); return !!(m && m.classList.contains('open')); }
  function openModals() { return Array.prototype.slice.call(document.querySelectorAll('.modal.open')).map(function (m) { return m.id; }); }
  function txt(id) { var e = document.getElementById(id); return e ? e.innerText.trim() : ''; }
  function St() { return window.MetapelStore; }
  function Cc() { return window.MetapelCalc; }
  function T() { return window.MetapelTimesheet; }

  // ---------- фальшивый GitHub Contents API (как в harness614) ----------
  var REPO = 'test/metapel-data';
  var API = 'https://api.github.com/repos/' + REPO + '/contents/';
  var realFetch = window.__H_realFetch || window.fetch.bind(window);
  window.__H_realFetch = realFetch;
  var M = { store: {}, n: 0, log: [], sigs: {}, objs: {}, puts: [], mails: [] };
  function b64(str) { return btoa(unescape(encodeURIComponent(str))); }
  function unb64(s) { return decodeURIComponent(escape(atob(s))); }
  function resp(status, body) {
    return Promise.resolve({ status: status, ok: status >= 200 && status < 300,
      json: function () { return Promise.resolve(JSON.parse(JSON.stringify(body))); },
      text: function () { return Promise.resolve(JSON.stringify(body)); } });
  }
  function idOf(path) {
    var m = path.match(/^timesheets\/((?:ts|doc)-[^.]+?)(-signed|-sigs)?\.json$/);
    return m ? { id: m[1], suffix: m[2] || '' } : null;
  }
  function fakeGet(path) {
    M.log.push('GET ' + path);
    var cur = M.store[path];
    if (cur) return resp(200, { content: b64(cur.json), sha: cur.sha });
    return resp(404, { message: 'Not Found' });
  }
  function fakePut(path, body) {
    var cur = M.store[path];
    if (body.sha) {
      if (!cur || cur.sha !== body.sha) { M.log.push('PUT ' + path + ' → 409'); return resp(409, { message: 'sha mismatch' }); }
    } else if (cur) {
      M.log.push('PUT ' + path + ' → 422'); return resp(422, { message: 'sha wasn\'t supplied' });
    }
    var sha = 's' + (++M.n), json = unb64(body.content);
    M.store[path] = { json: json, sha: sha };
    M.log.push('PUT ' + path + ' → ' + sha);
    var p = idOf(path);
    if (p) {
      var obj = JSON.parse(json);
      if (p.suffix === '-signed') M.objs[p.id] = obj;
      if (p.suffix === '-sigs') M.sigs[p.id] = obj;
      M.puts.push(p.id + p.suffix);
    }
    return resp(cur ? 200 : 201, { content: { sha: sha } });
  }
  function fakeFetch(url, opts) {
    url = String(url);
    if (url.indexOf('https://api.github.com/') !== 0) return realFetch(url, opts);
    if (url.indexOf(API) !== 0) return resp(404, { message: 'Not Found' });
    var path = url.slice(API.length), method = (opts && opts.method) || 'GET';
    if (method === 'GET') return fakeGet(path);
    if (method === 'PUT') return fakePut(path, JSON.parse(opts.body));
    return resp(405, {});
  }
  var INIT_SCRIPT = "(function(){var real=window.fetch.bind(window);window.__H_realFetch=real;" +
    "window.fetch=function(u,o){if(String(u).indexOf('https://api.github.com/')===0){" +
    "if(window.__H_fake)return window.__H_fake(u,o);" +
    "return Promise.resolve(new Response('{\"message\":\"harness: not mocked yet\"}',{status:503}));}return real(u,o);};})();";

  function setup() {
    var s = St().loadSettings();
    s.emailjs = { serviceId: 'svc_test', templateId: 'tpl_test', publicKey: 'pk_test',
      recipient: 'matav@example.test', testRecipient: 'me@example.test', docsRecipient: '' };
    s.sync = { enabled: true, repo: REPO, token: 'test-token-local' };
    St().saveSettings(s);
    St().addTimesheet({ id: 'ts-202612-1', month: '2026-12', fileName: 'regular-2026-12.pdf', uploadedDate: '2026-12-15',
      caregiverSigned: false, caregiverSignedDate: null, familySigned: false, familySignedDate: null, sentMarked: false, sentDate: null });
    return 1;
  }
  async function mock() {
    if (window.__H_realFetch) window.__H_fake = fakeFetch; else window.fetch = fakeFetch;
    var S = window.MetapelSync;
    S.isOn = function () { return true; };
    S.pullIfNewer = function () { return Promise.resolve(null); };
    S.processQueue = function () { return Promise.resolve(0); };
    S.backupIfChanged = function (settings, store, hashFn) {
      store.setMeta('lastBackupHash', hashFn(S.buildBackupJson(settings, store, 0)));
      return Promise.resolve(false);
    };
    window.emailjs = { send: function (svc, tpl, params) { M.mails.push(params); return Promise.resolve({ status: 200 }); } };
    var cm = document.getElementById('modal-confirm');
    M.confirmOpenedAt = 0;
    new MutationObserver(function () { if (cm.classList.contains('open')) M.confirmOpenedAt = Date.now(); })
      .observe(cm, { attributes: true, attributeFilter: ['class'] });
    ['confirm-yes', 'confirm-no'].forEach(function (id) {
      var b = document.getElementById(id);
      // щит от двойного касания (0,5 с) и защита «Да» от дребезга (0,6 с)
      b.click = function () { var until = M.confirmOpenedAt + 650; while (Date.now() < until) { /* ждём */ } HTMLElement.prototype.click.call(b); };
    });
    await T().ensureLibs();
    return 'ok';
  }

  // ---------- синтетические PDF и проверки картинок ----------
  // 3 листа A4: на 1-м надпись «Signature:» (подсказка), 3-й повёрнут на 90°
  async function makePdf(label) {
    await T().ensureLibs();
    var L = window.PDFLib, pdf = await L.PDFDocument.create();
    var font = await pdf.embedFont(L.StandardFonts.Helvetica);
    for (var i = 0; i < 3; i++) {
      var pg = pdf.addPage([595.28, 841.89]);
      pg.drawText('Test document ' + label + ' - page ' + (i + 1), { x: 60, y: 780, size: 16, font: font });
      if (i === 0) pg.drawText('Signature:', { x: 60, y: 300, size: 14, font: font });
      if (i === 2) pg.setRotation(L.degrees(90));
    }
    return await pdf.save();
  }
  function solidPng(color, w, h) {
    var c = document.createElement('canvas'); c.width = w || 120; c.height = h || 40;
    var g = c.getContext('2d'); g.fillStyle = color; g.fillRect(0, 0, c.width, c.height);
    return c.toDataURL('image/png');
  }
  // цвет точки страницы, как её видно (масштаб 1, начало сверху-слева)
  async function pixelAt(u8, pageIndex, vx, vy) {
    var doc = await T().loadDoc(u8), page = await doc.getPage(pageIndex + 1);
    var vp = page.getViewport({ scale: 1 }), cv = document.createElement('canvas');
    cv.width = Math.ceil(vp.width); cv.height = Math.ceil(vp.height);
    await page.render({ canvasContext: cv.getContext('2d'), viewport: vp }).promise;
    var d = cv.getContext('2d').getImageData(Math.round(vx), Math.round(vy), 1, 1).data;
    doc.destroy();
    return [d[0], d[1], d[2]];
  }
  function isBlue(c) { return c[2] > 150 && c[0] < 100; }
  function isWhite(c) { return c[0] > 230 && c[1] > 230 && c[2] > 230; }
  async function drawsPerPage(u8) {
    var doc = await T().loadDoc(u8), out = [];
    for (var i = 1; i <= doc.numPages; i++) {
      var ol = await (await doc.getPage(i)).getOperatorList(), n = 0;
      for (var j = 0; j < ol.fnArray.length; j++) if (ol.fnArray[j] === window.pdfjsLib.OPS.paintImageXObject) n++;
      out.push(n);
    }
    doc.destroy();
    return out;
  }

  // ---------- D1–D2: модуль подписи ----------
  async function D1() { // подпись на своей странице, лист с поворотом 90°, вписывание
    var u8 = await makePdf('D1'), doc = await T().loadDoc(u8), pts = [];
    for (var pi = 0; pi < 3; pi++) {
      var vp = (await doc.getPage(pi + 1)).getViewport({ scale: 1 });
      var c = vp.convertToPdfPoint(200, 500);
      pts.push({ cx: c[0], cy: c[1] });
    }
    doc.destroy();
    var png = solidPng('#1d4ed8', 120, 40);
    var pairs = [0, 2].map(function (pi) {
      return { slot: { kind: 'care-day', page: pi, cx: pts[pi].cx, cy: pts[pi].cy, w: 80, h: 30, doc: true }, sigDataUrl: png };
    });
    var out = await T().stampMulti(u8, pairs, {});
    ok('D1', 'стр.1: центр места закрашен', isBlue(await pixelAt(out, 0, 200, 500)));
    ok('D1', 'стр.1: вдоль ширины (+30) закрашено', isBlue(await pixelAt(out, 0, 230, 500)));
    ok('D1', 'стр.1: выше рамки (−20) пусто', isWhite(await pixelAt(out, 0, 200, 480)));
    ok('D1', 'стр.2: без места — пусто', isWhite(await pixelAt(out, 1, 200, 500)));
    ok('D1', 'стр.3 (90°): центр закрашен', isBlue(await pixelAt(out, 2, 200, 500)));
    ok('D1', 'стр.3: подпись горизонтальна (+30 по x закрашено)', isBlue(await pixelAt(out, 2, 230, 500)));
    ok('D1', 'стр.3: по вертикали (+20 по y) пусто', isWhite(await pixelAt(out, 2, 200, 520)));
    var dpp = await drawsPerPage(out);
    ok('D1', 'картинки по страницам 1/0/1', JSON.stringify(dpp) === '[1,0,1]', JSON.stringify(dpp));
  }
  async function D2() { // подсказки по тексту; фото → PDF
    var u8 = await makePdf('D2'), doc = await T().loadDoc(u8);
    var hints = await T().findSignHints(doc);
    doc.destroy();
    ok('D2', 'подсказка «Signature:» на стр.1', hints.length === 1 && hints[0].page === 0, JSON.stringify(hints));
    ok('D2', 'подсказка справа от надписи', !!hints[0] && hints[0].cx > 150 && Math.abs(hints[0].cy - 304) < 10, JSON.stringify(hints[0]));
    var c = document.createElement('canvas'); c.width = 400; c.height = 300;
    var g = c.getContext('2d'); g.fillStyle = '#ccc'; g.fillRect(0, 0, 400, 300);
    var pdf = await T().imageToPdf(T().u8FromDataUrl(c.toDataURL('image/jpeg', 0.9)), 'image/jpeg');
    var d2 = await T().loadDoc(pdf), vp = (await d2.getPage(1)).getViewport({ scale: 1 });
    ok('D2', 'фото → 1 альбомный лист A4', d2.numPages === 1 && Math.round(vp.width) === 842 && Math.round(vp.height) === 595,
      d2.numPages + ' ' + vp.width + 'x' + vp.height);
    d2.destroy();
  }

  // ---------- сценарии интерфейса D3–D12 — Task 13 ----------

  var ALL = { D1: D1, D2: D2 };
  function report() {
    var pass = RES.filter(function (r) { return r.pass; }).length;
    return 'ИТОГО ' + pass + '/' + RES.length + '\n' + RES.filter(function (r) { return !r.pass; })
      .map(function (r) { return '✗ ' + r.scn + ' ' + r.name + ' — ' + r.detail; }).join('\n');
  }
  async function run(list) {
    var names = list && list.length ? list : Object.keys(ALL);
    for (var i = 0; i < names.length; i++) {
      try { await ALL[names[i]](); } catch (e) { ok(names[i], 'исключение', false, (e && (e.stack || e.message)) || e); }
    }
    return report();
  }
  return { setup: setup, mock: mock, run: run, INIT_SCRIPT: INIT_SCRIPT, M: M };
})();
```

- [ ] **Step 3: Прогон (падает)**

Run: `node .spike/e2e/run616.cjs D1,D2`
Expected: `✗ D1 исключение — …T(...).loadDoc is not a function` и `✗ D2 исключение …`.

(Коммита нет: `.spike/` не в git.)

---

### Task 5: timesheet-sign.js — многостраничность, поворот, подсказки, фото

**Files:**
- Modify: `js/timesheet-sign.js` (`stampMulti` ~367–400, новые функции, экспорт, `apiLevel`)

- [ ] **Step 1: `stampMulti` рисует место документа на своей странице** — заменить тело цикла и добавить `drawDocPlace` перед `stampMulti`:

```js
  // Место документа (slot.doc): своя страница slot.page, поворот этой страницы,
  // подпись вписана в рамку с сохранением пропорций (по центру рамки).
  function drawDocPlace(pages, s, img) {
    var pg = pages[s.page || 0];
    if (!pg) throw new Error('в документе нет страницы ' + ((s.page || 0) + 1));
    var rot = (pg.getRotation() && pg.getRotation().angle) || 0;
    var f = fitSize(img.width, img.height, s.w, s.h);
    var r = placeRect(s.cx, s.cy, f.w, f.h, rot);
    pg.drawImage(img, { x: r.x, y: r.y, width: f.w, height: f.h, rotate: window.PDFLib.degrees(r.rotate) });
  }
```

В `stampMulti`:

```js
    }).then(function (pdf) {
      var pages = pdf.getPages();
      var page = pages[0];
      var cache = {};
      var chain = Promise.resolve();
      pairs.forEach(function (p) {
        chain = chain.then(function () {
          var pe = cache[p.sigDataUrl] ? Promise.resolve(cache[p.sigDataUrl])
            : pdf.embedPng(p.sigDataUrl).then(function (im) { cache[p.sigDataUrl] = im; return im; });
          return pe.then(function (img) {
            var s = p.slot;
            if (s.doc) { drawDocPlace(pages, s, img); return; }
            page.drawImage(img, { x: s.cx - s.w / 2, y: s.cy - s.h / 2, width: s.w, height: s.h });
          });
        });
      });
```
(остальное в `stampMulti` — без изменений; у мест табеля `doc` нет — табели рисуются как раньше).

- [ ] **Step 2: Показ страниц, подсказки, фото** — после `hintPlace` (Task 3):

```js
  // документ pdf.js для постраничного показа (разметка, фрагменты, предпросмотр);
  // pdf.js получает КОПИЮ байт (иначе байты «опустеют», см. render)
  function loadDoc(pdfU8) {
    return ensureLibs().then(function () {
      return window.pdfjsLib.getDocument({ data: pdfU8.slice(0), isEvalSupported: false }).promise;
    });
  }
  // Рисует страницу pageIndex (с 0) в canvas шириной cssWidth CSS-пикселей (чётко на
  // плотных экранах). Возвращает viewport в CSS-пикселях — им пересчитываются точки
  // экрана ↔ координаты страницы (convertToPdfPoint / convertToViewportPoint), с учётом
  // поворота. null — отрисовку перебила более новая в тот же canvas.
  function renderDocPage(doc, pageIndex, canvas, cssWidth) {
    var gen = canvas.__tsRenderGen = (canvas.__tsRenderGen || 0) + 1;
    if (canvas.__tsRenderTask) {
      try { canvas.__tsRenderTask.cancel(); } catch (e) { /* уже завершена */ }
      canvas.__tsRenderTask = null;
    }
    return doc.getPage(pageIndex + 1).then(function (page) {
      if (gen !== canvas.__tsRenderGen) return null;
      var base = page.getViewport({ scale: 1 });
      var vp = page.getViewport({ scale: cssWidth / base.width });
      var dpr = Math.min(window.devicePixelRatio || 1, 2);
      var vpPx = page.getViewport({ scale: vp.scale * dpr });
      canvas.width = Math.round(vpPx.width); canvas.height = Math.round(vpPx.height);
      canvas.style.width = vp.width + 'px'; canvas.style.height = vp.height + 'px';
      var task = page.render({ canvasContext: canvas.getContext('2d'), viewport: vpPx });
      canvas.__tsRenderTask = task;
      return task.promise.then(function () {
        if (canvas.__tsRenderTask === task) canvas.__tsRenderTask = null;
        return gen === canvas.__tsRenderGen ? vp : null;
      }, function (e) {
        if (canvas.__tsRenderTask === task) canvas.__tsRenderTask = null;
        if (e && (e.name === 'RenderingCancelledException' || /cancel/i.test(e.message || ''))) return null;
        throw e;
      });
    });
  }
  // подсказки мест по текстовому слою: [{ page, cx, cy, w, h }] (не больше 20)
  function findSignHints(doc) {
    var out = [], chain = Promise.resolve();
    for (var i = 0; i < doc.numPages; i++) {
      (function (pi) {
        chain = chain.then(function () { return doc.getPage(pi + 1); }).then(function (page) {
          return page.getTextContent().then(function (tc) {
            tc.items.forEach(function (it) {
              if (!it || !signHintMatch(it.str)) return;
              var h = hintPlace({ str: it.str, x: it.transform[4], y: it.transform[5], width: it.width || 0,
                height: it.height || Math.abs(it.transform[3]) || 10 }, page.view);
              h.page = pi;
              out.push(h);
            });
          });
        });
      })(i);
    }
    return chain.then(function () { return out.slice(0, 20); });
  }
  // фото (байты JPEG или PNG) → одностраничный PDF A4 (фото вписано с полями)
  function imageToPdf(imgU8, mime) {
    return ensureLibs().then(function () {
      return window.PDFLib.PDFDocument.create();
    }).then(function (pdf) {
      var emb = /png/i.test(mime || '') ? pdf.embedPng(imgU8) : pdf.embedJpg(imgU8);
      return emb.then(function (img) {
        var g = photoPage(img.width, img.height);
        var page = pdf.addPage([g.pw, g.ph]);
        page.drawImage(img, { x: g.x, y: g.y, width: g.w, height: g.h });
        deflateRaw(pdf);
        return pdf.save();
      });
    });
  }
```

- [ ] **Step 3: Экспорт и уровень API** — в `return {`: `apiLevel: 4,` (комментарий: `// 4 = документы: места на любой странице с поворотом, loadDoc / renderDocPage / findSignHints / imageToPdf, v6.16`) и

```js
    loadDoc: loadDoc,
    renderDocPage: renderDocPage,
    findSignHints: findSignHints,
    imageToPdf: imageToPdf,
```

- [ ] **Step 4: Прогон стенда**

Run: `node .spike/e2e/run616.cjs D1,D2`
Expected: `ИТОГО 11/11`, без «ОШИБКИ СТРАНИЦЫ».

- [ ] **Step 5: Регрессия табелей**

Run: `node .spike/e2e/run614.cjs` и `node .spike/e2e/runtests.cjs`
Expected: стенд v6.14 — тот же итог, что в базе (Task 0 Step 4); тесты `PASS (N+43)/(N+43)`.

- [ ] **Step 6: Коммит**

```bash
git add js/timesheet-sign.js
git commit -m "v6.16: модуль подписи — места на любой странице с поворотом, показ страниц, подсказки, фото в PDF

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 6: app.js — табели не видят документов; общий путь подписей принимает документ

**Files:**
- Modify: `js/app.js` (строки — по состоянию v6.15; искать по тексту)

- [ ] **Step 1: `tsName`** (~794):

```js
  function tsName(t) {
    if (t && t.kind === 'doc') return String(t.title || t.fileName || t.id || '');
    return String((t && (t.fileName || t.id)) || '');
  }
```

- [ ] **Step 2: Бейдж «Табели» и новый бейдж «Документы»** в `renderNav` (~340–349):

```js
    var tsList = typeof C.tsOnly === 'function' ? C.tsOnly(timesheets) : timesheets;
    var tsCount = 0, tsSeen = {};
    tsList.forEach(function (t) {
      if (tsSeen[t.month]) return;
      tsSeen[t.month] = true;
      if (C.timesheetGroupStatus(C.timesheetsOfMonth(tsList, t.month)) === 'full') tsCount++;
    });
    var badgeT = $('#badge-timesheets');
    if (badgeT) { badgeT.textContent = tsCount; badgeT.style.display = tsCount ? '' : 'none'; }
    // бейдж документов: сколько ждут подписей
    var badgeD = $('#badge-docs');
    if (badgeD) {
      var dn = typeof C.docsOnly === 'function'
        ? C.docsOnly(timesheets).filter(function (d) { return C.docStatus(d) === 'waiting'; }).length : 0;
      badgeD.textContent = dn; badgeD.style.display = dn ? '' : 'none';
    }
```

- [ ] **Step 3: `renderTimesheets`** (~854–874) — работать со списком табелей без документов:

```js
  function renderTimesheets(content) {
    var btnUp = el('button', 'btn btn-upload', '⬆ Загрузить табель (PDF)');
    btnUp.addEventListener('click', function () { $('#ts-file-input').click(); });
    content.appendChild(btnUp);
    var list = C.tsOnly(timesheets); // документы — на своей вкладке

    if (!list.length) {
      content.appendChild(el('div', 'empty', 'Табелей пока нет. Загрузите присланный Матав PDF.'));
      return;
    }
    // …(комментарий о двух бланках — без изменений)…
    var months = [], seen = {};
    list.slice().sort(function (a, b) { return a.month < b.month ? 1 : -1; }).forEach(function (t) {
      if (!seen[t.month]) { seen[t.month] = true; months.push(t.month); }
    });
    months.forEach(function (month) {
      var mates = C.timesheetsOfMonth(list, month);
      content.appendChild(mates.length > 1 ? tsGroupCard(month, mates) : tsSingleCard(mates[0]));
    });
  }
```

- [ ] **Step 4: Дубликат при загрузке табеля** (~1836): `var dup = C.tsOnly(timesheets).filter(function (t) { return t.fileHash === fileHash; })[0];`

- [ ] **Step 5: `tsFreshen` без месяца** (~1209, последняя строка функции):

```js
      // документ (month == null) — только его собственная запись
      return tsAdoptCloudSigs(month ? C.timesheetsOfMonth(timesheets, month) : jobs.map(function (j) { return j.t; }));
```

- [ ] **Step 6: Документ не получает отметку `claims`**

В `tsHealFromSigs` (~1337): `if (j.t.kind !== 'doc') p.claims = j.claims; // документ — «по местам» по kind, отметка Claims ему не нужна`

В `tsCommitSigned` (~1634): `if (cur.kind !== 'doc') patch.claims = job.claims;`

- [ ] **Step 7: `tsSentPatch`** (~1977):

```js
      sentKey: fileKey || (typeof C.timesheetRecordKey === 'function'
        ? C.timesheetRecordKey(t, typeof C.tsPerPlace === 'function' ? C.tsPerPlace(t) : t.claims === true) : t.sigKey) || undefined };
```

- [ ] **Step 8: `tsShowPreview` с многостраничной отрисовкой** (~1143) — заменить вызов отрисовки:

```js
    // страницы прошлого многостраничного предпросмотра (документ) — убрать
    Array.prototype.slice.call(document.querySelectorAll('#modal-ts-preview .doc-preview-page'))
      .forEach(function (c) { c.parentNode.removeChild(c); });
    var cv0 = $('#ts-preview-canvas');
    cv0.style.width = ''; cv0.style.height = '';
    // opts.renderFn — своя отрисовка (документ: все страницы, см. js/docs.js)
    var drawn = opts.renderFn ? opts.renderFn(signedU8, cv0) : window.MetapelTimesheet.render(signedU8, cv0, 1.5);
    drawn.then(function () {
      if (opts.renderFn) return;
      // на невысоком экране бланк не помещается — показываем таблицу с подписями, а не шапку
      if (wrap && cv0.clientHeight > wrap.clientHeight + 20) wrap.scrollTop = Math.round(cv0.clientHeight * 0.2);
    }).catch(function (e) { appAlert('Предпросмотр не отрисовался: ' + errText(e)); });
```

- [ ] **Step 9: Маршрут вкладки** в `render()` (~308):

```js
    else if (activeTab === 'timesheets') renderTimesheets(content);
    else if (activeTab === 'docs') { if (window.MetapelDocs) window.MetapelDocs.render(content); }
```

- [ ] **Step 10: Поле настроек** — в разделе «📧 Отправка табелей в Матав (EmailJS)» после `emailjs.testRecipient`:

```js
        { path: 'emailjs.testRecipient', label: 'Тестовый получатель («Тестовая отправка» шлёт только сюда)', type: 'text',
          placeholder: 'свой@адрес' },
        { path: 'emailjs.docsRecipient', label: 'E-mail для документов (кнопка «Прислать мне на почту»)', type: 'text',
          placeholder: 'пусто — на тестового получателя' }
```

- [ ] **Step 11: `window.MetapelAppKit`** — перед `document.addEventListener('DOMContentLoaded', init);`:

```js
  // Общие части подписания и интерфейса для вкладки «Документы» (js/docs.js). Список
  // явный — граница между файлами: docs.js пользуется только этим.
  window.MetapelAppKit = {
    settings: function () { return settings; },
    timesheets: function () { return timesheets; },
    today: today, $: $, el: el, esc: esc,
    appAlert: appAlert, appConfirm: appConfirm, showToast: showToast,
    reloadData: reloadData, render: render, runSync: runSync, updateScrollLock: updateScrollLock,
    errText: errText, openFingerSign: openFingerSign, tsSignSeries: tsSignSeries, tsShowPreview: tsShowPreview,
    tsSetLive: tsSetLive, tsClearLive: tsClearLive, tsLivePending: tsLivePending,
    tsBusy: tsBusy, tsSetBusy: tsSetBusy, tsReadSigs: tsReadSigs, tsCheckSigs: tsCheckSigs,
    tsSignItem: tsSignItem, tsBuildSigned: tsBuildSigned, tsSaveSignedGroup: tsSaveSignedGroup,
    tsFreshen: tsFreshen, tsRefreshSigs: tsRefreshSigs, tsHealFromSigs: tsHealFromSigs,
    tsModulesFresh: tsModulesFresh, TS_STALE: TS_STALE, tsSignErrorText: tsSignErrorText,
    tsInkColor: tsInkColor, tsSentPatch: tsSentPatch, tsShrinkIfBig: tsShrinkIfBig, tsLoadEmailJS: tsLoadEmailJS,
    tsParseRecipients: tsParseRecipients, tsIsEmail: tsIsEmail, tsSendBusy: tsSendBusy,
    setSendingUntil: function (t) { tsSendingUntil = t; },
    tsSyncedNow: tsSyncedNow, tsNotSyncedText: tsNotSyncedText, findTimesheet: findTimesheet, tsName: tsName
  };
```

- [ ] **Step 12: Прогоны** — `node .spike/e2e/runtests.cjs` → `PASS`; `node .spike/e2e/run614.cjs` → итог как в базе (Task 0 Step 4).

- [ ] **Step 13: Коммит**

```bash
git add js/app.js
git commit -m "v6.16: табели не видят документов; общий путь подписей принимает документ; MetapelAppKit

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 7: Разметка страницы — вкладка, окно разметки, стили, service worker

**Files:**
- Modify: `index.html`, `css/styles.css`, `sw.js`

- [ ] **Step 1: `index.html`** — вкладка после «Табели»:

```html
      <button class="tab" data-tab="docs">✍️ Документы<span id="badge-docs" style="display:none">0</span></button>
```

После `#ts-file-input`:

```html
  <input type="file" id="doc-file-input" accept="application/pdf,image/jpeg,image/png" style="display:none">
```

Перед `<script src="js/env.js">` (после последнего окна):

```html
  <!-- разметка мест подписи документа (вкладка «Документы», js/docs.js) -->
  <div class="modal" id="modal-doc-markup">
    <div class="modal-box modal-box-wide">
      <h2>✍️ Места подписей</h2>
      <label class="doc-title-label">Название документа
        <input type="text" id="doc-title" maxlength="80">
      </label>
      <div class="hint">Коснитесь страницы там, где нужна подпись, и выберите, чья она. Рамку можно передвинуть, растянуть за уголок или убрать крестиком.</div>
      <div class="doc-stage-wrap" id="doc-stage-wrap">
        <div class="doc-stage" id="doc-stage">
          <canvas id="doc-canvas"></canvas>
          <div class="doc-overlay" id="doc-overlay"></div>
          <div class="doc-menu" id="doc-menu" style="display:none"></div>
        </div>
      </div>
      <div class="doc-pager">
        <button class="btn btn-light" id="doc-prev" type="button">◀</button>
        <span id="doc-page-label">стр. 1 из 1</span>
        <button class="btn btn-light" id="doc-next" type="button">▶</button>
      </div>
      <div class="doc-count" id="doc-count"></div>
      <div class="modal-actions">
        <button class="btn btn-pay" id="doc-save" type="button">💾 Сохранить документ</button>
        <button class="btn btn-undo" id="doc-cancel" type="button">Отмена</button>
      </div>
    </div>
  </div>
```

После `<script src="js/app.js"></script>`: `<script src="js/docs.js"></script>`

- [ ] **Step 2: `css/styles.css`** — бейдж: `#badge-due, #badge-timesheets, #badge-docs {`; в конец файла:

```css
/* ---------- вкладка «Документы» (v6.16) ---------- */
.ts-waiting { background: #fef3c7; color: var(--amber); }
.doc-title-label { display: block; font-size: 17px; margin: 6px 0; }
.doc-title-label input { display: block; width: 100%; box-sizing: border-box; font-size: 18px; padding: 8px 10px;
  margin-top: 4px; border: 1px solid #cbd5e1; border-radius: 8px; }
.doc-stage-wrap { max-height: max(220px, calc(var(--modal-max, 92vh) - 340px)); overflow: auto; border: 1px solid #cbd5e1;
  border-radius: 10px; background: #f1f5f9; margin: 8px 0; -webkit-overflow-scrolling: touch; }
.doc-stage { position: relative; margin: 0 auto; }
#doc-canvas { display: block; }
.doc-overlay { position: absolute; left: 0; top: 0; right: 0; bottom: 0; touch-action: none; }
.doc-place { position: absolute; box-sizing: border-box; border: 2px solid; border-radius: 4px; touch-action: none; }
.doc-place.care { border-color: #1d4ed8; background: rgba(29, 78, 216, 0.10); }
.doc-place.fam { border-color: #000; background: rgba(0, 0, 0, 0.08); }
.doc-place.hint { border: 2px dashed #d97706; background: rgba(217, 119, 6, 0.10); }
.doc-place .doc-who { position: absolute; left: 0; top: -22px; font-size: 13px; white-space: nowrap; background: #fff;
  padding: 0 4px; border-radius: 4px; pointer-events: none; }
.doc-place .doc-x { position: absolute; right: -13px; top: -13px; width: 26px; height: 26px; border-radius: 13px; border: none;
  background: #dc2626; color: #fff; font-size: 16px; line-height: 26px; padding: 0; cursor: pointer; }
.doc-place .doc-rs { position: absolute; right: -9px; bottom: -9px; width: 18px; height: 18px; border-radius: 4px; background: #475569; }
.doc-menu { position: absolute; z-index: 5; display: flex; flex-direction: column; gap: 6px; background: #fff;
  border: 1px solid #cbd5e1; border-radius: 10px; padding: 8px; box-shadow: 0 6px 20px rgba(0, 0, 0, 0.2); }
.doc-menu .btn { min-height: 44px; font-size: 17px; padding: 6px 12px; white-space: nowrap; }
.doc-pager { display: flex; align-items: center; justify-content: center; gap: 12px; font-size: 17px; }
.doc-pager .btn { width: auto; min-height: 44px; padding: 6px 18px; font-size: 18px; }
.doc-count { font-size: 16px; color: var(--muted); text-align: center; margin: 4px 0; }
.doc-frag { display: block; max-width: 100%; margin: 8px auto 0; border: 1px solid #cbd5e1; border-radius: 6px; }
.doc-preview-page { display: block; width: 100%; height: auto; margin-top: 8px; }
```

- [ ] **Step 3: `sw.js`** — `var CACHE = CACHE_FAMILY + (STAGE ? 'v64' : 'v53');`; в `SHELL` после `'js/app.js',` — `'js/docs.js',`.

- [ ] **Step 4: Коммит** (страница ещё не грузится без `js/docs.js` — его создаёт Task 8; коммитить вместе с Task 8 Step 6).

---

### Task 8: docs.js — каркас, список, карточка, «Отослано», удаление

**Files:**
- Create: `js/docs.js`

- [ ] **Step 1: Файл с каркасом и списком**

```js
/*
 * Вкладка «Документы» (v6.16): произвольные документы на подпись Джамшиду и Григорию.
 * Документ — запись архива табелей с kind: 'doc' (calc.js, раздел «документы»;
 * docs/specs/2026-12-17-documents-signing-design.md). Хранение, синхронизация, подписи
 * «по местам», сохранение с CAS — общие с табелями: app.js отдаёт их через
 * window.MetapelAppKit. Здесь — экран вкладки, загрузка, разметка мест, подписание,
 * скачивание / «Поделиться», письмо себе, «Отослано», удаление.
 */
window.MetapelDocs = (function () {
  'use strict';
  var C = window.MetapelCalc, S = window.MetapelStore;
  function K() { return window.MetapelAppKit; }
  function T() { return window.MetapelTimesheet; }

  var LABELS = { waiting: 'ждёт подписей', full: 'подписан', sent: 'отослан' };
  var ROLE_NAME = { care: 'Джамшид', fam: 'Григорий' };
  var ROLE_GEN = { care: 'Джамшида', fam: 'Григория' };
  var MAX_BYTES = 4 * 1024 * 1024;           // предел PDF после сжатия
  var PLACE_W = 110, PLACE_H = 35;           // новая рамка, pt
  var MIN_W = 40, MIN_H = 15;                // меньше рамку не сжать, pt

  // свежие ли модули (после выкатки старая копия из кэша браузера подписала бы не так)
  function fresh() {
    var k = K(), t = T();
    return !!(k && k.tsModulesFresh() && t && (t.apiLevel || 0) >= 4 && typeof t.renderDocPage === 'function' &&
      typeof C.docStatus === 'function' && typeof C.docSlots === 'function');
  }
  function docs() { return C.docsOnly(K().timesheets()); }

  // ---------- список ----------
  function render(content) {
    var k = K();
    var up = k.el('button', 'btn btn-upload', '⬆ Загрузить документ (PDF или фото)');
    up.addEventListener('click', function () { document.getElementById('doc-file-input').click(); });
    content.appendChild(up);
    var list = docs();
    if (!list.length) {
      content.appendChild(k.el('div', 'empty', 'Документов пока нет. Загрузите PDF или фото документа, который нужно подписать.'));
      return;
    }
    list.forEach(function (d) { content.appendChild(card(d)); });
  }
  function progressText(d) {
    var p = C.docProgress(d);
    return ['care', 'fam'].filter(function (r) { return p[r].need > 0; })
      .map(function (r) { return ROLE_NAME[r] + ' ' + p[r].done + '/' + p[r].need; }).join(' · ');
  }
  function btn(label, cls, fn) {
    var b = K().el('button', 'btn ' + cls + ' ts-act', label);
    b.addEventListener('click', fn);
    return b;
  }
  function card(d) {
    var k = K(), st = C.docStatus(d), p = C.docProgress(d);
    var c = k.el('div', 'card paid-card');
    var head = k.el('div', 'card-head'), left = k.el('div', 'card-left');
    left.appendChild(k.el('div', 'card-title', '✍️ ' + k.esc(k.tsName(d))));
    left.appendChild(k.el('div', 'card-due', 'загружен ' + C.fmtDate(d.uploadedDate)));
    left.appendChild(k.el('div', 'ts-progress', k.esc(progressText(d))));
    head.appendChild(left);
    head.appendChild(k.el('div', 'ts-chip ts-' + st, LABELS[st]));
    c.appendChild(head);
    var acts = k.el('div', 'ts-actions');
    if (p.care.need && p.care.done < p.care.need) acts.appendChild(btn('✍ Подписать — Джамшид', 'btn-pay', function () { sign(d.id, 'care'); }));
    if (p.fam.need && p.fam.done < p.fam.need) acts.appendChild(btn('✍ Подписать — Григорий', 'btn-give-gift', function () { sign(d.id, 'fam'); }));
    if (st === 'full' || st === 'sent') {
      acts.appendChild(btn('⬇ Скачать / Поделиться', 'btn-light', function () { download(d.id); }));
      acts.appendChild(btn('📧 Прислать мне на почту', 'btn-light', function () { mailMe(d.id); }));
    }
    if (st === 'full') acts.appendChild(btn('✓ Отметить «Отослано»', 'btn-light', function () { markSent(d.id); }));
    if (st === 'sent') acts.appendChild(k.el('div', 'card-due', 'отослан ' + C.fmtDate(d.sentDate)));
    acts.appendChild(btn('🗑 Удалить документ', 'btn-undo', function () { remove(d.id); }));
    c.appendChild(acts);
    return c;
  }

  // ---------- «Отослано», удаление ----------
  function markSent(id) {
    var k = K(), d = k.findTimesheet(id);
    if (!d) return;
    k.appConfirm('Отметить документ «' + k.tsName(d) + '» как отосланный (вы переслали его адресату)?', '✓ Отослано', function () {
      var cur = k.findTimesheet(id);
      if (!cur) return;
      S.updateTimesheet(id, k.tsSentPatch(cur, null));
      k.reloadData(); k.render(); k.showToast('✓ Отмечено: отослано'); k.runSync();
    });
  }
  function remove(id) {
    var k = K(), d = k.findTimesheet(id);
    if (!d) return;
    var st = C.docStatus(d), any = d.caregiverSigned || d.familySigned;
    k.appConfirm('Удалить документ «' + k.tsName(d) + '»?' +
      (st === 'full' ? '\nОн подписан, но не отмечен отосланным — подписи пропадут с карточки.'
        : any ? '\nЕго подписи пропадут с карточки.' : '') +
      '\nФайлы в архиве не удаляются.', '🗑 Удалить', function () {
      S.deleteTimesheet(id);
      k.reloadData(); k.render(); k.showToast('Документ удалён'); k.runSync();
    });
  }

  // ---------- загрузка, разметка, подписание, скачивание, письмо — Task 9–12 ----------
  function sign() {}
  function download() {}
  function mailMe() {}

  function init() {
    // обработчики загрузки и разметки — Task 9–10
  }
  document.addEventListener('DOMContentLoaded', init);
  return { render: render };
})();
```

- [ ] **Step 2: Версия приложения** — в `js/app.js`:

```js
  var APP_VERSION = '6.16 от 18.12.2026 (вкладка «Документы» — подписание любых документов)';
```
(дату поправить на день выкатки на stage.)

- [ ] **Step 3: Проверка в браузере** — `preview_start {name: "static"}` уже запущен; открыть `http://localhost:8123/`, `read_console_messages {onlyErrors: true}` → ошибок нет; клик по вкладке «Документы» (`find "Документы"` → `computer left_click`) → `get_page_text` содержит «Документов пока нет».

- [ ] **Step 4: Прогоны** — `runtests.cjs` → `PASS`; `run614.cjs` → как в базе; `run616.cjs D1,D2` → `11/11`.

- [ ] **Step 5: Коммит (вместе с Task 7)**

```bash
git add index.html css/styles.css sw.js js/docs.js js/app.js
git commit -m "v6.16: вкладка «Документы» — список, карточки, «Отослано», удаление; окно разметки и стили

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 9: docs.js — загрузка файла

**Files:**
- Modify: `js/docs.js`

- [ ] **Step 1: Загрузка** — заменить строку-комментарий `// ---------- загрузка, разметка, …` на блок (заглушки `sign/download/mailMe` пока оставить):

```js
  // ---------- загрузка ----------
  var uploadingUntil = 0;
  function readU8(file) {
    return new Promise(function (res, rej) {
      var r = new FileReader();
      r.onload = function () { res(new Uint8Array(r.result)); };
      r.onerror = function () { rej(new Error('Не удалось прочитать файл «' + file.name + '»')); };
      r.readAsArrayBuffer(file);
    });
  }
  // Фото → JPEG не больше 2000 px по длинной стороне (браузер сам разворачивает фото
  // по EXIF; заодно меньше размер) → одностраничный PDF A4
  function photoToPdf(file) {
    return new Promise(function (res, rej) {
      var url = URL.createObjectURL(file), img = new Image();
      img.onload = function () {
        try {
          var k = Math.min(1, 2000 / Math.max(img.naturalWidth, img.naturalHeight));
          var cv = document.createElement('canvas');
          cv.width = Math.max(1, Math.round(img.naturalWidth * k));
          cv.height = Math.max(1, Math.round(img.naturalHeight * k));
          var g = cv.getContext('2d');
          g.fillStyle = '#fff'; g.fillRect(0, 0, cv.width, cv.height);
          g.drawImage(img, 0, 0, cv.width, cv.height);
          URL.revokeObjectURL(url);
          res(T().u8FromDataUrl(cv.toDataURL('image/jpeg', 0.85)));
        } catch (e) { URL.revokeObjectURL(url); rej(e); }
      };
      img.onerror = function () { URL.revokeObjectURL(url); rej(new Error('фото не открылось')); };
      img.src = url;
    }).then(function (jpg) { return T().imageToPdf(jpg, 'image/jpeg'); });
  }
  function onFile(file) {
    var k = K();
    if (!window.MetapelSync.isOn(k.settings())) { k.appAlert('Архив не настроен (нет токена) — документ негде хранить. Сообщите Льву.'); return; }
    if (!fresh()) { k.appAlert(k.TS_STALE); return; }
    if (Date.now() < uploadingUntil) { k.showToast('Подождите — загружается предыдущий документ…'); return; }
    var mime = String(file.type || '').toLowerCase(), name = String(file.name || 'document');
    var isPdf = mime === 'application/pdf' || /\.pdf$/i.test(name);
    var isImg = /^image\/(jpeg|png)$/.test(mime) || /\.(jpe?g|png)$/i.test(name);
    if (!isPdf && !isImg) { k.appAlert('Нужен PDF или фото (JPG, PNG). Файл «' + name + '» не подходит.'); return; }
    uploadingUntil = Date.now() + 2 * 60000;
    function done() { uploadingUntil = 0; }
    var base = name.replace(/\.[^.]+$/, '');
    var fileHash = null;
    k.showToast('Читаю документ…');
    readU8(file).then(function (src) {
      // отпечаток — по ИСХОДНОМУ файлу: повторная загрузка того же файла узнаётся
      // (собранный PDF фото каждый раз другой — в нём дата создания)
      fileHash = C.hashString(T().bytesToDataUrl(src, 'application/octet-stream').split(',')[1]);
      var dup = docs().filter(function (d) { return d.fileHash === fileHash; })[0];
      if (dup) { var e = new Error('dup'); e.dup = dup; throw e; }
      return isPdf ? src : photoToPdf(file);
    }).then(function (u8) {
      if (!u8 || !u8.length) throw new Error('pdf file is empty');
      // сначала — открывается ли (пароль, битый файл, нет страниц)
      return T().loadDoc(u8).then(function (doc) {
        var n = doc.numPages;
        doc.destroy();
        if (!(n >= 1)) throw new Error('invalid pdf: нет страниц');
        return T().shrink(u8).then(function (small) { return small.length < u8.length ? small : u8; }, function () { return u8; });
      });
    }).then(function (u8) {
      if (u8.length > MAX_BYTES) {
        done();
        k.appAlert('Файл слишком большой (' + (u8.length / 1048576).toFixed(1) + ' МБ, можно до 4 МБ). ' +
          'Уменьшите его (например, отсканируйте в меньшем разрешении) и загрузите снова.');
        return;
      }
      return T().loadDoc(u8).then(function (doc) {
        done();
        openMarkup({ u8: u8, dataUrl: T().bytesToDataUrl(u8, 'application/pdf'), fileHash: fileHash, doc: doc,
          fileName: isPdf ? name : base + '.pdf', title: base.slice(0, 80) });
      });
    }).catch(function (e) {
      done();
      if (e && e.dup) { k.appAlert('Этот документ уже загружен — «' + k.tsName(e.dup) + '». Повторно загружать не нужно.'); return; }
      k.appAlert('Не удалось открыть документ: ' + k.errText(e) + '\nЗагрузите его ещё раз.');
    });
  }
  function openMarkup() {} // Task 10
```

- [ ] **Step 2: Обработчик выбора файла** — в `init()`:

```js
  function init() {
    var inp = document.getElementById('doc-file-input');
    if (!inp) return;
    inp.addEventListener('change', function (e) {
      var file = e.target.files && e.target.files[0];
      e.target.value = ''; // позволить повторный выбор того же файла
      if (file) onFile(file);
    });
  }
```

- [ ] **Step 3: Проверка в браузере** — на `http://localhost:8123/` вкладка «Документы», `javascript_tool`:

```js
var dt = new DataTransfer(); dt.items.add(new File([new TextEncoder().encode('hello')], 'note.txt', { type: 'text/plain' }));
var i = document.getElementById('doc-file-input'); i.files = dt.files; i.dispatchEvent(new Event('change')); 'ok'
```
Затем `get_page_text` → есть «Нужен PDF или фото». (Без токена архива ответ будет «Архив не настроен» — тоже правильно; полная проверка — на стенде D10.)

- [ ] **Step 4: Коммит**

```bash
git add js/docs.js
git commit -m "v6.16: документы — загрузка PDF и фото (проверки, сжатие, предел 4 МБ, повтор)

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 10: docs.js — экран разметки и сохранение документа

**Files:**
- Modify: `js/docs.js`

- [ ] **Step 1: Разметка** — заменить заглушку `function openMarkup() {}`:

```js
  // ---------- разметка мест ----------
  // M — открытая разметка: { u8, dataUrl, fileHash, fileName, doc, page, vp, places, nextId }
  // место: { id, page, cx, cy, w, h, signer: 'care' | 'fam' | null (подсказка) }
  var M = null, drag = null, saving = false;

  function openMarkup(o) {
    var k = K();
    M = o; M.page = 0; M.places = []; M.nextId = 1; M.vp = null;
    document.getElementById('doc-title').value = o.title;
    hideMenu();
    document.getElementById('modal-doc-markup').classList.add('open');
    k.updateScrollLock();
    drawPage();
    T().findSignHints(o.doc).then(function (hints) {
      if (M !== o) return;
      hints.forEach(function (h) {
        o.places.push({ id: o.nextId++, page: h.page, cx: h.cx, cy: h.cy, w: h.w, h: h.h, signer: null });
      });
      drawFrames();
    }, function () { /* подсказки — не обязательны */ });
  }
  function closeMarkup() {
    if (M && M.doc) { try { M.doc.destroy(); } catch (e) { /* уже закрыт */ } }
    M = null; drag = null;
    hideMenu();
    document.getElementById('modal-doc-markup').classList.remove('open');
    K().updateScrollLock();
  }
  function cancelMarkup() {
    if (M && M.places.some(function (p) { return p.signer; })) {
      K().appConfirm('Не сохранять документ? Отмеченные места пропадут.', 'Да, не сохранять', closeMarkup,
        { noLabel: 'Нет, вернуться к разметке' });
      return;
    }
    closeMarkup();
  }
  function stageWidth() {
    var wrap = document.getElementById('doc-stage-wrap');
    return Math.max(240, (wrap.clientWidth || 600) - 2);
  }
  function drawPage() {
    if (!M) return;
    var o = M;
    document.getElementById('doc-page-label').textContent = 'стр. ' + (o.page + 1) + ' из ' + o.doc.numPages;
    document.getElementById('doc-prev').disabled = o.page <= 0;
    document.getElementById('doc-next').disabled = o.page >= o.doc.numPages - 1;
    hideMenu();
    T().renderDocPage(o.doc, o.page, document.getElementById('doc-canvas'), stageWidth()).then(function (vp) {
      if (!vp || M !== o) return;
      o.vp = vp;
      var st = document.getElementById('doc-stage');
      st.style.width = vp.width + 'px'; st.style.height = vp.height + 'px';
      drawFrames();
    }).catch(function (e) { K().appAlert('Страница не отрисовалась: ' + K().errText(e)); });
  }
  // место → прямоугольник на экране (CSS-пиксели от угла страницы)
  function viewRect(p, vp) {
    var c = vp.convertToViewportPoint(p.cx, p.cy), w = p.w * vp.scale, h = p.h * vp.scale;
    return { left: c[0] - w / 2, top: c[1] - h / 2, w: w, h: h };
  }
  // прямоугольник на экране → центр в координатах страницы, размер — в pt (как на экране)
  function fromView(r, vp) {
    var c = vp.convertToPdfPoint(r.left + r.w / 2, r.top + r.h / 2);
    return { cx: c[0], cy: c[1], w: r.w / vp.scale, h: r.h / vp.scale };
  }
  function clampRect(r, vp) {
    r.w = Math.max(MIN_W * vp.scale, Math.min(r.w, vp.width));
    r.h = Math.max(MIN_H * vp.scale, Math.min(r.h, vp.height));
    r.left = Math.max(0, Math.min(vp.width - r.w, r.left));
    r.top = Math.max(0, Math.min(vp.height - r.h, r.top));
    return r;
  }
  function placeById(id) {
    for (var i = 0; i < M.places.length; i++) if (M.places[i].id === id) return M.places[i];
    return null;
  }
  function drawFrames() {
    var ov = document.getElementById('doc-overlay'), o = M;
    ov.innerHTML = '';
    if (!o || !o.vp) return;
    o.places.filter(function (p) { return p.page === o.page; }).forEach(function (p) {
      var r = viewRect(p, o.vp), f = document.createElement('div');
      f.className = 'doc-place ' + (p.signer || 'hint');
      f.style.left = r.left + 'px'; f.style.top = r.top + 'px';
      f.style.width = r.w + 'px'; f.style.height = r.h + 'px';
      f.setAttribute('data-id', p.id);
      f.innerHTML = '<span class="doc-who">' + (p.signer ? ROLE_NAME[p.signer] : 'подпись здесь?') + '</span>' +
        (p.signer ? '<button class="doc-x" type="button" aria-label="Убрать">×</button><span class="doc-rs"></span>' : '');
      ov.appendChild(f);
    });
    var c = 0, g = 0;
    o.places.forEach(function (p) { if (p.signer === 'care') c++; if (p.signer === 'fam') g++; });
    document.getElementById('doc-count').textContent = c + g
      ? 'Мест подписи: ' + (c + g) + ' (Джамшид ' + c + ', Григорий ' + g + ')' : 'Мест подписи пока нет';
  }
  function ovPoint(e) {
    var r = document.getElementById('doc-overlay').getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  }
  function onDown(e) {
    if (!M || !M.vp) return;
    var t = e.target, frame = t.closest ? t.closest('.doc-place') : null, pt = ovPoint(e);
    if (t.classList.contains('doc-x') && frame) { e.preventDefault(); removePlace(+frame.getAttribute('data-id')); return; }
    hideMenu();
    if (frame) {
      var p = placeById(+frame.getAttribute('data-id'));
      if (!p) return;
      drag = { id: p.id, mode: t.classList.contains('doc-rs') ? 'resize' : 'move', x0: pt.x, y0: pt.y,
        r0: viewRect(p, M.vp), moved: false, hint: !p.signer };
    } else {
      drag = { mode: 'tap', x0: pt.x, y0: pt.y, moved: false };
    }
    try { document.getElementById('doc-overlay').setPointerCapture(e.pointerId); } catch (x) { /* синтетическое событие */ }
    e.preventDefault();
  }
  function onMove(e) {
    if (!drag || !M || !M.vp) return;
    var pt = ovPoint(e), dx = pt.x - drag.x0, dy = pt.y - drag.y0;
    if (!drag.moved && Math.abs(dx) + Math.abs(dy) < 6) return;
    drag.moved = true;
    if (drag.mode === 'tap') return;
    var p = placeById(drag.id);
    if (!p) return;
    var r = { left: drag.r0.left, top: drag.r0.top, w: drag.r0.w, h: drag.r0.h };
    if (drag.mode === 'move') { r.left += dx; r.top += dy; } else { r.w += dx; r.h += dy; }
    var g = fromView(clampRect(r, M.vp), M.vp);
    p.cx = g.cx; p.cy = g.cy; p.w = g.w; p.h = g.h;
    drawFrames();
    e.preventDefault();
  }
  function onUp() {
    if (!drag || !M) return;
    var d = drag;
    drag = null;
    if (d.moved) return;
    if (d.mode === 'tap') showMenu(d.x0, d.y0, null);
    else if (d.hint) showMenu(d.x0, d.y0, d.id);
  }
  function showMenu(x, y, hintId) {
    var k = K(), menu = document.getElementById('doc-menu');
    menu.innerHTML = '';
    function item(label, cls, fn) {
      var b = k.el('button', 'btn ' + cls, label);
      b.type = 'button';
      b.addEventListener('click', function (ev) { ev.stopPropagation(); hideMenu(); fn(); });
      menu.appendChild(b);
    }
    item('✍ Подпись Джамшида', 'btn-pay', function () { setPlace(x, y, hintId, 'care'); });
    item('✍ Подпись Григория', 'btn-give-gift', function () { setPlace(x, y, hintId, 'fam'); });
    item(hintId ? 'Убрать подсказку' : 'Отмена', 'btn-light', function () { if (hintId) removePlace(hintId); });
    menu.style.display = 'flex';
    var st = document.getElementById('doc-stage');
    menu.style.left = Math.max(0, Math.min(st.clientWidth - menu.offsetWidth, x - menu.offsetWidth / 2)) + 'px';
    menu.style.top = Math.max(0, Math.min(st.clientHeight - menu.offsetHeight, y + 12)) + 'px';
  }
  function hideMenu() {
    var m = document.getElementById('doc-menu');
    if (m) { m.style.display = 'none'; m.innerHTML = ''; }
  }
  function setPlace(x, y, hintId, signer) {
    if (!M || !M.vp) return;
    if (hintId) { var h = placeById(hintId); if (h) h.signer = signer; drawFrames(); return; }
    if (M.places.filter(function (p) { return p.signer; }).length >= C.DOC_MAX_PLACES) {
      K().appAlert('На одном документе — не больше ' + C.DOC_MAX_PLACES + ' мест подписи.');
      return;
    }
    var w = PLACE_W * M.vp.scale, h2 = PLACE_H * M.vp.scale;
    var g = fromView(clampRect({ left: x - w / 2, top: y - h2 / 2, w: w, h: h2 }, M.vp), M.vp);
    M.places.push({ id: M.nextId++, page: M.page, cx: g.cx, cy: g.cy, w: g.w, h: g.h, signer: signer });
    drawFrames();
  }
  function removePlace(id) {
    if (!M) return;
    M.places = M.places.filter(function (p) { return p.id !== id; });
    drawFrames();
  }

  // ---------- сохранение документа ----------
  // vx, vy — центр места на странице при масштабе 1 (по нему — порядок мест)
  function withViewCenters(o, chosen) {
    var vps = {}, chain = Promise.resolve();
    chosen.forEach(function (p) {
      if (vps[p.page]) return;
      vps[p.page] = true;
      chain = chain.then(function () { return o.doc.getPage(p.page + 1); })
        .then(function (pg) { vps[p.page] = pg.getViewport({ scale: 1 }); });
    });
    return chain.then(function () {
      return chosen.map(function (p) {
        var v = vps[p.page].convertToViewportPoint(p.cx, p.cy);
        return { page: p.page, vx: v[0], vy: v[1], cx: p.cx, cy: p.cy, w: p.w, h: p.h, signer: p.signer };
      });
    });
  }
  function saveMarkup() {
    var k = K(), o = M;
    if (!o || saving) return;
    var title = String(document.getElementById('doc-title').value || '').trim().slice(0, 80);
    if (!title) { k.appAlert('Введите название документа — по нему вы найдёте его в списке.'); return; }
    var chosen = o.places.filter(function (p) { return p.signer; });
    if (!chosen.length) { k.appAlert('Отметьте хотя бы одно место подписи: коснитесь страницы там, где нужна подпись.'); return; }
    saving = true;
    withViewCenters(o, chosen).then(function (list) {
      var id = 'doc-' + Date.now();
      var rec = { id: id, kind: 'doc', title: title, fileName: o.fileName, fileHash: o.fileHash, uploadedDate: k.today(),
        pages: o.doc.numPages, places: C.docOrderPlaces(list),
        caregiverSigned: false, caregiverSignedDate: null, familySigned: false, familySignedDate: null,
        sentMarked: false, sentDate: null };
      if (!C.docValid(rec)) throw new Error('места подписи записаны с ошибкой');
      k.showToast('Загружаю документ в архив…');
      // сначала PDF в архив, потом карточка (как у табелей: карточки без файла не бывает)
      return window.MetapelSync.putTimesheetFile(k.settings(), id, '', { pdf: o.dataUrl, fileName: o.fileName, kind: 'doc', title: title })
        .then(function () {
          S.addTimesheet(rec);
          saving = false;
          closeMarkup();
          k.reloadData(); k.render();
          k.showToast('PDF в архиве, отправляю карточку в облако…');
          return k.runSync().then(function () {
            if (k.tsSyncedNow()) k.showToast('✓ Документ загружен');
            else k.appAlert(k.tsNotSyncedText('PDF документа в архиве') + ' Повторно загружать не нужно.');
          });
        });
    }).catch(function (e) {
      saving = false;
      k.appAlert('Не удалось сохранить документ: ' + k.errText(e) + '\nПопробуйте ещё раз.');
    });
  }
```

- [ ] **Step 2: Обработчики** — в `init()` после обработчика файла:

```js
    var ov = document.getElementById('doc-overlay');
    ov.addEventListener('pointerdown', onDown);
    ov.addEventListener('pointermove', onMove);
    ov.addEventListener('pointerup', onUp);
    ov.addEventListener('pointercancel', function () { drag = null; });
    document.getElementById('doc-prev').addEventListener('click', function () { if (M && M.page > 0) { M.page--; drawPage(); } });
    document.getElementById('doc-next').addEventListener('click', function () {
      if (M && M.page < M.doc.numPages - 1) { M.page++; drawPage(); }
    });
    document.getElementById('doc-save').addEventListener('click', saveMarkup);
    document.getElementById('doc-cancel').addEventListener('click', cancelMarkup);
    window.addEventListener('resize', function () { if (M) drawPage(); });
```

- [ ] **Step 3: Проверка в браузере (визуально)** — на `http://localhost:8123/` через `javascript_tool` создать синтетический PDF и загрузить (архив в локальном режиме не настроен — поэтому сначала временно подменить проверку: `window.MetapelSync.isOn = function(){return true;}`):

```js
window.MetapelSync.isOn = function () { return true; };
(async function () {
  await MetapelTimesheet.ensureLibs();
  var L = PDFLib, pdf = await L.PDFDocument.create(), f = await pdf.embedFont(L.StandardFonts.Helvetica);
  for (var i = 0; i < 2; i++) { var p = pdf.addPage([595, 842]); p.drawText('Page ' + (i + 1), { x: 60, y: 780, size: 18, font: f }); if (!i) p.drawText('Signature:', { x: 60, y: 300, size: 14, font: f }); }
  var u8 = await pdf.save(), dt = new DataTransfer(); dt.items.add(new File([u8], 'demo.pdf', { type: 'application/pdf' }));
  var inp = document.getElementById('doc-file-input'); inp.files = dt.files; inp.dispatchEvent(new Event('change'));
})(); 'ok'
```
`computer screenshot` → открыто окно «Места подписей», видна страница и оранжевая пунктирная подсказка у «Signature:». Касание пустого места → меню из трёх кнопок; «Подпись Григория» → чёрная рамка с подписью «Григорий»; рамку перетащить (`left_click_drag`) → двигается; ▶ → стр. 2. «Отмена» → вопрос «Не сохранять документ?» → «Да». Перезагрузить страницу (подмена `isOn` сбросится).

- [ ] **Step 4: Коммит**

```bash
git add js/docs.js
git commit -m "v6.16: документы — разметка мест (касание, подсказки, перетаскивание, страницы) и сохранение

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 11: docs.js — подписание

**Files:**
- Modify: `js/docs.js`

- [ ] **Step 1: Подписание** — заменить заглушку `function sign() {}`:

```js
  // ---------- подписание ----------
  // кусочек страницы вокруг каждого места (с красной рамкой) — для окна подписи
  function crop(cv, vp, p) {
    var k = cv.width / vp.width, r = viewRect(p, vp);
    var padX = Math.max(r.w, 120), padY = Math.max(r.h * 1.5, 50);
    var x0 = Math.max(0, r.left - padX), y0 = Math.max(0, r.top - padY);
    var x1 = Math.min(vp.width, r.left + r.w + padX), y1 = Math.min(vp.height, r.top + r.h + padY);
    var ow = Math.max(1, Math.round((x1 - x0) * k)), oh = Math.max(1, Math.round((y1 - y0) * k));
    var s = Math.min(1, 600 / ow), out = document.createElement('canvas');
    out.width = Math.max(1, Math.round(ow * s)); out.height = Math.max(1, Math.round(oh * s));
    var g = out.getContext('2d');
    g.drawImage(cv, x0 * k, y0 * k, ow, oh, 0, 0, out.width, out.height);
    g.strokeStyle = '#dc2626'; g.lineWidth = 3;
    g.strokeRect((r.left - x0) * k * s, (r.top - y0) * k * s, r.w * k * s, r.h * k * s);
    return out.toDataURL('image/jpeg', 0.85);
  }
  function fragments(doc, places) {
    var out = [], pages = {}, chain = Promise.resolve();
    places.forEach(function (p, i) {
      chain = chain.then(function () {
        if (pages[p.page]) return pages[p.page];
        var cv = document.createElement('canvas');
        return T().renderDocPage(doc, p.page, cv, 900).then(function (vp) { pages[p.page] = { cv: cv, vp: vp }; return pages[p.page]; });
      }).then(function (pg) { out[i] = pg.vp ? crop(pg.cv, pg.vp, p) : null; }, function () { out[i] = null; });
    });
    return chain.then(function () { return out; });
  }
  function sign(id, role) {
    var k = K(), settings = k.settings();
    if (!window.MetapelSync.isOn(settings)) { k.appAlert('Архив не настроен (нет токена) — подпись недоступна. Сообщите Льву.'); return; }
    if (k.tsBusy()) { k.showToast('Подождите — идёт подписание…'); return; }
    if (k.tsLivePending()) { k.appAlert('Сначала сохраните (или отмените) уже поставленные подписи — они ещё не сохранены.'); return; }
    if (!fresh()) { k.appAlert(k.TS_STALE); return; }
    var d = k.findTimesheet(id);
    if (!d) return;
    if (!C.docValid(d)) { k.appAlert('Карточка документа «' + k.tsName(d) + '» повреждена — подписывать не буду. Сообщите Льву.'); return; }
    var places = C.docPlacesOf(d, role);
    if (!places.length || C.docProgress(d)[role].done === places.length) return;
    k.tsSetBusy(true);
    k.showToast('Загружаю документ…');
    var job = null;
    Promise.all([
      window.MetapelSync.fetchTimesheetFile(settings, id, ''),
      k.tsReadSigs(d)
    ]).then(function (r) {
      // подписи «по местам» (claims: true в задании — правило сборки; в запись не идёт)
      job = { t: d, u8: T().u8FromDataUrl(r[0].pdf), slots: C.docSlots(d), claims: true, sigs: r[1] };
      // подписи другой роли должны найтись в записи или в архиве — до окон подписи
      k.tsCheckSigs(d, r[1].data, [role === 'care' ? 'fam' : 'care']);
      // подпись, уже поставленная на другом устройстве (запись проиграла гонку), — по архиву
      return k.tsHealFromSigs([job]);
    }).then(function (healed) {
      if (healed) { k.reloadData(); k.render(); k.runSync(); }
      var cur = k.findTimesheet(id);
      if (cur && C.docProgress(cur)[role].done === places.length) {
        k.tsSetBusy(false);
        k.appAlert('Эта подпись уже поставлена (на другом устройстве) — карточка обновлена.');
        return;
      }
      k.showToast('Готовлю окна подписи…');
      return T().loadDoc(job.u8).then(function (doc) {
        return fragments(doc, places).then(function (frags) { doc.destroy(); return frags; });
      }).then(function (frags) {
        k.tsSetBusy(false);
        series(job, role, places, frags);
      });
    }).catch(function (e) {
      k.tsSetBusy(false);
      k.reloadData(); k.render(); k.runSync();
      k.appAlert(e && e.tsAlert ? e.message : 'Не удалось загрузить документ: ' + k.errText(e));
    });
  }
  function series(job, role, places, frags) {
    var k = K(), n = places.length, title = k.tsName(job.t);
    k.tsSignSeries({
      n: n, unit: 'место', color: k.tsInkColor(role === 'care' ? 'caregiver' : 'family'),
      title: function (i) { return '✍ Подпись ' + ROLE_GEN[role] + (n > 1 ? ' — место ' + (i + 1) + ' из ' + n : ''); },
      desc: function (i) {
        return 'Документ «' + k.esc(title) + '», стр. ' + (places[i].page + 1) + '.' +
          (frags[i] ? '<img class="doc-frag" alt="" src="' + frags[i] + '">' : '');
      },
      dupText: 'Эта подпись точь-в-точь совпадает с подписью другого места. Распишитесь здесь ещё раз.',
      abortText: n > 1 ? 'Прервать (все места — заново)' : 'Прервать',
      onDone: function (sigs) { finish(job, role, sigs); }
    });
  }
  // все страницы подписанного документа — в окно предпросмотра (app.js tsShowPreview)
  function renderAllPages(u8, canvas) {
    var wrap = canvas.parentNode;
    return T().loadDoc(u8).then(function (doc) {
      var chain = Promise.resolve();
      for (var i = 0; i < doc.numPages; i++) {
        (function (pi) {
          chain = chain.then(function () {
            var cv = canvas;
            if (pi > 0) { cv = document.createElement('canvas'); cv.className = 'doc-preview-page'; wrap.appendChild(cv); }
            return T().renderDocPage(doc, pi, cv, Math.max(320, wrap.clientWidth || 700)).then(function () {
              cv.style.width = '100%'; cv.style.height = 'auto';
            });
          });
        })(i);
      }
      return chain.then(function () { doc.destroy(); });
    });
  }
  function finish(job, role, sigs) {
    var k = K(), live = k.tsSetLive(sigs.length), item = null;
    k.tsSetBusy(true);
    k.showToast('Расставляю подписи…');
    k.tsFreshen([job], null).then(function () {
      return k.tsRefreshSigs([job]);
    }).then(function () {
      item = k.tsSignItem(job, role, { sig: sigs[0], sigs: sigs, date: k.today() });
      return k.tsBuildSigned(job.u8, job.slots, C.timesheetSigSpec(item.eff, true));
    }).then(function (u8) {
      item.u8 = u8;
      k.tsSetBusy(false);
      k.tsShowPreview(u8, function () { k.tsSaveSignedGroup([item], null, live); }, {
        sigCount: sigs.length, btnText: '✓ Сохранить подписанный документ',
        hintText: 'Проверьте все страницы: подписи должны стоять на своих местах. Затем сохраните.',
        renderFn: renderAllPages
      });
    }).catch(function (e) { k.tsSetBusy(false); k.tsClearLive(live); k.appAlert(k.tsSignErrorText(e)); });
  }
```

- [ ] **Step 2: Прогоны** — `runtests.cjs` → `PASS`; `run616.cjs D1,D2` → `11/11` (сквозная проверка подписания — Task 13).

- [ ] **Step 3: Коммит**

```bash
git add js/docs.js
git commit -m "v6.16: документы — подписание сериями окон с фрагментом страницы, предпросмотр всех страниц

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 12: docs.js — скачивание / «Поделиться», письмо себе

**Files:**
- Modify: `js/docs.js`

- [ ] **Step 1: Реализация** — заменить заглушки `download` и `mailMe`:

```js
  // ---------- подписанный файл, скачивание, письмо ----------
  // Подписанный PDF, собранный ровно из сохранённых подписей; иначе (старая версия,
  // гонка устройств, файла нет) — пересобрать из исходника и подписей, без новой росписи.
  function signedPdf(d) {
    var k = K(), settings = k.settings();
    return Promise.all([
      window.MetapelSync.fetchTimesheetFile(settings, d.id, '-signed').catch(function () { return null; }),
      k.tsReadSigs(d)
    ]).then(function (r) {
      var obj = r[0], file = r[1].data;
      k.tsCheckSigs(d, file);
      var spec = C.timesheetSigSpec(C.timesheetSigsEffective(d, file), true);
      var key = C.timesheetSigKey(spec);
      if (obj && obj.sigKey === key && obj.pdf) return T().u8FromDataUrl(obj.pdf);
      k.showToast('Пересобираю документ из сохранённых подписей…');
      return window.MetapelSync.fetchTimesheetFile(settings, d.id, '').then(function (orig) {
        return k.tsBuildSigned(T().u8FromDataUrl(orig.pdf), C.docSlots(d), spec);
      }).then(function (u8) {
        return window.MetapelSync.putTimesheetFile(settings, d.id, '-signed', {
          pdf: T().bytesToDataUrl(u8, 'application/pdf'), fileName: d.fileName, kind: 'doc', api: 2, sigKey: key
        }).then(function () { return u8; }, function () { return u8; });
      });
    });
  }
  function fileNameOf(d) {
    return String(d.title || 'document').replace(/[\\\/:*?"<>|]+/g, ' ').trim().slice(0, 60) + ' — подписан.pdf';
  }
  function saveBlob(u8, name) {
    var url = URL.createObjectURL(new Blob([u8], { type: 'application/pdf' }));
    var a = document.createElement('a');
    a.href = url; a.download = name;
    document.body.appendChild(a);
    a.click();
    setTimeout(function () { URL.revokeObjectURL(url); if (a.parentNode) a.parentNode.removeChild(a); }, 1500);
  }
  function touchDevice() {
    try { return window.matchMedia('(pointer: coarse)').matches; } catch (e) { return false; }
  }
  function download(id) {
    var k = K(), d = k.findTimesheet(id);
    if (!d) return;
    if (!fresh()) { k.appAlert(k.TS_STALE); return; }
    k.showToast('Готовлю файл…');
    signedPdf(d).then(function (u8) {
      var name = fileNameOf(d), file = null;
      try { file = new File([u8], name, { type: 'application/pdf' }); } catch (e) { file = null; }
      var canShare = !!(file && navigator.share && navigator.canShare && navigator.canShare({ files: [file] }));
      if (!canShare || !touchDevice()) { saveBlob(u8, name); return; }
      // iPad / телефон: «Поделиться» — по нажатию (после загрузки браузер иначе откажет)
      k.appConfirm('Файл «' + name + '» готов.', '📤 Поделиться', function () {
        navigator.share({ files: [file], title: d.title }).catch(function (e) {
          if (!(e && e.name === 'AbortError')) saveBlob(u8, name);
        });
      }, { noLabel: '⬇ Скачать', onNo: function () { saveBlob(u8, name); } });
    }).catch(function (e) { k.appAlert(e && e.tsAlert ? e.message : 'Не удалось подготовить файл: ' + k.errText(e)); });
  }
  function mailMe(id) {
    var k = K(), d = k.findTimesheet(id), settings = k.settings();
    if (!d) return;
    if (!fresh()) { k.appAlert(k.TS_STALE); return; }
    var ej = settings.emailjs || {};
    if (!ej.serviceId || !ej.templateId || !ej.publicKey) {
      k.appAlert('Почта (EmailJS) не настроена: Настройки → «Отправка табелей в Матав (EmailJS)». Пока можно «Скачать / Поделиться».');
      return;
    }
    var toList = k.tsParseRecipients(ej.docsRecipient || ej.testRecipient);
    if (!toList.length) { k.appAlert('Не указан адрес: Настройки → EmailJS → «E-mail для документов».'); return; }
    var bad = toList.filter(function (a) { return !k.tsIsEmail(a); });
    if (bad.length) { k.appAlert('Похоже, адрес записан с ошибкой:\n' + bad.join('\n') + '\n\nПроверьте «E-mail для документов» в Настройках.'); return; }
    if (k.tsSendBusy()) return;
    k.setSendingUntil(Date.now() + 2 * 60000);
    k.showToast('Готовлю и отправляю…');
    var toStr = toList.join(', '), name = k.tsName(d);
    signedPdf(d).then(function (u8) {
      return k.tsShrinkIfBig([T().bytesToDataUrl(u8, 'application/pdf')]);
    }).then(function (uris) {
      return k.tsLoadEmailJS().then(function () {
        return window.emailjs.send(ej.serviceId, ej.templateId, {
          to_email: toStr, recipient: toStr,
          subject: 'Подписанный документ: ' + name,
          message_html: '<div style="font-family:Arial,Helvetica,sans-serif;font-size:15px;line-height:1.6;color:#1f2937;">' +
            '<p>Во вложении — подписанный документ <b>«' + k.esc(name) + '»</b>.</p>' +
            '<p>Подписи: ' + k.esc(progressText(d)) + '.</p>' +
            '<p style="color:#64748b;">Отправлено из приложения «Выплаты метапелю».</p></div>',
          filename: 'signed-document-' + d.uploadedDate + '.pdf', content: uris[0]
        }, { publicKey: ej.publicKey });
      });
    }).then(function () {
      k.setSendingUntil(0);
      k.showToast('✓ Письмо отправлено: ' + toStr);
    }).catch(function (e) {
      k.setSendingUntil(0);
      var m = String((e && (e.text || e.message)) || '');
      var tooBig = (e && e.status === 413) || /too large|size limit|maximum allowed|exceed/i.test(m);
      k.appAlert(e && e.tsAlert ? e.message : tooBig
        ? 'Файл слишком большой для почты — воспользуйтесь «Скачать / Поделиться».'
        : 'Письмо не отправлено: ' + k.errText(e) + '\nЗапасной путь — «Скачать / Поделиться».');
    });
  }
```

- [ ] **Step 2: Прогоны** — `runtests.cjs` → `PASS`.

- [ ] **Step 3: Коммит**

```bash
git add js/docs.js
git commit -m "v6.16: документы — скачивание / «Поделиться», письмо себе через EmailJS

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 13: Стенд — сквозные сценарии D3–D12

**Files:**
- Modify: `.spike/e2e/harness616.js` (заменить строку `// ---------- сценарии интерфейса D3–D12 — Task 13 ----------` и `var ALL`)

- [ ] **Step 1: Помощники и сценарии**

```js
  // ---------- интерфейс ----------
  async function openTab(name) { document.querySelector('.tab[data-tab="' + name + '"]').click(); await sleep(500); }
  function cardOf(title) {
    var cards = Array.prototype.slice.call(document.querySelectorAll('#content .card'));
    for (var i = 0; i < cards.length; i++) {
      var t = cards[i].querySelector('.card-title');
      if (t && t.innerText.indexOf(title) >= 0) return cards[i];
    }
    return null;
  }
  function cardBtn(title, text) {
    var c = cardOf(title);
    if (!c) return null;
    return Array.prototype.slice.call(c.querySelectorAll('button')).filter(function (b) { return b.innerText.indexOf(text) >= 0; })[0] || null;
  }
  function chipOf(title) { var c = cardOf(title), ch = c && c.querySelector('.ts-chip'); return ch ? ch.innerText.trim() : null; }
  function progOf(title) { var c = cardOf(title), p = c && c.querySelector('.ts-progress'); return p ? p.innerText.trim() : null; }
  function recOf(id) { return St().loadTimesheets().filter(function (t) { return t.id === id; })[0]; }
  async function upload(u8, name, type) {
    var inp = document.getElementById('doc-file-input'), dt = new DataTransfer();
    dt.items.add(new File([u8], name, { type: type }));
    inp.files = dt.files;
    inp.dispatchEvent(new Event('change', { bubbles: true }));
  }
  function ovEv(type, fx, fy, target) {
    var r = document.getElementById('doc-overlay').getBoundingClientRect();
    (target || document.getElementById('doc-overlay')).dispatchEvent(new PointerEvent(type, {
      clientX: r.left + r.width * fx, clientY: r.top + r.height * fy, pointerId: 1, bubbles: true, cancelable: true }));
  }
  async function tap(fx, fy) { ovEv('pointerdown', fx, fy); ovEv('pointerup', fx, fy); await sleep(150); }
  function frames(cls) { return Array.prototype.slice.call(document.querySelectorAll('#doc-overlay .doc-place' + (cls ? '.' + cls : ''))); }
  function centerOf(el) {
    var r = el.getBoundingClientRect(), ov = document.getElementById('doc-overlay').getBoundingClientRect();
    return { fx: (r.left + r.width / 2 - ov.left) / ov.width, fy: (r.top + r.height / 2 - ov.top) / ov.height };
  }
  async function tapFrame(el) { var c = centerOf(el); ovEv('pointerdown', c.fx, c.fy, el); ovEv('pointerup', c.fx, c.fy, el); await sleep(150); }
  async function menu(text) {
    var b = Array.prototype.slice.call(document.querySelectorAll('#doc-menu button')).filter(function (x) { return x.innerText.indexOf(text) >= 0; })[0];
    if (!b) return false;
    b.click(); await sleep(150);
    return true;
  }
  async function nextPage() {
    var before = txt('doc-page-label');
    document.getElementById('doc-next').click();
    await waitFor(function () { return txt('doc-page-label') !== before; }, 5000);
    await sleep(800);
  }
  function draw(variant) {
    var c = document.getElementById('sign-canvas'), r = c.getBoundingClientRect();
    function ev(type, fx, fy) { c.dispatchEvent(new PointerEvent(type, { clientX: r.left + r.width * fx, clientY: r.top + r.height * fy, pointerId: 1, bubbles: true, cancelable: true })); }
    ev('pointerdown', 0.1, 0.5);
    for (var i = 1; i <= 12; i++) ev('pointermove', 0.1 + 0.07 * i, 0.5 + Math.sin(i * (0.6 + 0.37 * variant)) * 0.25);
    ev('pointerup', 0.9, 0.5);
  }
  async function signSeries(title, btnText, n) {
    cardBtn(title, btnText).click();
    var info = [];
    for (var k = 1; k <= n; k++) {
      if (!(await waitFor(function () { return isOpen('modal-sign'); }, 20000))) { info.push({ title: '!окно ' + k + ' ' + openModals() + ' ' + txt('confirm-text') }); break; }
      await sleep(450);
      var t0 = txt('sign-title');
      info.push({ title: t0, frag: !!document.querySelector('#sign-text img.doc-frag') });
      draw(k + n * 3); await sleep(250);
      document.getElementById('sign-ok').click();
      await waitFor(function () { return !isOpen('modal-sign') || txt('sign-title') !== t0; }, 3000);
      await sleep(200);
    }
    return info;
  }
  async function previewSave() {
    var opened = await waitFor(function () { return isOpen('modal-ts-preview'); }, 20000);
    await sleep(1500);
    var pages = 1 + document.querySelectorAll('#modal-ts-preview .doc-preview-page').length;
    var before = M.puts.length;
    document.getElementById('ts-preview-save').click();
    await waitFor(function () { return M.puts.length >= before + 2; }, 10000);
    await sleep(1500);
    return { opened: opened, pages: pages };
  }
  async function confirmYes() {
    await waitFor(function () { return isOpen('modal-confirm'); }, 8000); await sleep(300);
    var t = txt('confirm-text');
    document.getElementById('confirm-yes').click(); await sleep(900);
    return t;
  }
  async function alertText() {
    await waitFor(function () { return isOpen('modal-confirm'); }, 15000); await sleep(300);
    var t = txt('confirm-text');
    document.getElementById('confirm-no').click(); await sleep(700);
    return t;
  }

  // ---------- D3–D12: путь вкладки (D4–D7 продолжают D3, D9 — D8) ----------
  var DOC = 'Тест-документ D3';
  async function D3() { // загрузка → разметка (подсказка, касания, страницы) → сохранение
    await openTab('docs');
    ok('D3', 'вкладка: кнопка загрузки', /Загрузить документ/.test(document.getElementById('content').innerText));
    M.u8 = await makePdf('D3');
    await upload(M.u8, 'visa-form.pdf', 'application/pdf');
    ok('D3', 'открылась разметка с подсказкой', await waitFor(function () { return isOpen('modal-doc-markup') && frames('hint').length === 1; }, 15000), openModals());
    ok('D3', 'название по имени файла', document.getElementById('doc-title').value === 'visa-form', document.getElementById('doc-title').value);
    document.getElementById('doc-title').value = DOC;
    await tapFrame(frames('hint')[0]); await menu('Подпись Джамшида');
    ok('D3', 'подсказка стала местом Джамшида', frames('care').length === 1 && frames('hint').length === 0);
    await nextPage();
    await tap(0.5, 0.5);
    ok('D3', 'касание открывает меню', await menu('Подпись Джамшида'));
    await nextPage();
    await tap(0.3, 0.6); await menu('Подпись Григория');
    ok('D3', 'счётчик мест', /Джамшид 2, Григорий 1/.test(txt('doc-count')), txt('doc-count'));
    document.getElementById('doc-save').click();
    ok('D3', 'карточка появилась', await waitFor(function () { return !isOpen('modal-doc-markup') && !!cardOf(DOC); }, 15000));
    var rec = Cc().docsOnly(St().loadTimesheets())[0];
    M.docId = rec && rec.id;
    ok('D3', 'запись: kind doc, 3 места, без месяца', !!rec && rec.kind === 'doc' && rec.places.length === 3 && !('month' in rec), JSON.stringify(rec));
    var order = rec ? rec.places.map(function (p) { return p.signer + p.page; }).join(',') : '';
    ok('D3', 'порядок мест: Джамшид стр.1 и 2, Григорий стр.3', order === 'care0,care1,fam2', order);
    ok('D3', 'исходник в архиве', !!M.store['timesheets/' + M.docId + '.json']);
    ok('D3', 'статус и ход подписания', chipOf(DOC) === 'ждёт подписей' && progOf(DOC) === 'Джамшид 0/2 · Григорий 0/1', chipOf(DOC) + ' | ' + progOf(DOC));
    ok('D3', 'бейдж «Документы» = 1', document.getElementById('badge-docs').textContent === '1');
    await openTab('timesheets');
    var titles = Array.prototype.slice.call(document.querySelectorAll('#content .card .card-title')).map(function (t) { return t.innerText; });
    ok('D3', 'в «Табелях» — только табель', titles.length === 1 && /Табель 12\/2026/.test(titles[0]), JSON.stringify(titles));
  }
  async function D4() { // Джамшид: 2 окна с фрагментом, предпросмотр 3 страниц, сохранение
    await openTab('docs');
    var s = await signSeries(DOC, 'Подписать — Джамшид', 2);
    ok('D4', 'окна «место 1 из 2», «место 2 из 2»', s.length === 2 && /место 1 из 2/.test(s[0].title) && /место 2 из 2/.test(s[1].title), JSON.stringify(s));
    ok('D4', 'в окне — фрагмент страницы', s.length === 2 && s[0].frag && s[1].frag);
    var pv = await previewSave();
    ok('D4', 'предпросмотр: все 3 страницы', pv.opened && pv.pages === 3, JSON.stringify(pv));
    var r = recOf(M.docId);
    ok('D4', 'файл подписей: 2 подписи Джамшида', !!M.sigs[M.docId] && M.sigs[M.docId].care && M.sigs[M.docId].care.sigs.length === 2);
    ok('D4', 'запись: счётчик 2, без картинок, без claims', r.caregiverSigsN === 2 && JSON.stringify(r).indexOf('data:image') < 0 && !('claims' in r), JSON.stringify(r));
    var dpp = await drawsPerPage(T().u8FromDataUrl(M.objs[M.docId].pdf));
    ok('D4', 'подписанный PDF: картинки 1/1/0', JSON.stringify(dpp) === '[1,1,0]', JSON.stringify(dpp));
    ok('D4', 'карточка: Джамшид 2/2, кнопки Джамшида нет', progOf(DOC) === 'Джамшид 2/2 · Григорий 0/1' && !cardBtn(DOC, 'Подписать — Джамшид'), progOf(DOC));
  }
  async function D5() { // Григорий: одно окно, документ подписан
    var s = await signSeries(DOC, 'Подписать — Григорий', 1);
    ok('D5', 'одно окно без «место 1 из 1»', s.length === 1 && !/место/.test(s[0].title), JSON.stringify(s));
    var pv = await previewSave();
    ok('D5', 'предпросмотр открылся', pv.opened);
    var dpp = await drawsPerPage(T().u8FromDataUrl(M.objs[M.docId].pdf));
    ok('D5', 'подписанный PDF: картинки 1/1/1', JSON.stringify(dpp) === '[1,1,1]', JSON.stringify(dpp));
    ok('D5', 'статус «подписан», бейдж 0', chipOf(DOC) === 'подписан' && document.getElementById('badge-docs').textContent === '0', chipOf(DOC));
    ok('D5', 'кнопки: скачать, почта, отослано', !!cardBtn(DOC, 'Скачать') && !!cardBtn(DOC, 'Прислать мне') && !!cardBtn(DOC, 'Отослано'));
  }
  async function D6() { // письмо себе
    var before = M.mails.length;
    cardBtn(DOC, 'Прислать мне').click();
    await waitFor(function () { return M.mails.length > before; }, 10000);
    var m = M.mails[M.mails.length - 1] || {};
    ok('D6', 'адрес — тестовый (поле «для документов» пустое)', m.to_email === 'me@example.test', m.to_email);
    ok('D6', 'вложение — PDF', /^data:application\/pdf;base64,/.test(m.content || ''));
    ok('D6', 'тема с названием', m.subject === 'Подписанный документ: ' + DOC, m.subject);
    await sleep(500);
    ok('D6', 'статус не изменился', chipOf(DOC) === 'подписан', chipOf(DOC));
  }
  async function D7() { // «Отослано»
    cardBtn(DOC, 'Отослано').click();
    await confirmYes();
    var r = recOf(M.docId);
    ok('D7', 'отослан: чип, отметка, отпечаток', chipOf(DOC) === 'отослан' && r.sentMarked === true && !!r.sentKey, chipOf(DOC) + ' ' + JSON.stringify(r));
  }
  async function D8() { // гонка: Григорий уже подписал на другом устройстве, запись не знает
    var u8 = await makePdf('D8'), doc = await T().loadDoc(u8), vp = (await doc.getPage(1)).getViewport({ scale: 1 });
    doc.destroy();
    var a = vp.convertToPdfPoint(150, 400), b = vp.convertToPdfPoint(420, 400), id = 'doc-race';
    St().addTimesheet({ id: id, kind: 'doc', title: 'Гонка D8', fileName: 'race.pdf', fileHash: 'h-race', uploadedDate: '2026-12-17', pages: 3,
      places: [{ id: 'p1', page: 0, cx: a[0], cy: a[1], w: 110, h: 35, type: 'sig', signer: 'care' },
               { id: 'p2', page: 0, cx: b[0], cy: b[1], w: 110, h: 35, type: 'sig', signer: 'fam' }],
      caregiverSigned: false, caregiverSignedDate: null, familySigned: false, familySignedDate: null, sentMarked: false, sentDate: null });
    M.store['timesheets/' + id + '.json'] = { json: JSON.stringify({ pdf: T().bytesToDataUrl(u8, 'application/pdf'), fileName: 'race.pdf', kind: 'doc' }), sha: 's' + (++M.n) };
    var g = solidPng('#000000', 120, 40);
    var file = { kind: 'metapel-ts-sigs', v: 1, id: id, month: null, care: null, fam: { sig: g, sigs: [g], date: '2026-12-17' } };
    M.store['timesheets/' + id + '-sigs.json'] = { json: JSON.stringify(file), sha: 's' + (++M.n) };
    M.sigs[id] = file;
    await openTab('history'); await openTab('docs');
    ok('D8', 'карточка: ждёт обоих', progOf('Гонка D8') === 'Джамшид 0/1 · Григорий 0/1', progOf('Гонка D8'));
    var s = await signSeries('Гонка D8', 'Подписать — Джамшид', 1);
    ok('D8', 'окно Джамшида открылось', s.length === 1 && /Подпись Джамшида/.test(s[0].title), JSON.stringify(s));
    await previewSave();
    var r = recOf(id), f = M.sigs[id];
    ok('D8', 'файл подписей: обе роли', !!f.care && f.care.sigs.length === 1 && !!f.fam && f.fam.sigs.length === 1);
    ok('D8', 'запись: Григорий отмечен по архиву', r.familySigned === true && r.familySigsN === 1, JSON.stringify(r));
    var dpp = await drawsPerPage(T().u8FromDataUrl(M.objs[id].pdf));
    ok('D8', 'подписанный PDF: обе подписи на стр.1', JSON.stringify(dpp) === '[2,0,0]', JSON.stringify(dpp));
    ok('D8', 'статус «подписан»', chipOf('Гонка D8') === 'подписан', chipOf('Гонка D8'));
  }
  async function D9() { // удаление подписанного, не отосланного
    cardBtn('Гонка D8', 'Удалить').click();
    var t = await confirmYes();
    ok('D9', 'предупреждение о подписях', /не отмечен отосланным/.test(t), t);
    ok('D9', 'карточка исчезла, id в tsGone', !cardOf('Гонка D8') && (St().getMeta('tsGone') || []).indexOf('doc-race') >= 0);
  }
  async function D10() { // не тот файл, повтор, битый PDF
    await upload(new TextEncoder().encode('hello'), 'note.txt', 'text/plain');
    var t1 = await alertText();
    ok('D10', 'не PDF и не фото — отказ', /Нужен PDF или фото/.test(t1), t1);
    await upload(M.u8, 'visa-form-again.pdf', 'application/pdf');
    var t2 = await alertText();
    ok('D10', 'повторная загрузка — «уже загружен»', /уже загружен/.test(t2), t2);
    await upload(new TextEncoder().encode('%PDF-1.4 broken'), 'broken.pdf', 'application/pdf');
    var t3 = await alertText();
    ok('D10', 'битый PDF — понятная ошибка', /не открывается как PDF|Не удалось открыть документ/.test(t3), t3);
  }
  async function D11() { // фото → одностраничный документ; отмена без мест
    var c = document.createElement('canvas'); c.width = 600; c.height = 800;
    var g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, 600, 800); g.fillStyle = '#333'; g.fillRect(50, 50, 500, 40);
    await upload(T().u8FromDataUrl(c.toDataURL('image/png')), 'photo.png', 'image/png');
    ok('D11', 'фото: разметка, 1 страница', await waitFor(function () { return isOpen('modal-doc-markup') && /из 1$/.test(txt('doc-page-label')); }, 15000), txt('doc-page-label'));
    document.getElementById('doc-cancel').click(); await sleep(400);
    ok('D11', 'отмена без мест — окно закрылось сразу', !isOpen('modal-doc-markup') && !isOpen('modal-confirm'));
  }
  async function D12() { // перетаскивание и крестик; отмена с местами переспрашивает
    await upload(await makePdf('D12'), 'drag.pdf', 'application/pdf');
    await waitFor(function () { return isOpen('modal-doc-markup') && frames().length > 0; }, 15000); await sleep(300);
    await tap(0.5, 0.7); await menu('Подпись Григория');
    await tap(0.5, 0.85); await menu('Подпись Джамшида');
    var f = frames('fam')[0], r0 = f.getBoundingClientRect(), ov = document.getElementById('doc-overlay').getBoundingClientRect(), c0 = centerOf(f);
    ovEv('pointerdown', c0.fx, c0.fy, f); ovEv('pointermove', c0.fx + 0.1, c0.fy); ovEv('pointerup', c0.fx + 0.1, c0.fy); await sleep(150);
    var r1 = frames('fam')[0].getBoundingClientRect();
    ok('D12', 'рамку можно передвинуть', Math.abs((r1.left - r0.left) - ov.width * 0.1) < 3, (r1.left - r0.left) + ' vs ' + ov.width * 0.1);
    ok('D12', 'после перетаскивания меню нет', document.getElementById('doc-menu').style.display === 'none');
    var x = frames('fam')[0].querySelector('.doc-x'), xr = x.getBoundingClientRect();
    x.dispatchEvent(new PointerEvent('pointerdown', { clientX: xr.left + 5, clientY: xr.top + 5, pointerId: 1, bubbles: true, cancelable: true }));
    await sleep(150);
    ok('D12', 'крестик убирает рамку', frames('fam').length === 0 && frames('care').length === 1);
    document.getElementById('doc-cancel').click();
    var t = await confirmYes();
    ok('D12', 'отмена с местами переспрашивает', /Не сохранять документ/.test(t) && !isOpen('modal-doc-markup'), t);
  }

  var ALL = { D1: D1, D2: D2, D3: D3, D4: D4, D5: D5, D6: D6, D7: D7, D8: D8, D9: D9, D10: D10, D11: D11, D12: D12 };
```

- [ ] **Step 2: Прогон стенда целиком**

Run: `node .spike/e2e/run616.cjs`
Expected: `ИТОГО 58/58` (D1 8, D2 3, D3 13, D4 7, D5 5, D6 4, D7 1, D8 6, D9 2, D10 3, D11 2, D12 4), без «ОШИБКИ СТРАНИЦЫ». Падение → чинить `js/*` (не стенд, если только стенд не ошибается явно) и повторять.

- [ ] **Step 3: Узкий экран** — `node .spike/e2e/run616.cjs D3,D4,D5 768x1024` (iPad) и `node .spike/e2e/run616.cjs D3,D4,D5 1366x768` (ноутбук) → все проходят.

- [ ] **Step 4: Регрессия** — `node .spike/e2e/run614.cjs` → как в базе; `node .spike/e2e/runtests.cjs` → `PASS`.

- [ ] **Step 5: Коммит правок кода, если были** — `git add js/ index.html css/ && git commit -m "v6.16: правки по стенду документов …"` (с Co-Authored-By).

---

### Task 14: Как старая версия v6.15 видит запись документа

**Files:**
- Create: `.spike/e2e/old615.cjs`

- [ ] **Step 1: Распаковать v6.15**

```bash
mkdir -p .spike/old615 && git archive 59a63ff | tar -x -C .spike/old615 && ls .spike/old615/js
```
Ожидается: `app.js calc.js env.js storage.js sync.js timesheet-sign.js vendor`.

- [ ] **Step 2: Скрипт**

```js
// .spike/e2e/old615.cjs — запись документа глазами v6.15 (api.github.com перехвачен — наружу ничего)
const path = require('path');
const fs = require('fs');
function findPw() {
  const base = path.join(process.env.LOCALAPPDATA || '', 'npm-cache', '_npx');
  for (const d of fs.readdirSync(base)) {
    const p = path.join(base, d, 'node_modules', 'playwright-core');
    if (fs.existsSync(p)) return require(p);
  }
  throw new Error('playwright-core не найден');
}
const { chromium } = findPw();
const INIT = "(function(){var real=window.fetch.bind(window);window.fetch=function(u,o){if(String(u).indexOf('https://api.github.com/')===0)" +
  "return Promise.resolve(new Response('{\"message\":\"old615: offline\"}',{status:503}));return real(u,o);};})();";
(async () => {
  const b = await chromium.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true });
  const ctx = await b.newContext({ viewport: { width: 1366, height: 900 } });
  const p = await ctx.newPage();
  const errs = [];
  p.on('pageerror', e => errs.push(e.message));
  p.on('dialog', d => d.accept());
  await p.addInitScript(INIT);
  await p.goto('http://localhost:8123/.spike/old615/index.html');
  await p.evaluate(() => {
    const St = window.MetapelStore, s = St.loadSettings();
    s.sync = { enabled: true, repo: 'test/metapel-data', token: 'test-token-local' }; St.saveSettings(s);
    St.addTimesheet({ id: 'ts-202612-1', month: '2026-12', fileName: 'regular.pdf', uploadedDate: '2026-12-15', caregiverSigned: false, familySigned: false, sentMarked: false });
    St.addTimesheet({ id: 'doc-1', kind: 'doc', title: 'Виза', fileName: 'visa.pdf', uploadedDate: '2026-12-17', pages: 2,
      places: [{ id: 'p1', page: 0, cx: 100, cy: 100, w: 110, h: 35, type: 'sig', signer: 'care' }],
      caregiverSigned: false, familySigned: false, sentMarked: false });
  });
  await p.reload();
  await p.click('.tab[data-tab="timesheets"]');
  await p.waitForTimeout(800);
  const view = await p.evaluate(() => ({
    version: document.getElementById('app-version').textContent,
    titles: Array.from(document.querySelectorAll('#content .card .card-title')).map(t => t.innerText),
    backupKeepsDoc: window.MetapelSync.buildBackupJson(window.MetapelStore.loadSettings(), window.MetapelStore, 0).indexOf('doc-1') >= 0
  }));
  console.log(JSON.stringify(view, null, 1));
  const cards = await p.$$('#content .card');
  for (const c of cards) {
    const t = await c.$eval('.card-title', e => e.innerText);
    if (/Табель\s*$/.test(t)) {
      const btn = await c.$('button');
      if (btn) { await btn.click(); await p.waitForTimeout(1500); }
      console.log('нажата кнопка карточки документа:', await p.evaluate(() => document.getElementById('confirm-text').innerText));
    }
  }
  console.log('ошибки страницы:', errs.length ? errs.join(' | ') : 'нет');
  await b.close();
})().catch(e => { console.error('ERR', e.stack || e.message); process.exit(1); });
```

- [ ] **Step 3: Прогон и запись результата**

Run: `node .spike/e2e/old615.cjs`
Expected (допустимо): версия 6.15; карточек две — «📋 Табель 12/2026» и карточка документа без месяца («📋 Табель »); `backupKeepsDoc: true`; кнопка карточки документа даёт сообщение об ошибке, а не падение; `ошибки страницы: нет`. **Записать фактический вывод** в отчёт Task 15 (Льву) — это обоснование «обновить 🔄 все устройства до первой загрузки документа». Если `backupKeepsDoc: false` или есть ошибки страницы — остановиться и сообщить: тогда порядок выкатки нужно пересмотреть.

---

### Task 15: Выкатка на stage

**Files:**
- Modify: `stage/*` на ветке `main`

- [ ] **Step 1: Итоговые прогоны на ветке** — `runtests.cjs` → `PASS`; `run616.cjs` → `58/58`; `run614.cjs` → как в базе.

- [ ] **Step 2: Дата версии** — в `js/app.js` поправить дату в `APP_VERSION` на сегодняшнюю; коммит `v6.16: дата версии` (если менялась).

- [ ] **Step 3: Копия в `stage/` на `main`**

```bash
git checkout main
for f in index.html sw.js css/styles.css js/app.js js/calc.js js/sync.js js/storage.js js/timesheet-sign.js js/docs.js js/env.js; do git show feat/docs-v616:$f > stage/$f; done
git status --short
```
Ожидается: изменены `stage/index.html`, `stage/sw.js`, `stage/css/styles.css`, `stage/js/app.js`, `stage/js/calc.js`, `stage/js/timesheet-sign.js`; новый `stage/js/docs.js`. Корень `main` не тронут.

- [ ] **Step 4: Коммит и push** (stage — часть утверждённого плана выкатки)

```bash
git add stage
git commit -m "v6.16 (stage): вкладка «Документы» — подписание любых документов

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
git push
```

- [ ] **Step 5: Проверка, что stage обновился** — через 1–2 минуты:

```bash
curl -s https://eliduc.github.io/metapel/stage/js/app.js | grep -m1 "APP_VERSION"
```
Ожидается строка с `6.16`.

- [ ] **Step 6: Сообщение Льву** — что проверить на stage на **тестовом** документе (не на бланке визы):
  1. 🔄 на лэптопе (stage), вкладка «Документы» появилась.
  2. Загрузить любой PDF на 2–3 страницы, отметить 2 места Джамшида и 1 Григория, сохранить.
  3. Подписать за Джамшида (2 окна с кусочком страницы), за Григория; посмотреть предпросмотр.
  4. «Скачать / Поделиться», «Прислать мне на почту» (письмо на адрес тестового получателя), «Отослано», «Удалить».
  5. По возможности — то же с iPad (stage), включая «Поделиться».

  Плюс вывод Task 14 (как v6.15 видит документ). **Ждать явного «ок».**

---

### Task 16: Выкатка в прод

- [ ] **Step 1: После «ок» Льва — слияние**

```bash
git checkout main && git merge --no-ff feat/docs-v616 -m "v6.16: вкладка «Документы» — подписание любых документов (PDF и фото, места подписей, подписи по местам, письмо себе)

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
for f in index.html sw.js css/styles.css js/app.js js/calc.js js/sync.js js/storage.js js/timesheet-sign.js js/docs.js js/env.js; do cmp -s $f stage/$f || echo "DIFF $f"; done
```
Ожидается: слияние без конфликтов; `cmp` молчит (корень = stage).

- [ ] **Step 2: Push и проверка**

```bash
git push && sleep 90 && curl -s https://eliduc.github.io/metapel/js/app.js | grep -m1 "APP_VERSION"
```
Ожидается: `6.16`.

- [ ] **Step 3: Сообщение Льву** — до загрузки первого документа нажать 🔄 на всех устройствах: лэптоп, компьютер Джамшида (TeamViewer), iPad. Затем — бланк визы: загрузить, отметить место Джамшида и место работодателя (Григорий), подписать, «Прислать мне на почту», переслать в бюро до 23.12, «Отослано».

- [ ] **Step 4: Память** (каталог памяти — свой git): обновить `project-changelog.md` (v6.16, дата, тесты N/N, стенд 58/58), `project-app-architecture.md` (документы = `kind:'doc'` в `timesheets`, `tsPerPlace`, `docs.js` + `MetapelAppKit`, apiLevel 4, стенд harness616/run616/old615), `reference-emailjs.md` (поле `docsRecipient`); `last_verified`; коммит в каталоге памяти.

- [ ] **Step 5: Ветка** — `git branch -d feat/docs-v616`.

---

## Самопроверка плана (выполнена при написании)

- **Покрытие спецификации:** §3 запись `kind:'doc'` — Task 1–2, 10; §3.1 отделение — Task 1, 6 (+D3); §3.2 «по местам» — Task 1, 6, 11 (+D4, D8); §3.3 файлы — Task 6–12; §4 вкладка/карточка/бейдж — Task 6–8 (+D3–D7); §5.1 загрузка, фото, 4 МБ, повтор, ошибки — Task 9 (+D10, D11); §5.2 разметка, подсказки, перетаскивание, ≤20 мест, порядок — Task 2, 3, 5, 10 (+D3, D12); §6 подписание, фрагмент, защиты серии, предпросмотр всех страниц, сохранение с CAS — Task 11 (+D4, D5, D8); §7 модуль подписи — Task 3, 5 (+D1, D2); §8 скачивание/«Поделиться», письмо, «Отослано», удаление — Task 8, 12 (+D6, D7, D9); §9 совместимость и выкатка — Task 14–16; §10 тесты — Task 1–3, 4, 13.
- **Отклонение от спецификации:** §5.1 «размер проверяется как у табелей» — у табелей предела нет; документам задан свой (4 МБ), это уже записано в спецификации.
- **Имена сверены:** `isDoc / tsOnly / docsOnly / tsPerPlace / DOC_MAX_PLACES / docPlacesOf / docSlots / docProgress / docStatus / docValid / docOrderPlaces` (calc.js); `placeRect / fitSize / photoPage / signHintMatch / hintPlace / loadDoc / renderDocPage / findSignHints / imageToPdf / apiLevel 4` (timesheet-sign.js); поля `MetapelAppKit` в Task 6 = все обращения `k.*` в Task 8–12.
