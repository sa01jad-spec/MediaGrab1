import { useState } from 'react';
import { Capacitor } from '@capacitor/core';
import { Filesystem, Directory } from '@capacitor/filesystem';
import { Download, Link2, Sun, Moon, ShieldCheck, Clipboard, CircleHelp } from 'lucide-react';

function getFileName(url) {
  const raw = decodeURIComponent(new URL(url).pathname.split('/').pop() || 'mediagrab-file');
  return raw.replace(/[\\\\/:*?"<>|\\x00-\\x1F]/g, '_').slice(0, 150) || 'mediagrab-file';
}

export default function App() {
  const [url, setUrl] = useState('');
  const [dark, setDark] = useState(true);
  const [message, setMessage] = useState('لینک مستقیم فایل را وارد کنید.');
  const [busy, setBusy] = useState(false);

  const paste = async () => {
    try { setUrl(await navigator.clipboard.readText()); setMessage('لینک جای‌گذاری شد.'); }
    catch { setMessage('دسترسی به کلیپ‌بورد ممکن نیست؛ لینک را دستی وارد کنید.'); }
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
        // Native Android/iOS transfer runs outside the WebView, so browser CORS does not apply.
        const permission = await Filesystem.checkPermissions();
        if (permission.publicStorage !== 'granted') {
          const requested = await Filesystem.requestPermissions();
          if (requested.publicStorage !== 'granted') {
            throw new Error('اجازه ذخیره‌سازی داده نشد.');
          }
        }
        // Ensure the destination folder exists before starting the native transfer.
        await Filesystem.mkdir({
          path: 'MediaGrab',
          directory: Directory.Documents,
          recursive: true
        });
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
    <header className="top"><div className="brand"><div className="logo"><Download size={25}/></div><div><b>MediaGrab</b><small>دریافت آسان رسانه</small></div></div><button className="theme" onClick={() => setDark(!dark)} aria-label="تغییر پوسته">{dark ? <Sun/> : <Moon/>}</button></header>
    <section className="hero"><span className="eyebrow">ساده، سریع و کاربردی</span><h1>لینک رو بده،<br/><em>دریافتش کن.</em></h1><p>لینک مستقیم فایل موردنظرت را وارد کن تا برای دریافت آماده شود.</p></section>
    <section className="panel"><label htmlFor="url">آدرس لینک</label><div className="input-wrap"><Link2 size={20}/><input id="url" type="url" dir="ltr" value={url} onChange={e=>setUrl(e.target.value)} placeholder="https://example.com/file.mp4"/><button className="paste" onClick={paste} title="جای‌گذاری"><Clipboard size={18}/></button></div><button className="download" onClick={download} disabled={busy || !url.trim()}>{busy ? 'در حال دریافت…' : <><Download size={19}/> دریافت فایل</>}</button><p className="status" role="status">{message}</p></section>
    <section className="notice"><ShieldCheck size={20}/><p>در نسخه اندروید، دانلود با سرویس بومی گوشی انجام می‌شود تا محدودیت CORS مرورگر مانع دریافت فایل‌های مستقیم نشود. فقط محتوایی را دریافت کنید که اجازه دسترسی و دانلود آن را دارید. پشتیبانی از YouTube و Facebook هنوز پیاده‌سازی نشده است.</p></section>
    <footer><span>MediaGrab · نسخه آزمایشی</span><span><CircleHelp size={14}/> دانلود لینک مستقیم</span></footer>
  </main>;
}
