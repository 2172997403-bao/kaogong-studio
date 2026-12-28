/* 讲义导入：把 .docx / .txt / .md 或粘贴的文字自动切成“讲 → 页”，并生成老师的讲稿 */
(function () {
  var PG = window.PG = window.PG || {};
  var decoder = typeof TextDecoder !== 'undefined' ? new TextDecoder('utf-8') : null;

  /* ---------- 极简 ZIP 读取（只取 docx 里的 word/document.xml） ---------- */
  function readZipEntry(buf, wanted) {
    var u8 = new Uint8Array(buf), dv = new DataView(buf);
    var eocd = -1;
    for (var i = u8.length - 22; i >= Math.max(0, u8.length - 66000); i--) {
      if (dv.getUint32(i, true) === 0x06054b50) { eocd = i; break; }
    }
    if (eocd < 0) return Promise.reject(new Error('这个文件不是有效的 .docx（可能是旧版 .doc 改了后缀）'));
    var count = dv.getUint16(eocd + 10, true), cdOff = dv.getUint32(eocd + 16, true);
    var p = cdOff;
    for (var k = 0; k < count; k++) {
      if (dv.getUint32(p, true) !== 0x02014b50) break;
      var method = dv.getUint16(p + 10, true);
      var compSize = dv.getUint32(p + 20, true);
      var nameLen = dv.getUint16(p + 28, true), extraLen = dv.getUint16(p + 30, true), commentLen = dv.getUint16(p + 32, true);
      var lho = dv.getUint32(p + 42, true);
      var fname = decoder.decode(u8.subarray(p + 46, p + 46 + nameLen));
      p += 46 + nameLen + extraLen + commentLen;
      if (fname !== wanted) continue;
      var lnLen = dv.getUint16(lho + 26, true), leLen = dv.getUint16(lho + 28, true);
      var start = lho + 30 + lnLen + leLen;
      var data = u8.subarray(start, start + compSize);
      if (method === 0) return Promise.resolve(decoder.decode(data));
      if (method === 8) {
        if (typeof DecompressionStream === 'undefined') return Promise.reject(new Error('当前浏览器不支持解压 docx，请改用 Chrome / Edge，或把讲义另存为 .txt 再导入'));
        try {
          var stream = new Blob([data]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
          return new Response(stream).arrayBuffer().then(function (ab) { return decoder.decode(new Uint8Array(ab)); });
        } catch (e) { return Promise.reject(new Error('解压 docx 失败：' + e.message)); }
      }
      return Promise.reject(new Error('不支持的 docx 压缩方式'));
    }
    return Promise.reject(new Error('docx 中没有找到正文（word/document.xml）'));
  }

  /* ---------- docx → lines ---------- */
  function docxXmlToLines(xml) {
    var W = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main';
    var doc = new DOMParser().parseFromString(xml, 'application/xml');
    if (doc.getElementsByTagName('parsererror').length) throw new Error('docx 正文解析失败');
    var body = doc.getElementsByTagNameNS(W, 'body')[0];
    if (!body) throw new Error('docx 正文为空');
    function txt(el) {
      var ts = el.getElementsByTagNameNS(W, 't'), s = '';
      for (var i = 0; i < ts.length; i++) s += ts[i].textContent || '';
      return s.replace(/\u00a0/g, ' ').replace(/\s+/g, ' ').trim();
    }
    var lines = [];
    var kids = body.childNodes;
    for (var i = 0; i < kids.length; i++) {
      var el = kids[i]; if (el.nodeType !== 1) continue;
      var local = el.localName || el.nodeName.replace(/^.*:/, '');
      if (local === 'p') {
        var t = txt(el); if (!t) continue;
        var style = '';
        var pPr = el.getElementsByTagNameNS(W, 'pStyle')[0];
        if (pPr) style = pPr.getAttribute('w:val') || pPr.getAttributeNS(W, 'val') || '';
        var lvl = el.getElementsByTagNameNS(W, 'outlineLvl')[0];
        var isH1 = /^Heading\s*1$/i.test(style) || /^1$/.test(style) || /^标题\s*1$/.test(style);
        var isH2 = /^Heading\s*[2-3]$/i.test(style) || /^[23]$/.test(style) || /^标题\s*[2-3]$/.test(style) || (lvl && +lvl.getAttribute('w:val') <= 2);
        if (isH1 && t.length <= 40) lines.push({ type: 'h1', text: t });
        else if (isH2 && t.length <= 40 && !/[。；]$/.test(t)) lines.push({ type: 'h2', text: t });
        else lines.push({ type: 'p', text: t });
      } else if (local === 'tbl') {
        var trs = el.getElementsByTagNameNS(W, 'tr'), rows = [];
        for (var r = 0; r < trs.length && rows.length < 60; r++) {
          var tcs = trs[r].getElementsByTagNameNS(W, 'tc'), row = [];
          for (var c = 0; c < tcs.length && c < 8; c++) row.push(txt(tcs[c]));
          if (row.join('').trim()) rows.push(row);
        }
        if (rows.length > 1) {
          var w = rows[0].length;
          rows = rows.map(function (r) { while (r.length < w) r.push(''); return r.slice(0, w); });
          lines.push({ type: 'table', rows: rows });
        } else if (rows.length === 1) {
          lines.push({ type: 'p', text: rows[0].join(' ') });
        }
      }
    }
    return lines;
  }

  /* ---------- 纯文本 / Markdown → lines ---------- */
  function textToLines(text) {
    var raw = String(text || '').replace(/\r\n?/g, '\n').replace(/\u3000/g, ' ').split('\n');
    var lines = [], i = 0;
    var chapter = /^(#{1,2})\s+(.+)$|^第\s*[一二三四五六七八九十百\d]+\s*[讲章节部分课]\s*[：:.、\s]*(.*)$|^[一二三四五六七八九十]+\s*[、.．]\s*(.+)$/;
    var sub = /^#{3,4}\s+(.+)$|^（[一二三四五六七八九十]+）\s*(.+)$|^\d+\.\d+\s*[、.．]?\s*(.+)$/;
    while (i < raw.length) {
      var ln = raw[i].replace(/\s+$/, '').trim();
      if (!ln) { i++; continue; }
      // markdown 表格
      if (ln.charAt(0) === '|' && ln.lastIndexOf('|') > 0) {
        var rows = [];
        while (i < raw.length && raw[i].trim().charAt(0) === '|') {
          var cells = raw[i].trim().replace(/^\|/, '').replace(/\|$/, '').split('|').map(function (x) { return x.trim(); });
          var isSep = cells.every(function (x) { return /^:?-{2,}:?$/.test(x) || x === ''; });
          if (!isSep) rows.push(cells);
          i++;
        }
        if (rows.length > 1) {
          var w = rows[0].length;
          rows = rows.map(function (r) { while (r.length < w) r.push(''); return r.slice(0, w); }).slice(0, 80);
          lines.push({ type: 'table', rows: rows });
        } else if (rows.length === 1) lines.push({ type: 'p', text: rows[0].join(' ') });
        continue;
      }
      var m1 = ln.match(chapter);
      if (m1 && ln.length <= 46) {
        var t1 = (m1[2] || ((m1[3] ? '第' + ln.match(/^第\s*([一二三四五六七八九十百\d]+)\s*[讲章节部分课]/)[1] + '讲 ' : '') + (m1[3] || '')) || m1[4] || '').trim();
        lines.push({ type: 'h1', text: t1.replace(/[：:]\s*$/, '') });
        i++; continue;
      }
      var m2 = ln.match(sub);
      if (m2 && ln.length <= 42 && !/[。；]$/.test(ln)) { lines.push({ type: 'h2', text: (m2[1] || m2[2] || m2[3] || '').trim() }); i++; continue; }
      if (/^[-*•·▪●]\s+/.test(ln)) { lines.push({ type: 'li', text: ln.replace(/^[-*•·▪●]\s+/, '') }); i++; continue; }
      if (/^\d+\s*[.、)）]\s+/.test(ln) && ln.length <= 120) { lines.push({ type: 'li', text: ln.replace(/^\d+\s*[.、)）]\s+/, '') }); i++; continue; }
      lines.push({ type: 'p', text: ln }); i++;
    }
    return lines;
  }

  /* ---------- lines → 讲（lessons）→ 页（slides） ---------- */
  function clip(s, n) { s = String(s || ''); return s.length > n ? s.slice(0, n) + '…' : s; }

  function autoSay(title, blocks) {
    var t = '同学们，这一页我们来看「' + title + '」。';
    blocks.forEach(function (b) {
      if (b.t === 'p') t += clip(b.text, 130);
      else if (b.t === 'b') t += '这里有 ' + b.items.length + ' 个要点：' + b.items.slice(0, 6).map(function (x) { return clip(x, 60); }).join('；') + '。';
      else if (b.t === 'table') t += '这一页是一张表格，表头是：' + b.head.join('、') + '。我们看第一行：' + b.rows[0].join('，') + '。';
    });
    t += '这一页就讲到这里，下一页继续。';
    return t;
  }

  function buildSlides(chapterTitle, items) {
    var slides = [], buffer = [], nextTitle = '', slideTitle = chapterTitle, chars = 0;
    function flush() {
      if (!buffer.length) return;
      slides.push({ h: slideTitle, say: autoSay(slideTitle, buffer), blocks: buffer.slice() });
      buffer = []; chars = 0; slideTitle = chapterTitle;
    }
    items.forEach(function (it) {
      if (it.type === 'h2') { flush(); nextTitle = it.text; slideTitle = chapterTitle; return; }
      if (it.type === 'table') {
        flush();
        var title = nextTitle || chapterTitle; nextTitle = '';
        var rows = it.rows, head = rows[0], body = rows.slice(1), CH = 10;
        if (!body.length) {
          slides.push({ h: title, say: autoSay(title, [{ t: 'table', head: head, rows: [head] }]), blocks: [{ t: 'table', head: head, rows: [head] }] });
          return;
        }
        for (var s = 0; s < body.length; s += CH) {
          var part = body.slice(s, s + CH);
          var blk = [{ t: 'table', head: head, rows: part, compact: true }];
          var say = '同学们，这一页我们看「' + title + '」。表头是：' + head.join('、') + '。';
          say += '第一行，' + part[0].join('，') + '。';
          if (part.length > 1) say += '最后一行，' + part[part.length - 1].join('，') + '。';
          say += '这一页一共 ' + part.length + ' 行，大家可以暂停下来对照自己的笔记。';
          slides.push({ h: title + (body.length > CH ? '（' + (Math.floor(s / CH) + 1) + '）' : ''), say: say, blocks: blk });
        }
        return;
      }
      // 段落 / 列表
      if (!buffer.length) slideTitle = nextTitle || chapterTitle;
      if (it.type === 'li') {
        var last = buffer[buffer.length - 1];
        if (last && last.t === 'b') last.items.push(it.text); else buffer.push({ t: 'b', items: [it.text] });
      } else {
        // 形如 “概念：解释” 的短句成对出现时，做成卡片
        buffer.push({ t: 'p', text: it.text });
      }
      chars += it.text.length;
      if (buffer.length >= 5 || chars >= 300) { flush(); nextTitle = ''; }
    });
    flush();
    if (!slides.length) slides.push({ h: chapterTitle, say: autoSay(chapterTitle, [{ t: 'p', text: '这一讲的内容已经导入完成，可以开始学习。' }]), blocks: [{ t: 'p', text: '这一讲暂无更多正文内容。' }] });
    return slides;
  }

  function linesToLessons(lines) {
    var chapters = [], cur = null;
    var hasH1 = lines.some(function (l) { return l.type === 'h1'; });
    if (!hasH1) {
      var hasH2 = lines.some(function (l) { return l.type === 'h2'; });
      if (hasH2) { lines.forEach(function (l) { if (l.type === 'h2') { l.type = 'h1'; } }); hasH1 = true; }
    }
    if (hasH1) {
      lines.forEach(function (l) {
        if (l.type === 'h1') {
          cur = { title: l.text, items: [] }; chapters.push(cur);
        } else {
          if (!cur) { cur = { title: '导入内容', items: [] }; chapters.push(cur); }
          cur.items.push(l);
        }
      });
      chapters = chapters.filter(function (c) { return c.items.length > 0; });
    }
    if (!chapters.length) {
      // 没有章节标记：按段落长度切分
      var paras = lines.filter(function (l) { return l.type === 'p' || l.type === 'li' || l.type === 'table'; });
      var idx = 0, count = 0, curC = null;
      paras.forEach(function (l) {
        if (!curC || count > 900) { count = 0; idx++; curC = { title: '第 ' + idx + ' 节', items: [] }; chapters.push(curC); }
        curC.items.push(l); count += l.type === 'table' ? l.rows.length * 30 : (l.text || '').length;
      });
    }
    var lessons = [];
    chapters.forEach(function (c, i) {
      var clean = c.title
        .replace(/^第\s*[一二三四五六七八九十百\d]+\s*[讲章节部分课节]\s*[·:：.、\-\s]*/, '')
        .replace(/^[一二三四五六七八九十]+\s*[、.．]\s*/, '')
        .trim() || c.title;
      var slides = buildSlides(clean, c.items);
      lessons.push({ id: 'my-' + Date.now().toString(36) + '-' + i, title: '第 ' + (i + 1) + ' 讲 · ' + clean, slides: slides });
    });
    return lessons;
  }

  function parseFile(file) {
    return new Promise(function (resolve, reject) {
      var name = (file.name || '').toLowerCase();
      if (/\.docx$/.test(name)) {
        var fr = new FileReader();
        fr.onload = function () {
          readZipEntry(fr.result, 'word/document.xml').then(function (xml) {
            try { resolve({ lines: docxXmlToLines(xml), title: (file.name || '').replace(/\.[^.]+$/, '') }); }
            catch (e) { reject(e); }
          }).catch(reject);
        };
        fr.onerror = function () { reject(new Error('读取文件失败')); };
        fr.readAsArrayBuffer(file);
      } else if (/\.(txt|md|markdown|text)$/.test(name)) {
        var fr2 = new FileReader();
        fr2.onload = function () { resolve({ lines: textToLines(fr2.result), title: (file.name || '').replace(/\.[^.]+$/, '') }); };
        fr2.onerror = function () { reject(new Error('读取文件失败')); };
        fr2.readAsText(file, 'utf-8');
      } else if (/\.doc$/.test(name)) {
        reject(new Error('暂不支持旧版 .doc，请在 Word / WPS 里“另存为 .docx”，或复制正文粘贴到左侧文本框'));
      } else {
        reject(new Error('只支持 .docx / .txt / .md 文件；PDF 请复制文字粘贴导入'));
      }
    });
  }

  function build(meta, lines) {
    var lessons = linesToLessons(lines);
    return {
      id: 'my-' + Date.now().toString(36),
      custom: true,
      title: meta.title || '我的课程',
      sub: meta.sub || '导入的自定义讲义',
      cat: '我的课程', module: meta.module || '其他', icon: '📗', color: '#3f6b5a',
      desc: meta.desc || ('由你的讲义自动生成，共 ' + lessons.length + ' 讲。'),
      tags: ['我的课程', lessons.length + ' 讲'],
      lessons: lessons
    };
  }

  PG.importer = { parseFile: parseFile, textToLines: textToLines, linesToLessons: linesToLessons, build: build };
})();
