/** Names cameras and apps give files: they say nothing about the picture. */
const MEANINGLESS_NAME = /^(?:img|dsc|dscn|dscf|pxl|photo|image|picture|screenshot|screen shot|whatsapp image|signal|mvimg|p)[\s_-]*[\d\s_.-]*(?:at[\s\d._-]*)?$|^[\d\s_.-]+$/i;

/**
 * A starting point for the alt text from the file name ("garden-party_2026" → "Garden party 2026").
 * Claude should still look at the picture and the page and propose a real description (12, step 8).
 */
export function suggestAltText(name: string): string | undefined {
  const words = name.replace(/[_-]+/g, ' ').replace(/\s+/g, ' ').trim();
  if (words === '' || MEANINGLESS_NAME.test(words)) {
    return undefined;
  }
  return words.charAt(0).toUpperCase() + words.slice(1);
}
