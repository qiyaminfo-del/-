/**
 * تثبيت «قيم» كتطبيق:
 * - أندرويد: تطبيق كامل (APK) فيه ويدجت المهام على الشاشة الرئيسية، أو تطبيق ويب خفيف بلمسة.
 * - آيفون: «إضافة إلى الشاشة الرئيسية» من زر المشاركة في سفاري (أبل لا تسمح بغيرها خارج متجرها).
 * - الكمبيوتر: تثبيت تطبيق الويب من المتصفح.
 */
import { useEffect, useState } from 'react';
import { isNativeApp } from '@/lib/nativeApp';

/** أحدث نسخة من تطبيق أندرويد، من صفحة الإصدارات في GitHub */
export const ANDROID_APK_URL = 'https://github.com/qiyaminfo-del/-/releases/latest/download/qiyam.apk';

export type Platform = 'android' | 'ios' | 'desktop';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

let deferred: BeforeInstallPromptEvent | null = null;
const listeners = new Set<() => void>();
const notify = () => listeners.forEach((l) => l());

/** يُستدعى مبكرًا جدًا (main.tsx) لأن المتصفح يطلق الحدث مرة واحدة عند الفتح */
export function captureInstallPrompt() {
  if (typeof window === 'undefined') return;
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault(); // نعرض زرنا نحن بدل شريط المتصفح الافتراضي
    deferred = e as BeforeInstallPromptEvent;
    notify();
  });
  window.addEventListener('appinstalled', () => {
    deferred = null;
    markDismissed();
    notify();
  });
}

export function detectPlatform(): Platform {
  const ua = navigator.userAgent;
  if (/android/i.test(ua)) return 'android';
  // آيباد الحديث يعرّف نفسه «ماك» لكنه يدعم اللمس
  if (/iphone|ipad|ipod/i.test(ua) || (/macintosh/i.test(ua) && navigator.maxTouchPoints > 1)) return 'ios';
  return 'desktop';
}

/** مفتوح أصلًا كتطبيق (مثبّت من المتصفح، أو داخل تطبيق أندرويد) */
export function isInstalled(): boolean {
  if (isNativeApp()) return true;
  const standalone = window.matchMedia?.('(display-mode: standalone)').matches;
  const iosStandalone = (navigator as Navigator & { standalone?: boolean }).standalone === true;
  return Boolean(standalone || iosStandalone);
}

/** يطلب نافذة التثبيت من المتصفح؛ يرجع true إن ثبّته المستخدم */
export async function promptInstall(): Promise<boolean> {
  if (!deferred) return false;
  const ev = deferred;
  deferred = null;
  notify();
  await ev.prompt();
  const { outcome } = await ev.userChoice;
  return outcome === 'accepted';
}

const DISMISS_KEY = 'qiyam.install.dismissed';
const REMIND_AFTER_MS = 7 * 24 * 60 * 60 * 1000;

export function markDismissed() {
  try {
    localStorage.setItem(DISMISS_KEY, String(Date.now()));
  } catch {
    /* اختياري */
  }
}

function recentlyDismissed(): boolean {
  try {
    const t = Number(localStorage.getItem(DISMISS_KEY));
    return Number.isFinite(t) && t > 0 && Date.now() - t < REMIND_AFTER_MS;
  } catch {
    return false;
  }
}

export interface InstallState {
  platform: Platform;
  installed: boolean;
  /** المتصفح جاهز لتثبيت تطبيق الويب بلمسة */
  canPrompt: boolean;
  /** نعرض تنبيه «ثبّت التطبيق» تلقائيًا؟ (غير مثبّت، ولم يُغلقه خلال أسبوع) */
  shouldNudge: boolean;
}

export function useInstall(): InstallState {
  const [, force] = useState(0);
  useEffect(() => {
    const l = () => force((n) => n + 1);
    listeners.add(l);
    const mq = window.matchMedia?.('(display-mode: standalone)');
    mq?.addEventListener?.('change', l);
    return () => {
      listeners.delete(l);
      mq?.removeEventListener?.('change', l);
    };
  }, []);
  const installed = isInstalled();
  return {
    platform: detectPlatform(),
    installed,
    canPrompt: deferred !== null,
    shouldNudge: !installed && !recentlyDismissed(),
  };
}

/** لإعادة فتح نافذة التثبيت من أي زر */
const OPEN_EVENT = 'qiyam:install';
export function openInstall() {
  window.dispatchEvent(new Event(OPEN_EVENT));
}
export function onOpenInstall(fn: () => void) {
  window.addEventListener(OPEN_EVENT, fn);
  return () => window.removeEventListener(OPEN_EVENT, fn);
}
