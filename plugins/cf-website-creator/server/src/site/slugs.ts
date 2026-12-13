const MAX_SLUG_LENGTH = 60;

/** A URL segment from a title: "Spring Retreat 2027!" → spring-retreat-2027, "Café" → cafe. */
export function slugFromTitle(title: string): string {
  const slug = title.normalize('NFKD').replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/&/g, ' and ')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, MAX_SLUG_LENGTH)
    .replace(/-+$/, '');
  return slug === '' ? 'page' : slug;
}

/** The slug, or slug-2, slug-3… when it is already taken. */
export function uniqueSlug(slug: string, taken: ReadonlySet<string>): string {
  let candidate = slug;
  for (let suffix = 2; taken.has(candidate); suffix += 1) {
    candidate = `${slug}-${String(suffix)}`;
  }
  return candidate;
}
