const test = require('node:test');
const assert = require('node:assert');
const { classifyError, getAIExplanation } = require('../utils/errorHelper');

const cases = [
  ['python NameError',        "Traceback (most recent call last):\n  File \"a.py\", line 1\nNameError: name 'x' is not defined", 11, 'Runtime'],
  ['python ZeroDivisionError','ZeroDivisionError: division by zero', 11, 'Runtime'],
  ['python IndexError',       'IndexError: list index out of range', 11, 'Runtime'],
  ['python TypeError',        "TypeError: can only concatenate str", 11, 'Runtime'],
  ['python SyntaxError',      'File "a.py", line 1\n    print("hi"\nSyntaxError: unexpected EOF', 11, 'Syntax'],
  ['python IndentationError', 'IndentationError: expected an indented block', 11, 'Syntax'],
  ['java compile error',      "Main.java:3: error: ';' expected", 6, 'Syntax'],
  ['java cannot find symbol', 'Main.java:4: error: cannot find symbol', 6, 'Syntax'],
  ['java NPE',                'Exception in thread "main" java.lang.NullPointerException', 11, 'Runtime'],
  ['cpp undeclared',          "error: 'cout' was not declared in this scope", 6, 'Syntax'],
  ['cpp segfault',            'Segmentation fault (core dumped)', 11, 'Runtime'],
  ['js ReferenceError',       'ReferenceError: foo is not defined', 11, 'Runtime'],
  ['time limit',              'Time Limit Exceeded', 5, 'Logic'],
  ['EOF python',              'EOFError: EOF when reading a line', 11, 'Runtime'],
  ['unknown',                 'something odd', 13, 'Logic'],
];
for (const [name, msg, status, expected] of cases) {
  test(`classify: ${name}`, () => assert.strictEqual(classifyError(msg, status), expected));
}

test('no error -> null', () => {
  assert.strictEqual(classifyError('', 3), null);
  assert.strictEqual(getAIExplanation('', 'python'), null);
});

test('explanations are specific, not generic', () => {
  assert.match(getAIExplanation('ZeroDivisionError: division by zero', 'python'), /zero/i);
  assert.match(getAIExplanation('IndexError: list index out of range', 'python'), /position|index/i);
  assert.match(getAIExplanation('EOFError: EOF when reading a line', 'python'), /input/i);
  assert.match(getAIExplanation('IndentationError: expected an indented block', 'python'), /indent/i);
  assert.match(getAIExplanation('java.lang.NullPointerException', 'java'), /null/i);
  assert.match(getAIExplanation('Time Limit Exceeded', 'cpp', 5), /too long|loop/i);
});
