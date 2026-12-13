/** Parses JSON with comments and trailing commas, as wrangler.jsonc allows. Throws SyntaxError. */
export function parseJsonc(text: string): unknown {
  return JSON.parse(removeTrailingCommas(removeComments(text)));
}

interface Token {
  text: string;
  next: number;
}

function removeComments(text: string): string {
  let output = '';
  for (let index = 0; index < text.length;) {
    const token = readCommentOrChar(text, index);
    output += token.text;
    index = token.next;
  }
  return output;
}

function readCommentOrChar(text: string, index: number): Token {
  const pair = text.slice(index, index + 2);
  if (text[index] === '"') {
    const end = endOfString(text, index);
    return { text: text.slice(index, end), next: end };
  }
  if (pair === '//') {
    const end = text.indexOf('\n', index);
    return { text: '', next: end === -1 ? text.length : end };
  }
  if (pair === '/*') {
    const end = text.indexOf('*/', index + 2);
    return { text: ' ', next: end === -1 ? text.length : end + 2 };
  }
  return { text: text.charAt(index), next: index + 1 };
}

function removeTrailingCommas(text: string): string {
  let output = '';
  for (let index = 0; index < text.length;) {
    const isString = text[index] === '"';
    const end = isString ? endOfString(text, index) : index + 1;
    const isTrailingComma = text[index] === ',' && /^\s*[}\]]/.test(text.slice(end));
    output += isTrailingComma ? '' : text.slice(index, end);
    index = end;
  }
  return output;
}

/** Index just after the closing quote of the string starting at `start`. */
function endOfString(text: string, start: number): number {
  let index = start + 1;
  while (index < text.length && text[index] !== '"') {
    index += text[index] === '\\' ? 2 : 1;
  }
  return Math.min(index + 1, text.length);
}
