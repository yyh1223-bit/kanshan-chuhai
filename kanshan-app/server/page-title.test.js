/* 知乎标签页未读数不能进入调研问题。 */
'use strict';

const { cleanQuestion } = require('./compose');

let failed = 0;
function line(ok, label, extra) {
  console.log((ok ? '  ✓ ' : '  ✗ ') + label + (extra ? '  — ' + extra : ''));
  if (!ok) failed += 1;
}

const cases = [
  ['(3) 为什么海水是咸的 - 知乎', '为什么海水是咸的'],
  ['（12）宠物饮水机值得做吗 - 知乎', '宠物饮水机值得做吗'],
  ['(99+) 跨境电商关税怎么算 - 知乎', '跨境电商关税怎么算'],
  ['【8条未读】美国站选品 - 知乎', '美国站选品'],
  ['把 3 和 7 加起来，只回答数字', '把 3 和 7 加起来，只回答数字'],
  ['标题里有年份 (2024) - 知乎', '标题里有年份 (2024)']
];

cases.forEach(function (pair) {
  const got = cleanQuestion(pair[0]);
  line(got === pair[1], pair[0], got);
});

console.log(failed ? '\n标题清理测试失败\n' : '\n标题清理测试通过\n');
process.exitCode = failed ? 1 : 0;
