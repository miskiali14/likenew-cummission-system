import assert from 'assert';
import { normalizePhone } from '../lib/phone.js';

// Plain Node script, no test framework — matches the rest of this
// project's ad hoc verification scripts. Run with: node scripts/test-phone-normalize.js

const cases = [
  ['617372514', '252617372514'],
  ['0617372514', '252617372514'],
  ['+252617372514', '252617372514'],
  ['252617372514', '252617372514'],
  ['61 737 2514', '252617372514'],
  ['61-737-2514', '252617372514'],
  ['+252 61 737 2514', '252617372514'],
  ['', null],
  [null, null],
  ['123', null],
];

let passed = 0;
for (const [input, expected] of cases) {
  const result = normalizePhone(input);
  assert.strictEqual(result, expected, `normalizePhone(${JSON.stringify(input)}) => ${result}, expected ${expected}`);
  passed++;
}

console.log(`All ${passed} phone normalization cases passed.`);
