/** خطوات الجولة التعريفية: تُبنى من الشاشات الظاهرة للمستخدم فعلًا، فلا يُشرح له ما لا يملكه. */
import { CircleHelp, Download, Flag, Sparkles, Building2, UserRound, type LucideIcon } from 'lucide-react';
import type { TourStep } from '@/components/Tour';

interface NavLike {
  to: string;
  label: string;
  icon: LucideIcon;
}

/** ماذا تفعل في كل شاشة؛ للطالب نص، وللفريق نص */
const ABOUT: Record<string, { staff: string; student?: string }> = {
  '/': {
    staff: 'ابدأ يومك من هنا: موعد المجلس القادم، وما عليك الآن من مهام بحسب دورك، مع رابط مباشر لكل مهمة.',
    student: 'ابدأ من هنا كل يوم: موعد المجلس القادم وما يخصك، مع رابط مباشر لأورادك.',
  },
  '/wird': {
    staff: 'مستويات الطلاب وأورادهم: عيّن لكل طالب مستواه، ثم اضغط اسمه لمتابعة أوراده يومًا بيوم.',
    student: 'أورادك اليومية: اختر اليوم وعلّم على ما أنجزته من الورد والعبادات، وكل علامة تُحفظ فورًا.',
  },
  '/lessons': {
    staff: 'الدروس: ملخص كل مجلس بعد اعتماده، يراه الطلاب ويرجعون إليه متى شاؤوا.',
    student: 'الدروس: ملخص كل مجلس بمحاوره وفوائده وتكاليفه، مع التسجيل إن وُجد. راجعه بعد كل مجلس.',
  },
  '/me': {
    staff: 'سجلّي: حضورك ورسومك.',
    student: 'سجلّي: حضورك مجلسًا مجلسًا ونسبة التزامك، ورسومك وإيصالاتك. لا يراه غيرك وغير المسؤولين.',
  },
  '/my-list': {
    staff: 'الطلاب المسندون إليك: تواصل مع كل طالب بالواتساب أو الاتصال، وسجّل هل أكّد حضوره المجلس القادم.',
  },
  '/attendance': {
    staff: 'كشف الحضور: سجّل لكل طالب حاضر أو متأخر أو غائب، ويُسجَّل وقت الوصول بالدقيقة، ويعمل حتى بلا إنترنت.',
  },
  '/fees': {
    staff: 'الرسوم: ما على كل طالب وما دفعه. سجّل دفعة أو إعفاء من سجله، وذكّر المتأخر برسالة واتساب جاهزة.',
  },
  '/tasks': {
    staff: 'التكاليف: أضف تكاليف المجلس، ثم اضغط خانة الطالب لتسجيل حالته أو سؤاله عنه. اضغط «متعثر» لترى من يحتاج سؤالًا.',
  },
  '/summaries': {
    staff: 'التفريغ: اكتب ملخص المجلس وانشره، والمستهدف خلال ٤٨ ساعة من انعقاده.',
  },
  '/report': {
    staff: 'تقرير المجلس: صورة كاملة عن الجلسة: من أكّد ومن حضر ومن تأخر.',
  },
  '/team': {
    staff: 'أداء الفريق: نسبة إنجاز كل مسؤول، محسوبة مما سجّله فعلًا لا من تقرير يكتبه عن نفسه.',
  },
  '/reports': {
    staff: 'التقارير: الالتزام بالأوراد والحضور والرسوم خلال فترة تختارها، لكل طالب ولكل المجلس.',
  },
  '/admin': {
    staff: 'الإدارة: أضف الأعضاء بأسماء مستخدمين وأسند لهم الأدوار، ونظّم المجموعات والجلسات.',
  },
};

export function buildTourSteps({
  items,
  overflow,
  isStaff,
  isAdmin,
  manyCircles,
  canInstall,
}: {
  items: NavLike[];
  /** الشاشات التي تقع داخل «المزيد» على الهاتف */
  overflow: string[];
  isStaff: boolean;
  isAdmin: boolean;
  manyCircles: boolean;
  canInstall: boolean;
}): TourStep[] {
  const steps: TourStep[] = [
    {
      title: 'أهلًا بك في قيم',
      body: 'جولة قصيرة تعرّفك أين تجد كل شيء وبماذا تبدأ، في أقل من دقيقة.',
      icon: Sparkles,
    },
  ];

  if (manyCircles) {
    steps.push({
      target: 'circle',
      title: 'اختر المجلس',
      body: 'كل الشاشات تعرض بيانات المجلس المختار هنا؛ بدّله متى أردت.',
      icon: Building2,
    });
  }

  for (const n of items) {
    const about = ABOUT[n.to];
    if (!about) continue;
    const text = isStaff ? about.staff : (about.student ?? about.staff);
    const inMore = overflow.includes(n.to);
    steps.push({
      target: `nav:${n.to}`,
      fallback: inMore ? 'nav:more' : undefined,
      fallbackNote: inMore ? 'تجدها داخل «المزيد».' : undefined,
      title: n.label,
      body: text,
      icon: n.icon,
    });
  }

  if (canInstall) {
    steps.push({
      target: 'install',
      title: 'ثبّت التطبيق',
      body: 'ثبّت «قيم» على جوالك ليفتح بلمسة من الشاشة الرئيسية، أسرع ومن غير متصفح.',
      icon: Download,
    });
  }

  steps.push({
    target: 'help',
    title: 'الجولة متاحة دائمًا',
    body: 'من هذا الزر تعيد الجولة في أي وقت.',
    icon: CircleHelp,
  });

  steps.push({
    target: 'account',
    title: 'حسابي',
    body: 'اضغط صورتك لتعديل اسمك ورقمك، وتغيير كلمة المرور، وتسجيل الخروج.',
    icon: UserRound,
  });

  const has = (to: string) => items.some((n) => n.to === to);
  const start = isAdmin
    ? 'ابدأ من «الإدارة»: أضف أعضاء الفريق والطلاب وحدد أدوارهم، ثم أنشئ أول جلسة من تبويب «الجلسات».'
    : !isStaff
      ? 'ابدأ من «الأوراد»: علّم على ورد اليوم، وارجع إليه كل يوم.'
      : has('/my-list')
        ? 'ابدأ من «قائمتي»: تواصل مع طلابك وسجّل تأكيدهم قبل المجلس.'
        : has('/attendance')
          ? 'ابدأ من «الحضور»: افتح كشف الجلسة وسجّل الحضور أولًا بأول.'
          : 'ابدأ من «الرئيسية»: تجد فيها ما عليك الآن.';
  steps.push({ title: 'من أين تبدأ؟', body: start, icon: Flag });
  return steps;
}
