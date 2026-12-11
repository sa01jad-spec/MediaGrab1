import { useState } from 'react';
import { Download, Link2, Sun, Moon, ShieldCheck, Clipboard, CircleHelp } from 'lucide-react';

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
    try {
      const response = await fetch(parsed.href);
      if (!response.ok) throw new Error('HTTP ' + response.status);
      const blob = await response.blob();
      const name = decodeURIComponent(parsed.pathname.split('/').pop() || 'mediagrab-file');
      const objectUrl = URL.createObjectURL(blob);
      const a = document.createElement('a'); a.href = objectUrl; a.download = name; document.body.appendChild(a); a.click(); a.remove();
      URL.revokeObjectURL(objectUrl);
      setMessage('درخواست دریافت فایل انجام شد.');
    } catch (e) {
      window.open(parsed.href, '_blank', 'noopener,noreferrer');
      setMessage('این سرور اجازه دریافت مستقیم از مرورگر را نداد (احتمالاً محدودیت CORS). لینک در صفحه جدید باز شد.');
    } finally { setBusy(false); }
  };

  return <main className={dark ? 'app dark' : 'app light'}>
    <header className="top"><div className="brand"><div className="logo"><Download size={25}/></div><div><b>MediaGrab</b><small>دریافت آسان رسانه</small></div></div><button className="theme" onClick={() => setDark(!dark)} aria-label="تغییر پوسته">{dark ? <Sun/> : <Moon/>}</button></header>
    <section className="hero"><span className="eyebrow">ساده، سریع و کاربردی</span><h1>لینک رو بده،<br/><em>دریافتش کن.</em></h1><p>لینک مستقیم فایل موردنظرت را وارد کن تا برای دریافت آماده شود.</p></section>
    <section className="panel"><label htmlFor="url">آدرس لینک</label><div className="input-wrap"><Link2 size={20}/><input id="url" type="url" dir="ltr" value={url} onChange={e=>setUrl(e.target.value)} placeholder="https://example.com/file.mp4"/><button className="paste" onClick={paste} title="جای‌گذاری"><Clipboard size={18}/></button></div><button className="download" onClick={download} disabled={busy || !url.trim()}>{busy ? 'در حال بررسی…' : <><Download size={19}/> دریافت فایل</>}</button><p className="status" role="status">{message}</p></section>
    <section className="notice"><ShieldCheck size={20}/><p>فقط محتوایی را دریافت کنید که اجازه دسترسی و دانلود آن را دارید. پشتیبانی از منابعی مثل YouTube و Facebook در مراحل بعد و مطابق قوانین و شرایط آن سرویس‌ها بررسی می‌شود.</p></section>
    <footer><span>MediaGrab · نسخه اولیه</span><span><CircleHelp size={14}/> دانلود لینک مستقیم</span></footer>
  </main>;
}
