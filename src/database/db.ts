// IndexedDB qua Dexie: mọi dữ liệu ở lại máy người dùng, không cần backend.
import Dexie, { type EntityTable } from 'dexie';

export type BookFormat = 'pdf' | 'epub';

export interface Book {
  id: string;
  title: string;
  fileName: string;
  format: BookFormat;
  size: number;           // dung lượng tệp gốc (byte)
  cover: Blob;            // ảnh bìa (nhỏ)
  pageCount: number;
  lastPage: number;       // trang đang đọc (bắt đầu từ 1)
  zoom: number;           // mức zoom lần cuối
  hasTextLayer: boolean;  // PDF scan không có lớp văn bản -> không highlight được
  createdAt: number;
  lastOpenedAt: number | null;
}

/** Tệp gốc để riêng một bảng: giá sách chỉ đọc thông tin nhẹ, không giữ cả tệp PDF/EPUB trong bộ nhớ. */
export interface BookFile { id: string; data: Blob }

export interface Bookmark { id: string; bookId: string; page: number; createdAt: number }

export interface Highlight {
  id: string; bookId: string; page: number; text: string;
  rects: { x: number; y: number; w: number; h: number }[];   // tỉ lệ trang 0–1
  color: string; createdAt: number;
}

export type Corner = 'br' | 'bl' | 'tr' | 'tl';

export interface Settings {
  key: 'app';
  minCutoff: number;
  beta: number;
  showCamera: boolean;
  cameraZoom: number;      // zoom số khung camera (1 = cả khung)
  cropX: number;           // tâm vùng cắt, theo khung camera CHƯA lật gương (0–1)
  cropY: number;
  previewSize: 'S' | 'M' | 'L';
  cameraCorner: Corner;    // góc màn hình đặt khung camera
  pageLayout: 'double' | 'single';
  highlightColor: string;
  swipeSensitivity: number; // độ nhạy vuốt lật trang (1 = mặc định)
  cursorMode: 'relative' | 'absolute'; // tương đối = như touchpad (nhấc tay đặt lại, con trỏ đi tiếp)
  cursorSpeed: number;      // tốc độ con trỏ ở chế độ tương đối
}

export const HIGHLIGHT_COLORS = ['#ffd84d', '#7ee08a', '#7cc7ff', '#ff9ec7'];
export const DEFAULT_SETTINGS: Settings = {
  key: 'app', minCutoff: 1.0, beta: 10, showCamera: true,
  cameraZoom: 1, cropX: 0.5, cropY: 0.5, previewSize: 'M', cameraCorner: 'br', pageLayout: 'double', highlightColor: HIGHLIGHT_COLORS[0], swipeSensitivity: 1, cursorMode: 'relative', cursorSpeed: 1.3,
};

export const db = new Dexie('nerdvana') as Dexie & {
  books: EntityTable<Book, 'id'>;
  files: EntityTable<BookFile, 'id'>;
  bookmarks: EntityTable<Bookmark, 'id'>;
  highlights: EntityTable<Highlight, 'id'>;
  settings: EntityTable<Settings, 'key'>;
};

db.version(1).stores({
  books: 'id, title, createdAt, lastOpenedAt',
  bookmarks: 'id, bookId, [bookId+page]',
  highlights: 'id, bookId, [bookId+page]',
  settings: 'key',
});

// v2: tách tệp gốc sang bảng "files", thêm định dạng (pdf/epub) và dung lượng.
db.version(2).stores({ files: 'id' }).upgrade(async tx => {
  const books = await tx.table('books').toArray() as (Book & { pdf?: Blob })[];
  for (const b of books) {
    if (b.pdf) await tx.table('files').put({ id: b.id, data: b.pdf });
    const { pdf, ...rest } = b;
    await tx.table('books').put({ ...rest, format: b.format ?? 'pdf', size: b.size ?? pdf?.size ?? 0 });
  }
});

export async function getSettings(): Promise<Settings> {
  return { ...DEFAULT_SETTINGS, ...(await db.settings.get('app')) };
}
export async function saveSettings(patch: Partial<Settings>) {
  await db.settings.put({ ...(await getSettings()), ...patch, key: 'app' });
}

export type ReadStatus = 'unread' | 'reading' | 'done';
export function readStatus(b: Pick<Book, 'lastOpenedAt' | 'lastPage' | 'pageCount'>): ReadStatus {
  if (!b.lastOpenedAt) return 'unread';
  return b.lastPage >= b.pageCount - 1 ? 'done' : 'reading';   // tới cặp trang cuối là đã đọc xong
}
export const progress = (b: Pick<Book, 'lastPage' | 'pageCount' | 'lastOpenedAt'>) =>
  !b.lastOpenedAt ? 0 : b.pageCount <= 1 ? 1 : Math.min(1, (b.lastPage - 1) / (b.pageCount - 2 || 1));
