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
      if (!u8 || !u8.length) throw new Error('файл пустой');
      // сначала — открывается ли (пароль, битый файл, нет страниц)
      return T().loadDoc(u8).then(function (doc) {
        var n = doc.numPages;
        doc.destroy();
        if (!(n >= 1)) throw new Error('в файле нет страниц');
        // сжатие без потерь; заодно проверка, что подпись в файл можно будет вставить
        // (зашифрованный PDF pdf.js показывает, а pdf-lib не откроет — узнали бы только
        // после росписи)
        return T().shrink(u8).then(function (small) { return small.length < u8.length ? small : u8; }, function (e) {
          if (/encrypt/i.test(String((e && e.message) || e))) { var x = new Error('encrypted'); x.encrypted = true; throw x; }
          return u8;
        });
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
      if (e && e.encrypted) {
        k.appAlert('Документ защищён (зашифрован) — подпись в него не вставить. Откройте его и сохраните заново ' +
          '(«Печать» → «Сохранить как PDF»), затем загрузите новый файл.');
        return;
      }
      k.appAlert('Не удалось открыть документ: ' + k.errText(e) + '\nЗагрузите его ещё раз.');
    });
  }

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
    if (saving) return;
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
    var c = 0, g = 0, h = 0;
    o.places.forEach(function (p) { if (p.signer === 'care') c++; else if (p.signer === 'fam') g++; else h++; });
    document.getElementById('doc-count').textContent = (c + g
      ? 'Мест подписи: ' + (c + g) + ' (Джамшид ' + c + ', Григорий ' + g + ')' : 'Мест подписи пока нет') +
      (h ? ' · подсказок: ' + h + ' (оранжевые рамки — коснитесь, чтобы выбрать, чья подпись)' : '');
  }
  // точка касания в CSS-пикселях страницы: приложение увеличивает интерфейс через
  // zoom (app.js applyScale), а clientX и getBoundingClientRect — в увеличенных пикселях
  function ovPoint(e) {
    var ov = document.getElementById('doc-overlay'), r = ov.getBoundingClientRect();
    var z = ov.offsetWidth && r.width ? r.width / ov.offsetWidth : 1;
    return { x: (e.clientX - r.left) / z, y: (e.clientY - r.top) / z };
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
    // меню — в видимой части прокручиваемой страницы: под касанием, а у нижнего края — над ним
    var st = document.getElementById('doc-stage'), wrap = document.getElementById('doc-stage-wrap');
    var mw = menu.offsetWidth, mh = menu.offsetHeight;
    var visL = wrap.scrollLeft, visR = wrap.scrollLeft + wrap.clientWidth;
    var visT = wrap.scrollTop, visB = wrap.scrollTop + wrap.clientHeight;
    var left = Math.max(visL, Math.min(visR - mw, x - mw / 2));
    var top = y + 12 + mh > visB ? y - 12 - mh : y + 12;
    top = Math.max(visT, Math.min(visB - mh, top));
    menu.style.left = Math.max(0, Math.min(st.clientWidth - mw, left)) + 'px';
    menu.style.top = Math.max(0, Math.min(st.clientHeight - mh, top)) + 'px';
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
        sigCount: sigs.length, btnText: '✓ Сохранить подписанный документ', titleText: '👁 Предпросмотр документа',
        hintText: 'Проверьте все страницы: подписи должны стоять на своих местах. Затем сохраните.',
        renderFn: renderAllPages
      });
    }).catch(function (e) { k.tsSetBusy(false); k.tsClearLive(live); k.appAlert(k.tsSignErrorText(e)); });
  }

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
          to_email: toStr, recipient: toStr, month: '',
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

  function init() {
    var inp = document.getElementById('doc-file-input');
    if (!inp) return;
    inp.addEventListener('change', function (e) {
      var file = e.target.files && e.target.files[0];
      e.target.value = ''; // позволить повторный выбор того же файла
      if (file) onFile(file);
    });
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
  }
  document.addEventListener('DOMContentLoaded', init);
  return { render: render };
})();
