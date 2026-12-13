const ACTIVE_ELEMENTS = /<\s*(script|foreignObject|iframe|object|embed)\b[^>]*>[\s\S]*?<\/\s*\1\s*>/gi;
const SELF_CLOSING_ACTIVE_ELEMENTS = /<\s*(?:script|foreignObject|iframe|object|embed)\b[^>]*\/>/gi;
const EVENT_HANDLERS = /\s+on[a-z]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi;
const SCRIPT_LINKS = /\s+(?:xlink:)?href\s*=\s*(?:"\s*(?:javascript|data):[^"]*"|'\s*(?:javascript|data):[^']*')/gi;
const DOCTYPE = /<!DOCTYPE[\s\S]*?(?:\[[\s\S]*?\]\s*)?>/gi;
const STILL_ACTIVE = /<\s*(?:script|foreignObject|iframe|object|embed)\b|\son[a-z]+\s*=|javascript:|<!ENTITY/i;

/** Removes scripts, embedded documents, event handlers, script links and DTDs from an SVG (12). */
export function sanitizeSvg(text: string): string {
  return text.replace(DOCTYPE, '').replace(ACTIVE_ELEMENTS, '').replace(SELF_CLOSING_ACTIVE_ELEMENTS, '').replace(EVENT_HANDLERS, '').replace(SCRIPT_LINKS, '');
}

/** After sanitizing, nothing that can run may remain; otherwise the SVG is refused. */
export function svgStillHasActiveContent(text: string): boolean {
  return STILL_ACTIVE.test(text);
}
