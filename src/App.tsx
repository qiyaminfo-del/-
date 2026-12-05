import { lazy, useEffect, type ComponentType } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { useApp } from '@/store/session';
import Layout from '@/components/Layout';
import { Loading } from '@/components/ui';
import Login from '@/pages/Login';
import Home from '@/pages/Home';

// كل صفحة تُحمَّل عند فتحها فقط، فتفتح شاشة الدخول والرئيسية أسرع على شبكات الجوال.
// بعد نشر نسخة جديدة قد تختفي ملفات النسخة القديمة؛ فنعيد تحميل الصفحة مرة واحدة لنأخذ الجديدة.
function lazyPage(load: () => Promise<{ default: ComponentType }>) {
  return lazy(() =>
    load().then(
      (m) => {
        sessionStorage.removeItem('qiyam.chunk-reload');
        return m;
      },
      (err) => {
        if (!sessionStorage.getItem('qiyam.chunk-reload')) {
          sessionStorage.setItem('qiyam.chunk-reload', '1');
          window.location.reload();
          return new Promise<never>(() => {});
        }
        throw err;
      },
    ),
  );
}

const MyList = lazyPage(() => import('@/pages/MyList'));
const Attendance = lazyPage(() => import('@/pages/Attendance'));
const Fees = lazyPage(() => import('@/pages/Fees'));
const Tasks = lazyPage(() => import('@/pages/Tasks'));
const Summaries = lazyPage(() => import('@/pages/Summaries'));
const SessionReport = lazyPage(() => import('@/pages/SessionReport'));
const TeamReport = lazyPage(() => import('@/pages/TeamReport'));
const Admin = lazyPage(() => import('@/pages/Admin'));
const Wird = lazyPage(() => import('@/pages/Wird'));
const Reports = lazyPage(() => import('@/pages/Reports'));
const Lessons = lazyPage(() => import('@/pages/Lessons'));
const Me = lazyPage(() => import('@/pages/Me'));

export default function App() {
  const { loading, auth, init } = useApp();

  useEffect(() => {
    void init();
  }, [init]);

  if (loading) return <Loading label="جارٍ فتح المنصة…" />;
  if (!auth) return <Login />;

  return (
    <BrowserRouter>
      <Routes>
        <Route element={<Layout />}>
          <Route index element={<Home />} />
          <Route path="my-list" element={<MyList />} />
          <Route path="attendance" element={<Attendance />} />
          <Route path="fees" element={<Fees />} />
          <Route path="tasks" element={<Tasks />} />
          <Route path="summaries" element={<Summaries />} />
          <Route path="report" element={<SessionReport />} />
          <Route path="team" element={<TeamReport />} />
          <Route path="wird" element={<Wird />} />
          <Route path="reports" element={<Reports />} />
          <Route path="lessons" element={<Lessons />} />
          <Route path="me" element={<Me />} />
          <Route path="admin" element={<Admin />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Route>
      </Routes>
    </BrowserRouter>
  );
}
