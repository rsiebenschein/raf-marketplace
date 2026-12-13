import { afterEach, describe, expect, it, vi } from 'vitest';
import { EnvSyntaxError, SiteNotFoundError } from '../../src/config/errors.js';
import { runToolBody, siteErrorResult } from '../../src/tools/toolResults.js';

describe('tool error mapping', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('shows the owner the plain message and logs the technical detail to stderr', () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const result = siteErrorResult(new EnvSyntaxError('/home/jane/.cf-website-creator/sites/jane.env', [3, 7]));
    expect(result).toEqual({
      isError: true,
      content: [{ type: 'text', text: expect.stringContaining('line 3, 7') as unknown }],
      structuredContent: { errorCode: 'ENV_SYNTAX_ERROR' },
    });
    expect(log).toHaveBeenCalledWith(expect.stringContaining('ENV_SYNTAX_ERROR: Unparseable lines in /home/jane/.cf-website-creator/sites/jane.env'));
  });

  it('turns SiteErrors into error results and lets unexpected errors propagate', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const expected = await runToolBody(() => Promise.reject(new SiteNotFoundError('nobody')));
    expect(expected.isError).toBe(true);
    await expect(runToolBody(() => Promise.reject(new TypeError('bug')))).rejects.toBeInstanceOf(TypeError);
  });
});
