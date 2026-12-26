// Classifies Judge0 results into Syntax / Runtime / Logic and writes a plain-language hint.
// NOTE: this is a rule-based helper (no external AI API is called).

// Judge0 status ids: 5 = Time Limit Exceeded, 6 = Compilation Error, 7-12 = Runtime errors,
// 13 = Internal Error, 14 = Exec Format Error.
const SYNTAX_PATTERNS = [
  /syntaxerror/i, /indentationerror/i, /taberror/i, /syntax error/i,
  /expected ['"`;)\]}]/i, /was not declared in this scope/i, /cannot find symbol/i,
  /unexpected token/i, /unterminated/i, /missing .*[;)}]/i, /undeclared identifier/i,
  /does not name a type/i, /expected .* before/i, /class, interface, or enum expected/i,
  /error: .*(;|expected)/i,
];

const RUNTIME_PATTERNS = [
  /nameerror/i, /typeerror/i, /indexerror/i, /keyerror/i, /valueerror/i, /attributeerror/i,
  /zerodivisionerror/i, /importerror/i, /modulenotfounderror/i, /recursionerror/i,
  /referenceerror/i, /rangeerror/i, /overflowerror/i, /memoryerror/i, /eoferror/i,
  /nullpointerexception/i, /arrayindexoutofbounds/i, /stringindexoutofbounds/i,
  /arithmeticexception/i, /classcastexception/i, /numberformatexception/i,
  /inputmismatchexception/i, /nosuchelementexception/i, /stackoverflow/i,
  /segmentation fault/i, /sigsegv/i, /sigfpe/i, /sigabrt/i, /core dumped/i,
  /std::bad_alloc/i, /terminate called/i, /exception in thread/i, /traceback/i,
  /runtime error/i, /nzec/i,
];

function classifyError(stderr, statusId = null) {
  if (!stderr) return null;
  if (statusId === 6) return 'Syntax';                          // compile error
  if (SYNTAX_PATTERNS.some((re) => re.test(stderr))) return 'Syntax';
  if (statusId === 5 || /time limit exceeded/i.test(stderr)) return 'Logic'; // endless loop / very slow logic
  if (RUNTIME_PATTERNS.some((re) => re.test(stderr))) return 'Runtime';
  if (statusId >= 7 && statusId <= 12) return 'Runtime';
  return 'Logic';
}

// Order matters: the most specific rules come first.
const RULES = [
  [/eoferror|eof when reading|nosuchelementexception|inputmismatchexception/i,
    () => 'Your program is asking for input (input()/cin/Scanner) but not enough values were given. Type the values in the Program Input box, one per line, and run again.'],
  [/indentationerror|taberror/i,
    () => 'Indentation problem: every line inside a function, loop or if-block must be indented the same amount. Do not mix tabs and spaces.'],
  [/syntaxerror|syntax error|unexpected token|unterminated|expected ['"`;)\]}]|expected .* before/i,
    (lang) => `Your code breaks the ${lang} grammar rules. Look for a missing bracket, quote, colon or semicolon on the line mentioned above (or the line just before it).`],
  [/cannot find symbol|was not declared in this scope|undeclared identifier|does not name a type/i,
    () => 'The compiler cannot find a variable, function or class you used. Check the spelling, the capital/small letters, and that it is declared before use.'],
  [/nameerror|referenceerror|is not defined/i,
    () => 'You used a variable or function name that does not exist yet. Check the spelling and make sure it is defined before you use it.'],
  [/zerodivisionerror|arithmeticexception|sigfpe|division by zero/i,
    () => 'You are dividing by zero. Check that the denominator is not 0 before dividing.'],
  [/indexerror|arrayindexoutofbounds|stringindexoutofbounds|out of range|out of bounds/i,
    () => 'You are accessing a position that does not exist in the list/array/string. Indexing starts at 0 and the last valid index is length - 1.'],
  [/keyerror/i,
    () => 'That key is not present in the dictionary. Check the key spelling or use .get(key) to avoid the error.'],
  [/typeerror/i,
    () => 'An operation was used on the wrong data type (for example adding a string and a number). Convert with int(), str() or float() where needed.'],
  [/valueerror|numberformatexception|invalid literal/i,
    () => 'A value has the right type but an unacceptable content (for example int("abc")). Check the input you are converting.'],
  [/attributeerror/i,
    () => 'That object does not have the attribute/method you called. Check the spelling and the object type.'],
  [/importerror|modulenotfounderror/i,
    () => 'The module you imported is not available here. Check its name; only the standard library is available in the online runner.'],
  [/nullpointerexception/i,
    () => 'You used an object that is still null. Create the object (new ...) before calling methods on it.'],
  [/recursionerror|stackoverflow|rangeerror.*call stack/i,
    () => 'Your function keeps calling itself without stopping. Add or fix the base case of the recursion.'],
  [/segmentation fault|sigsegv|core dumped/i,
    () => 'The program accessed memory it should not (bad pointer, array index out of range or infinite recursion). Check array bounds and pointers.'],
  [/time limit exceeded/i,
    () => 'Your program ran too long. Look for an infinite loop (a loop condition that never becomes false) or a very slow algorithm.'],
  [/memory limit|memoryerror|bad_alloc/i,
    () => 'Your program used too much memory. Check for an endless loop that keeps adding data.'],
];

function getAIExplanation(errorMessage, language, statusId = null) {
  if (!errorMessage) return null;
  for (const [re, make] of RULES) {
    if (re.test(errorMessage)) return make(language);
  }
  if (statusId === 6) {
    return `The ${language} compiler could not build your code. Read the first error line above: it shows the line number and what the compiler expected.`;
  }
  return `An error occurred in your ${language} code. Read the message above: it tells you the line number and the type of problem.`;
}

module.exports = { classifyError, getAIExplanation };
