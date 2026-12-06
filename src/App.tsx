import { useEffect, useState } from 'react';
import Bookshelf from './components/shelf/Bookshelf';
import ReadingRoom from './components/reader/ReadingRoom';
import { ToastProvider } from './components/ui/Toast';
import { PrefsProvider } from './lib/prefs';
import SparkleTrail from './components/ui/SparkleTrail';
import HolidayDecor from './components/ui/HolidayDecor';

// Định tuyến đơn giản bằng hash: #/ = giá sách, #/read/<id> = phòng đọc. Tải lại trang vẫn ở đúng chỗ.
function parse(): string | null {
  const m = location.hash.match(/^#\/read\/(.+)$/);
  return m ? decodeURIComponent(m[1]) : null;
}

export default function App() {
  const [bookId, setBookId] = useState<string | null>(parse);
  useEffect(() => {
    const on = () => setBookId(parse());
    window.addEventListener('hashchange', on);
    return () => window.removeEventListener('hashchange', on);
  }, []);
  return (
    <PrefsProvider>
      <ToastProvider>
        {bookId ? <ReadingRoom key={bookId} bookId={bookId} /> : <Bookshelf />}
        <HolidayDecor />
        <SparkleTrail />
      </ToastProvider>
    </PrefsProvider>
  );
}
