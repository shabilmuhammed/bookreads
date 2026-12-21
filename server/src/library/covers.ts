import type { Lookup } from '../lookup/index.js';
import type { LibraryService } from './service.js';

export interface CoverCheckOptions {
  /** Stop starting new checks after this long; the rest wait for the next visit. */
  budgetMs?: number;
  /** How many books to check at once. */
  concurrency?: number;
}

/**
 * Asks Google Books for a cover for books not checked yet, a few at a time, most recent
 * first, and stores the better cover. The web app calls this in the background after the
 * library has loaded, so books added before Google Books was set up get their covers
 * without slowing the page. Returns how many it checked and how many are left.
 */
export async function checkCovers(
  library: LibraryService,
  lookup: Lookup,
  { budgetMs = 3000, concurrency = 4 }: CoverCheckOptions = {},
): Promise<{ checked: number; remaining: number }> {
  if (!lookup.coversEnabled) return { checked: 0, remaining: 0 };
  const deadline = Date.now() + budgetMs;
  const pending = await library.booksNeedingCoverCheck(60);
  let checked = 0;
  for (let i = 0; i < pending.length && Date.now() < deadline; i += concurrency) {
    const results = await Promise.all(
      pending.slice(i, i + concurrency).map(async (book) => {
        const choice = await lookup.cover(
          { title: book.title, authors: book.authors, isbn13: book.isbn13 },
          { url: book.coverUrl, source: book.coverSource },
        );
        if (!choice.coverChecked) return false;
        const changed = choice.coverUrl !== book.coverUrl;
        await library.setCover(
          book.id,
          changed && choice.coverUrl && choice.coverSource
            ? { coverUrl: choice.coverUrl, coverSource: choice.coverSource, googleBooksId: choice.googleBooksId }
            : null,
        );
        return true;
      }),
    );
    checked += results.filter(Boolean).length;
    // Google Books is not answering; try again on a later visit.
    if (results.some((ok) => !ok)) break;
  }
  return { checked, remaining: await library.countBooksNeedingCoverCheck() };
}
