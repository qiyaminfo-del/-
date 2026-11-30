/**
 * الجسر مع تطبيق أندرويد (Capacitor). في المتصفح كل الدوال هنا لا تفعل شيئًا.
 * التطبيق يفتح الموقع الحي نفسه، فكل تحديث للموقع يصل للتطبيق فورًا بلا تحديث من المستخدم.
 */
import { Capacitor, registerPlugin } from '@capacitor/core';

export interface WidgetItem {
  title: string;
  detail: string;
  tone: 'bad' | 'warn' | 'good' | 'neutral';
  /** الشاشة التي تُفتح عند لمس المهمة في الويدجت */
  path: string;
}

export interface WidgetSnapshot {
  name: string;
  circle: string;
  /** موعد المجلس القادم نصًا جاهزًا للعرض */
  next: string;
  items: WidgetItem[];
  /** وقت آخر تحديث (ms) */
  at: number;
}

interface QiyamWidgetPlugin {
  update(options: { json: string }): Promise<void>;
  clear(): Promise<void>;
}

const QiyamWidget = registerPlugin<QiyamWidgetPlugin>('QiyamWidget');

export function isNativeApp(): boolean {
  try {
    return Capacitor.isNativePlatform();
  } catch {
    return false;
  }
}

/** يرسل مهام المستخدم لويدجت الشاشة الرئيسية (بلا أي بيانات دخول) */
export async function updateWidget(snapshot: WidgetSnapshot): Promise<void> {
  if (!isNativeApp()) return;
  try {
    await QiyamWidget.update({ json: JSON.stringify({ ...snapshot, items: snapshot.items.slice(0, 6) }) });
  } catch (e) {
    console.warn('[قيم] تعذّر تحديث الويدجت', e);
  }
}

/** عند الخروج: لا تبقى مهام هذا الحساب ظاهرة على الشاشة */
export async function clearWidget(): Promise<void> {
  if (!isNativeApp()) return;
  try {
    await QiyamWidget.clear();
  } catch {
    /* لا شيء نفعله */
  }
}
