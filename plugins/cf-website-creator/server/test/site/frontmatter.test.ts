import { describe, expect, it } from 'vitest';
import { renderMarkdownPage } from '../../src/site/frontmatter.js';

describe('renderMarkdownPage', () => {
  it('writes block-style YAML with JSON-quoted strings and the body after it', () => {
    const text = renderMarkdownPage({
      title: 'Jane\'s "Books": a list',
      placeholder: true,
      skipped: undefined,
      hero: { heading: 'Hi', buttons: [{ label: 'About', url: '/about' }] },
      blocks: [{ type: 'gallery', images: [{ src: '/a.svg', alt: 'A' }] }, { type: 'events', events: [] }],
    }, '\nHello\n');
    expect(text).toBe([
      '---',
      'title: "Jane\'s \\"Books\\": a list"',
      'placeholder: true',
      'hero:',
      '  heading: "Hi"',
      '  buttons:',
      '    - label: "About"',
      '      url: "/about"',
      'blocks:',
      '  - type: "gallery"',
      '    images:',
      '      - src: "/a.svg"',
      '        alt: "A"',
      '  - type: "events"',
      '    events: []',
      '---',
      '',
      'Hello',
      '',
    ].join('\n'));
  });

  it('keeps line breaks and front-matter fences inside strings harmless', () => {
    const text = renderMarkdownPage({ title: 'a\n---\nb' }, 'x');
    expect(text.split('\n').filter((line) => line === '---')).toHaveLength(2);
  });
});
