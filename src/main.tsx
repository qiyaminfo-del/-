import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App';
import { FeedbackHost } from '@/components/feedback';
// IBM Plex Sans Arabic (ترخيص OFL مفتوح): نفس خط منصة راصد.
// وزنان فقط (عادي وعريض) لتخفيف التحميل على شبكات الجوال؛ المتوسط يُعرض عاديًا وشبه العريض عريضًا
import '@fontsource/ibm-plex-sans-arabic/400.css';
import '@fontsource/ibm-plex-sans-arabic/700.css';
import './index.css';
import { captureInstallPrompt } from '@/lib/install';

// قبل أي شيء: المتصفح يعلن «جاهز للتثبيت» مرة واحدة فقط عند الفتح
captureInstallPrompt();

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <App />
    <FeedbackHost />
  </React.StrictMode>,
);

// يفتح التطبيق بلا إنترنت في قاعات ضعيفة الشبكة. في التطوير يعطّل إعادة التحميل الفوري، فنسجّله في الإنتاج فقط.
if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js').catch((e) => console.warn('[قيم] تعذّر تسجيل عامل الخدمة', e));
  });
}
