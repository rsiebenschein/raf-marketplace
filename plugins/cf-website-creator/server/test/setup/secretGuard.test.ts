import { describe, expect, it } from 'vitest';
import { SecretInChatError } from '../../src/setup/errors.js';
import { assertNoSecretInInput, looksLikeSecret } from '../../src/setup/secretGuard.js';

describe('looksLikeSecret', () => {
  it.each([
    `github_pat_${'A1b2'.repeat(10)}`,
    `ghp_${'a1B2'.repeat(9)}`,
    `cfut_${'x9Y8'.repeat(8)}`,
    `cfat_${'x9Y8'.repeat(8)}`,
    'Abcdefghij0123456789KLMNOPqrstuv_wxyz',
  ])('flags %s', (value) => {
    expect(looksLikeSecret(value)).toBe(true);
  });

  it.each(['Jane Doe', 'jane@example.com', 'jane-doe-author-website-official-2026', '/Users/jane/My Website', 'C:\\Users\\jane\\Site', 'jane-doe'])(
    'lets %s through',
    (value) => {
      expect(looksLikeSecret(value)).toBe(false);
    },
  );
});

describe('assertNoSecretInInput', () => {
  it('refuses a token and names the field, never the value', () => {
    const token = `github_pat_${'A1b2'.repeat(10)}`;
    let error: unknown;
    try {
      assertNoSecretInInput({ gitName: 'Jane', gitEmail: token });
    } catch (thrown) {
      error = thrown;
    }
    expect(error).toBeInstanceOf(SecretInChatError);
    expect(JSON.stringify({ message: (error as SecretInChatError).message, owner: (error as SecretInChatError).ownerMessage })).not.toContain(token);
    expect((error as SecretInChatError).technicalDetail).toContain('gitEmail');
  });
});
