import { useState } from 'react';
import { Capacitor, CapacitorHttp } from '@capacitor/core';
import { Filesystem, Directory } from '@capacitor/filesystem';
import { Clipboard as NativeClipboard } from '@capacitor/clipboard';
import { AppLauncher } from '@capacitor/app-launcher';
import { Download, Link2, Sun, Moon, ShieldCheck, Clipboard, CircleHelp, FolderOpen } from 'lucide-react';
import MediaConverterPanel from './Converter.jsx';

function getFileName(url) {
  const raw = decodeURIComponent(new URL(url).pathname.split('/').pop() || 'mediagrab-file');
  return raw.replace(/[\\\\/:*?"<>|\\x00-\\x1F]/g, '_').slice(0, 150) || 'mediagrab-file';
}


const MIME_EXTENSIONS = {
  'audio/mpeg': 'mp3', 'audio/mp3': 'mp3', 'audio/mp4': 'm4a',
  'audio/aac': 'aac', 'audio/ogg': 'ogg', 'audio/wav': 'wav',
  'audio/flac': 'flac', 'video/mp4': 'mp4', 'video/webm': 'webm',
  'video/quicktime': 'mov', 'video/x-matroska': 'mkv',
  'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp',
  'application/pdf': 'pdf'
};

function safeName(value) {
  return decodeURIComponent(value || 'mediagrab-file')
    .replace(/[\\\\/:*?"<>|\\x00-\\x1F]/g, '_').slice(0, 150);
}

function extensionOf(name) {
  const match = name.match(/\\.([a-z0-9]{2,5})$/i);
  return match ? match[1].toLowerCase() : '';
}

async function getRemoteFileInfo(url) {
  const parsed = new URL(url);
  let name = safeName(parsed.pathname.split('/').pop() || '');
  let mime = '';
  try {
    const response = await CapacitorHttp.request({
      url, method: 'HEAD', connectTimeout: 12000, readTimeout: 12000,
      responseType: 'text'
    });
    const headers = Object.fromEntries(Object.entries(response.headers || {}).map(([k, v]) => [k.toLowerCase(), String(v)]));
    mime = (headers['content-type'] || '').split(';')[0].trim().toLowerCase();
    const disposition = headers['content-disposition'] || '';
    const encoded = disposition.match(/filename\\*=UTF-8''([^;]+)/i);
    const plain = disposition.match(/filename="?([^";]+)"?/i);
    if (encoded) name = safeName(decodeURIComponent(encoded[1]));
    else if (plain) name = safeName(plain[1]);
    if (response.status >= 400) throw new Error('سرور فایل را نپذیرفت: HTTP ' + response.status);
    if (mime.startsWith('text/html') || mime.includes('json')) {
      throw new Error('این لینک فایل رسانه‌ای نیست؛ سرور صفحه وب یا پاسخ خطا برگرداند.');
    }
  } catch (error) {
    if (error?.message?.includes('فایل رسانه‌ای نیست') || error?.message?.includes('سرور فایل را نپذیرفت')) throw error;
    // Some hosts do not support HEAD; use the URL filename as a fallback.
  }
  const ext = extensionOf(name);
  if (!ext && MIME_EXTENSIONS[mime]) name = (name || 'mediagrab-file') + '.' + MIME_EXTENSIONS[mime];
  if (!name || name === 'mediagrab-file') name = 'mediagrab-file' + (MIME_EXTENSIONS[mime] ? '.' + MIME_EXTENSIONS[mime] : '.bin');
  return { name, mime };
}

async function ensureDownloadFolder() {
  try {
    await Filesystem.stat({ path: 'MediaGrab', directory: Directory.Documents });
  } catch {
    await Filesystem.mkdir({
      path: 'MediaGrab',
      directory: Directory.Documents,
      recursive: true
    });
  }
}

export default function App() {
  const [url, setUrl] = useState('');
  const [dark, setDark] = useState(true);
  const [message, setMessage] = useState('لینک مستقیم فایل را وارد کنید.');
  const [busy, setBusy] = useState(false);

  const paste = async () => {
    try {
      let text = '';
      if (Capacitor.isNativePlatform()) {
        const clip = await NativeClipboard.read();
        text = clip.value || '';
      } else {
        text = await navigator.clipboard.readText();
      }
      if (!text.trim()) { setMessage('متن یا لینکی در کلیپ‌بورد نیست.'); return; }
      setUrl(text.trim());
      setMessage('لینک از کلیپ‌بورد جای‌گذاری شد.');
    } catch {
      try {
        const text = await navigator.clipboard.readText();
        if (text.trim()) { setUrl(text.trim()); setMessage('لینک جای‌گذاری شد.'); return; }
      } catch {}
      setMessage('خواندن کلیپ‌بورد ممکن نشد؛ لینک را دستی وارد کنید.');
    }
  };

  const openDownloadsFolder = async () => {
    if (!Capacitor.isNativePlatform()) {
      setMessage('باز کردن پوشه دانلود فقط در نسخه اندروید امکان‌پذیر است.');
      return;
    }
    try {
      await ensureDownloadFolder();
      await AppLauncher.openUrl({
        url: 'content://com.android.externalstorage.documents/document/primary%3ADocuments%2FMediaGrab'
      });
      setMessage('در حال باز کردن پوشه Documents/MediaGrab هستیم.');
    } catch {
      setMessage('باز کردن خودکار پوشه ممکن نشد. پوشه Documents/MediaGrab را در برنامه Files گوشی باز کنید.');
    }
  };

  const download = async () => {
    let parsed;
    try { parsed = new URL(url.trim()); }
    catch { setMessage('لطفاً یک لینک معتبر وارد کنید.'); return; }
    if (!['http:', 'https:'].includes(parsed.protocol)) { setMessage('فقط لینک‌های HTTP و HTTPS پشتیبانی می‌شوند.'); return; }

    setBusy(true);
    const fileName = getFileName(parsed.href);
    try {
      if (Capacitor.isNativePlatform()) {
        const permission = await Filesystem.checkPermissions();
        if (permission.publicStorage !== 'granted') {
          const requested = await Filesystem.requestPermissions();
          if (requested.publicStorage !== 'granted') {
            throw new Error('اجازه ذخیره‌سازی داده نشد.');
          }
        }
        await ensureDownloadFolder();
        const result = await Filesystem.downloadFile({
          url: parsed.href,
          path: `MediaGrab/${fileName}`,
          directory: Directory.Documents,
          recursive: true
        });
        setMessage(`دانلود تمام شد. فایل در پوشه Documents/MediaGrab ذخیره شد. ${result.path ? '' : ''}`);
      } else {
        const response = await fetch(parsed.href);
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        const blob = await response.blob();
        const objectUrl = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = objectUrl; a.download = fileName;
        document.body.appendChild(a); a.click(); a.remove();
        URL.revokeObjectURL(objectUrl);
        setMessage('درخواست دریافت فایل انجام شد.');
      }
    } catch (e) {
      const detail = e?.message || 'خطای ناشناخته';
      if (Capacitor.isNativePlatform()) {
        setMessage(`دانلود انجام نشد: ${detail}. ممکن است سرور ورود، کوکی یا لینک موقت بخواهد.`);
      } else {
        setMessage('مرورگر اجازه دریافت مستقیم از این سرور را نداد (CORS). نسخه وب برای این لینک به یک سرور واسطِ مجاز نیاز دارد؛ لینک را خودکار در صفحه جدید باز نکردیم.');
      }
    } finally { setBusy(false); }
  };

  return <main className={dark ? 'app dark' : 'app light'}>
    <header className="top"><div className="brand"><div className="logo"><Download size={25}/></div><div><b>MediaGrab</b><small>دریافت آسان رسانه</small></div></div><div className="top-actions"><button className="theme" onClick={openDownloadsFolder} aria-label="باز کردن پوشه دانلود" title="پوشه دانلود"><FolderOpen/></button><button className="theme" onClick={() => setDark(!dark)} aria-label="تغییر پوسته">{dark ? <Sun/> : <Moon/>}</button></div></header>
    <section className="hero"><span className="eyebrow">ساده، سریع و کاربردی</span><h1>لینک رو بده،<br/><em>دریافتش کن.</em></h1><p>لینک مستقیم فایل موردنظرت را وارد کن تا برای دریافت آماده شود.</p></section>
    <section className="panel"><label htmlFor="url">آدرس لینک</label><div className="input-wrap"><Link2 size={20}/><input id="url" type="url" dir="ltr" value={url} onChange={e=>setUrl(e.target.value)} placeholder="https://example.com/file.mp4"/><button className="paste" onClick={paste} title="جای‌گذاری"><Clipboard size={18}/></button></div><button className="download" onClick={download} disabled={busy || !url.trim()}>{busy ? 'در حال دریافت…' : <><Download size={19}/> دریافت فایل</>}</button><p className="status" role="status">{message}</p></section>
    <MediaConverterPanel />
    <section className="notice"><ShieldCheck size={20}/><p>در نسخه اندروید، دانلود با سرویس بومی گوشی انجام می‌شود تا محدودیت CORS مرورگر مانع دریافت فایل‌های مستقیم نشود. فقط محتوایی را دریافت کنید که اجازه دسترسی و دانلود آن را دارید. پشتیبانی از YouTube و Facebook هنوز پیاده‌سازی نشده است.</p></section>
    <footer><span>MediaGrab · نسخه آزمایشی</span><span><CircleHelp size={14}/> دانلود لینک مستقیم با تشخیص نوع فایل</span></footer>
  </main>;
}
