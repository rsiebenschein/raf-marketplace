/** Raw scripts, frames and inline event handlers are refused: pages use blocks instead (allow-list). */
const FORBIDDEN_HTML = /<\s*(script|iframe|object|embed|form)\b|<[a-z][^>]*\son[a-z]+\s*=/i;

export function assertNoRawEmbeds(pageId: string, markdown: string | undefined): void {
  const match = markdown === undefined ? null : FORBIDDEN_HTML.exec(markdown);
  if (match) {
    throw new Error(
      `Page "${pageId}" contains raw HTML that isn't allowed (${match[0].trim()}). ` +
      'Use a block instead: video (YouTube/Vimeo), map, buttons, gallery, quote, events, cards or contact.',
    );
  }
}
