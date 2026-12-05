import { afterEach, describe, expect, it, vi } from 'vitest';
import { House, BookOpenCheck, ShieldCheck, PhoneCall, ChartPie } from 'lucide-react';
import { buildTourSteps } from '@/lib/tourSteps';
import { detectPlatform, isInstalled, ANDROID_APK_URL } from '@/lib/install';
import { isNativeApp, updateWidget, clearWidget } from '@/lib/nativeApp';

const home = { to: '/', label: 'الرئيسية', icon: House };
const wird = { to: '/wird', label: 'الأوراد', icon: BookOpenCheck };
const myList = { to: '/my-list', label: 'قائمتي', icon: PhoneCall };
const reports = { to: '/reports', label: 'التقارير', icon: ChartPie };
const admin = { to: '/admin', label: 'الإدارة', icon: ShieldCheck };

describe('الجولة التعريفية', () => {
  it('الطالب: يُشرح له ما يملكه فقط وتبدأ بالأوراد', () => {
    const steps = buildTourSteps({
      items: [home, wird],
      overflow: [],
      isStaff: false,
      isAdmin: false,
      manyCircles: false,
      canInstall: true,
    });
    const targets = steps.map((s) => s.target);
    expect(targets).toEqual([undefined, 'nav:/', 'nav:/wird', 'install', 'help', 'account', undefined]);
    expect(steps.find((s) => s.target === 'nav:/wird')!.body).toContain('أورادك اليومية');
    expect(steps[steps.length - 1].body).toContain('«الأوراد»');
    expect(steps.some((s) => s.target === 'nav:/admin')).toBe(false);
  });

  it('المدير: يبدأ من الإدارة، وما في «المزيد» له هدف بديل وملاحظة', () => {
    const steps = buildTourSteps({
      items: [home, myList, wird, reports, admin],
      overflow: ['/reports', '/admin'],
      isStaff: true,
      isAdmin: true,
      manyCircles: true,
      canInstall: false,
    });
    expect(steps[1].target).toBe('circle');
    const adm = steps.find((s) => s.target === 'nav:/admin')!;
    expect(adm.fallback).toBe('nav:more');
    expect(adm.fallbackNote).toContain('المزيد');
    expect(steps.find((s) => s.target === 'nav:/')!.fallback).toBeUndefined();
    expect(steps.some((s) => s.target === 'install')).toBe(false); // مثبّت أصلًا
    expect(steps[steps.length - 1].body).toContain('«الإدارة»');
    expect(steps.find((s) => s.target === 'nav:/wird')!.body).toContain('مستويات الطلاب');
  });

  it('مسؤول التواصل يبدأ من قائمتي', () => {
    const steps = buildTourSteps({
      items: [home, myList, wird],
      overflow: [],
      isStaff: true,
      isAdmin: false,
      manyCircles: false,
      canInstall: true,
    });
    expect(steps[steps.length - 1].body).toContain('«قائمتي»');
  });
});

describe('تثبيت التطبيق', () => {
  const setUA = (ua: string, touch = 0) => {
    vi.spyOn(navigator, 'userAgent', 'get').mockReturnValue(ua);
    Object.defineProperty(navigator, 'maxTouchPoints', { value: touch, configurable: true });
  };
  afterEach(() => vi.restoreAllMocks());

  it('يميّز أندرويد وآيفون وآيباد الحديث والكمبيوتر', () => {
    setUA('Mozilla/5.0 (Linux; Android 14; SM-A54) Chrome/130 Mobile');
    expect(detectPlatform()).toBe('android');
    setUA('Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) Safari');
    expect(detectPlatform()).toBe('ios');
    setUA('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) Safari', 5);
    expect(detectPlatform()).toBe('ios');
    setUA('Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/130');
    expect(detectPlatform()).toBe('desktop');
  });

  it('في المتصفح العادي ليس مثبّتًا', () => {
    expect(isInstalled()).toBe(false);
  });

  it('رابط تطبيق أندرويد من إصدارات المستودع الرسمي عبر https', () => {
    expect(ANDROID_APK_URL).toMatch(/^https:\/\/github\.com\/qiyaminfo-del\/-\/releases\/latest\/download\/qiyam\.apk$/);
  });
});

describe('جسر الويدجت', () => {
  it('في المتصفح لا يفعل شيئًا ولا يرمي خطأ', async () => {
    expect(isNativeApp()).toBe(false);
    await expect(
      updateWidget({ name: 'محمد', circle: 'المجلس', next: '', items: [], at: Date.now() }),
    ).resolves.toBeUndefined();
    await expect(clearWidget()).resolves.toBeUndefined();
  });
});
