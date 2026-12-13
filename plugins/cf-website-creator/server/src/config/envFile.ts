import { readFile } from 'node:fs/promises';
import { hasErrorCode } from '../errors/siteError.js';
import { EnvFileNotFoundError, EnvFileUnreadableError, EnvSyntaxError } from './errors.js';

const BYTE_ORDER_MARK = '\uFEFF';
const ASSIGNMENT_LINE = /^\s*(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*=(.*)$/;
const QUOTED_VALUE = /^(["'])(.*)\1\s*(?:#.*)?$/;
const INLINE_COMMENT = /\s+#.*$/;

export interface ParsedEnvText {
  values: ReadonlyMap<string, string>;
  /** 1-based numbers of lines that are not comments, blanks or NAME=value. Never the line content. */
  badLineNumbers: readonly number[];
}

/**
 * Parses .env text. Values are taken literally (no escape sequences),
 * so Windows paths like C:\Users\jane keep their backslashes. Later duplicates win.
 */
export function parseEnvText(text: string): ParsedEnvText {
  const values = new Map<string, string>();
  const badLineNumbers: number[] = [];
  stripByteOrderMark(text).split(/\r?\n/).forEach((line, index) => {
    const assignment = parseEnvLine(line);
    if (assignment === 'bad') {
      badLineNumbers.push(index + 1);
    } else if (assignment) {
      values.set(assignment.key, assignment.value);
    }
  });
  return { values, badLineNumbers };
}

function stripByteOrderMark(text: string): string {
  return text.startsWith(BYTE_ORDER_MARK) ? text.slice(BYTE_ORDER_MARK.length) : text;
}

function parseEnvLine(line: string): { key: string; value: string } | 'bad' | undefined {
  const trimmed = line.trim();
  if (trimmed === '' || trimmed.startsWith('#')) {
    return undefined;
  }
  const match = ASSIGNMENT_LINE.exec(line);
  const [key, rawValue] = [match?.[1], match?.[2]];
  if (key === undefined || rawValue === undefined) {
    return 'bad';
  }
  const value = unquoteEnvValue(rawValue.trim());
  return value === undefined ? 'bad' : { key, value };
}

function unquoteEnvValue(rawValue: string): string | undefined {
  const quoted = QUOTED_VALUE.exec(rawValue);
  if (quoted) {
    return quoted[2];
  }
  const startsWithQuote = rawValue.startsWith('"') || rawValue.startsWith("'");
  return startsWithQuote ? undefined : rawValue.replace(INLINE_COMMENT, '').trim();
}

/** Reads and parses a .env file. Errors name the file and line numbers, never values. */
export async function readEnvFile(envPath: string): Promise<ReadonlyMap<string, string>> {
  const parsed = parseEnvText(await readEnvFileText(envPath));
  if (parsed.badLineNumbers.length > 0) {
    throw new EnvSyntaxError(envPath, parsed.badLineNumbers);
  }
  return parsed.values;
}

async function readEnvFileText(envPath: string): Promise<string> {
  try {
    return await readFile(envPath, 'utf8');
  } catch (error) {
    if (hasErrorCode(error, 'ENOENT')) {
      throw new EnvFileNotFoundError(envPath);
    }
    throw new EnvFileUnreadableError(envPath, error);
  }
}
