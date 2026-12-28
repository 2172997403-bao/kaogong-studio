/* 讲义幻灯片构造助手：让课程内容写起来像搭积木 */
(function () {
  function B(items) { return { t: 'b', items: items }; }            // 粉笔要点
  function N(items) { return { t: 'num', items: items }; }          // 有序步骤
  function P(text) { return { t: 'p', text: text }; }               // 段落
  function T(head, rows, opt) { return Object.assign({ t: 'table', head: head, rows: rows }, opt || {}); }
  function F(items) { return { t: 'formula', items: items.map(function (x) { return { n: x[0], f: x[1], note: x[2] || '' }; }) }; }
  function C(items) { return { t: 'cards', items: items.map(function (x) { return { k: x[0], v: x[1] }; }) }; }
  function NOTE(text, tone, label) { return { t: 'note', text: text, tone: tone || 'tip', label: label || '' }; }
  function EX(q, opts, a, ex) { return { t: 'ex', q: q, opts: opts, a: a, ex: ex }; }
  function Q(text, from) { return { t: 'quote', text: text, from: from || '' }; }
  function MN(text) { return { t: 'mnemonic', text: text }; }
  function S(h, say) { return { h: h, say: say, blocks: Array.prototype.slice.call(arguments, 2) }; }
  window.PG_H = { B: B, N: N, P: P, T: T, F: F, C: C, NOTE: NOTE, EX: EX, Q: Q, MN: MN, S: S };
  window.PG_COURSES = window.PG_COURSES || [];
})();
