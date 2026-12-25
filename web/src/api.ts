import type {
  AddBookResponse,
  ApiErrorBody,
  BookDTO,
  LibraryView,
  SearchResultDTO,
  SeriesView,
  Shelf,
  Stats,
} from '../../server/src/api-types';

export type {
  AddBookResponse,
  BookDTO,
  Card,
  LibraryView,
  SearchResultDTO,
  SeriesView,
  Shelf,
  Stats,
  StripItem,
  VolumeState,
  YearStats,
} from '../../server/src/api-types';

export const BASE = (import.meta.env.VITE_API_URL as string | undefined) ?? '';
const TOKEN_KEY = 'shabil-reads-token';

export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly body: ApiErrorBody,
  ) {
    super(body.message ?? `The server answered ${status}.`);
  }
}

export const token = {
  get: () => localStorage.getItem(TOKEN_KEY),
  set: (value: string) => localStorage.setItem(TOKEN_KEY, value),
  clear: () => localStorage.removeItem(TOKEN_KEY),
};

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  const headers = new Headers(init.headers);
  if (init.body && !headers.has('Content-Type')) headers.set('Content-Type', 'application/json');
  const saved = token.get();
  if (saved) headers.set('Authorization', `Bearer ${saved}`);
  let res: Response;
  try {
    res = await fetch(`${BASE}/api${path}`, { ...init, headers });
  } catch (err) {
    if ((err as Error).name === 'AbortError') throw err;
    throw new ApiError(0, { error: 'offline', message: 'Could not reach the Shabil Reads server.' });
  }
  if (res.status === 204) return undefined as T;
  const body = (await res.json().catch(() => ({}))) as unknown;
  if (!res.ok) throw new ApiError(res.status, body as ApiErrorBody);
  return body as T;
}

export interface ManualBook {
  title: string;
  authors: string[];
  pageCount?: number | null;
  series?: { name: string; position: number | null } | null;
  shelf: Shelf;
  /** Name of a cover sent with uploadCover. */
  uploadedCover?: string | null;
}

export interface BookPatch {
  /** Name of a cover sent with uploadCover; null goes back to the cover from before. */
  uploadedCover?: string | null;
  shelf?: Shelf;
  startedAt?: string | null;
  finishedAt?: string | null;
}

const json = (method: string, body: unknown): RequestInit => ({ method, body: JSON.stringify(body) });

export const api = {
  library: () => request<LibraryView>('/library'),
  checkCovers: () => request<{ checked: number; remaining: number }>('/covers/check', { method: 'POST' }),
  stats: () => request<Stats>('/stats'),
  book: (id: number) => request<BookDTO>(`/books/${id}`),
  series: (id: number) => request<SeriesView>(`/series/${id}`),
  search: (q: string, signal?: AbortSignal) =>
    request<{ results: SearchResultDTO[] }>(`/search?q=${encodeURIComponent(q)}&limit=10`, { signal }),
  addFromOpenLibrary: (openLibraryId: string, shelf: Shelf) =>
    request<AddBookResponse>('/books', json('POST', { source: 'openlibrary', openLibraryId, shelf })),
  addManual: (book: ManualBook) => request<AddBookResponse>('/books', json('POST', { source: 'manual', ...book })),
  uploadCover: (jpeg: Blob) =>
    request<{ uploadedCover: string }>('/covers', { method: 'POST', body: jpeg, headers: { 'Content-Type': 'image/jpeg' } }),
  update: (id: number, patch: BookPatch) => request<BookDTO>(`/books/${id}`, json('PATCH', patch)),
  remove: (id: number) => request<void>(`/books/${id}`, { method: 'DELETE' }),
};
