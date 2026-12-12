import { useEffect, useState } from 'react';
import { Capacitor } from '@capacitor/core';
import { MediaConverter } from '@mediagrab/capacitor-media-converter';
import { Film, Music2, FileVideo, FolderOpen, LoaderCircle, X, CheckCircle2, Smartphone } from 'lucide-react';

function formatBytes(bytes) {
  if (!bytes) return 'حجم نامشخص';
  const units = ['B', 'KB', 'MB', 'GB'];
  let value = bytes, index = 0;
  while (value >= 1024 && index < units.length - 1) { value /= 1024; index++; }
  return value.toFixed(index ? 1 : 0) + ' ' + units[index];
}

export default function MediaConverterPanel() {
  const [file, setFile] = useState(null);
  const [mode, setMode] = useState('mp4');
  const [quality, setQuality] = useState('720');
  const [compression, setCompression] = useState('balanced');
  const [progress, setProgress] = useState(0);
  const [running, setRunning] = useState(false);
  const [status, setStatus] = useState('فایل‌های ویدئویی داخل گوشی را بدون اینترنت تبدیل کن.');
  const [result, setResult] = useState(null);
  const [speed, setSpeed] = useState('');

  useEffect(() => {
    if (!Capacitor.isNativePlatform()) return;
    let handle;
    MediaConverter.addListener('conversionProgress', p => {
      setProgress(p.percent || 0);
      setSpeed(p.speed || '');
    }).then(h => { handle = h; }).catch(() => {});
    return () => { if (handle) handle.remove(); };
  }, []);

  const choose = async () => {
    if (!Capacitor.isNativePlatform()) {
      setStatus('انتخاب فایل و تبدیل آفلاین در نسخه اندروید فعال است.');
      return;
    }
    try {
      const picked = await MediaConverter.pickVideo();
      setFile(picked);
      setResult(null);
      setProgress(0);
      setStatus('فایل انتخاب شد؛ حالا نوع خروجی را مشخص کن.');
    } catch (e) {
      if (!String(e?.message || '').includes('لغو')) setStatus(e?.message || 'انتخاب فایل انجام نشد.');
    }
  };

  const start = async () => {
    if (!file || running) return;
    setRunning(true);
    setProgress(0);
    setResult(null);
    setStatus('در حال آماده‌سازی و شروع پردازش روی گوشی…');
    try {
      const done = await MediaConverter.convert({ uri: file.uri, mode, quality, compression });
      setResult(done);
      setProgress(100);
      setStatus('تبدیل با موفقیت انجام شد. فایل در Documents/MediaGrab ذخیره شد.');
    } catch (e) {
      setStatus(e?.message || 'تبدیل انجام نشد.');
    } finally {
      setRunning(false);
    }
  };

  const cancel = async () => {
    try { await MediaConverter.cancel(); } catch {}
    setStatus('درخواست لغو پردازش ارسال شد.');
  };

  return <section className="converter panel">
    <div className="converter-heading">
      <div><span className="eyebrow">پردازش کاملاً آفلاین</span><h2>تبدیل و فشرده‌سازی</h2></div>
      <div className="converter-mark"><Film size={23}/></div>
    </div>
    <p className="converter-intro">ویدئو را از حافظه گوشی یا پوشه دانلود انتخاب کن. فایل از گوشی خارج نمی‌شود.</p>
    <button className="pick-media" onClick={choose} disabled={running}>
      <FolderOpen size={19}/><span>{file ? 'انتخاب فایل دیگر' : 'انتخاب ویدئو از گوشی'}</span>
    </button>
    {file && <div className="selected-file"><FileVideo size={20}/><div className="selected-info"><b>{file.name}</b><small>{formatBytes(file.size)}</small></div></div>}
    <div className="mode-tabs" role="group" aria-label="نوع خروجی">
      <button className={mode === 'mp3' ? 'active' : ''} onClick={() => setMode('mp3')} disabled={running}><Music2 size={17}/> استخراج MP3</button>
      <button className={mode === 'mp4' ? 'active' : ''} onClick={() => setMode('mp4')} disabled={running}><Film size={17}/> تبدیل MP4</button>
      <button className={mode === 'compress' ? 'active' : ''} onClick={() => setMode('compress')} disabled={running}><Smartphone size={17}/> فشرده‌سازی</button>
    </div>
    {mode === 'mp4' && <div className="converter-options"><label>کیفیت خروجی</label><div className="quality-options">{[['480','480p'],['720','720p'],['1080','1080p']].map(([v,l])=><button key={v} className={quality===v?'chosen':''} onClick={()=>setQuality(v)} disabled={running}>{l}</button>)}</div></div>}
    {mode === 'compress' && <div className="converter-options"><label>شدت فشرده‌سازی</label><div className="quality-options">{[['small','حجم کمتر'],['balanced','متعادل'],['high','کیفیت بالاتر']].map(([v,l])=><button key={v} className={compression===v?'chosen':''} onClick={()=>setCompression(v)} disabled={running}>{l}</button>)}</div></div>}
    <div className="converter-actions">
      <button className="convert-button" onClick={start} disabled={!file || running}>{running ? <><LoaderCircle className="spin" size={18}/> در حال پردازش…</> : 'شروع تبدیل'}</button>
      {running && <button className="cancel-button" onClick={cancel} aria-label="لغو"><X size={18}/></button>}
    </div>
    {(running || progress > 0) && <div className="progress-area"><div className="progress-label"><span>{running ? 'پیشرفت عملیات' : 'تکمیل شد'}</span><b>{progress}%</b></div><div className="progress-track"><div className="progress-fill" style={{width: progress + '%'}}/></div>{speed && <small>سرعت پردازش: {speed}</small>}</div>}
    <p className="converter-status" role="status">{result && <CheckCircle2 size={17}/>} {status}</p>
    {result && <div className="result-file"><CheckCircle2 size={19}/><div><b>{result.name}</b><small>{formatBytes(result.size)} · Documents/MediaGrab</small></div></div>}
    <p className="converter-footnote">برای سرعت بیشتر، کدگذاری سخت‌افزاری گوشی در اولویت است؛ اگر دستگاه یا فرمت ورودی پشتیبانی نکند، موتور به کدگذار نرم‌افزاری برمی‌گردد.</p>
  </section>;
}
