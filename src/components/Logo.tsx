/** شعار «قيم» (من لوحة البرنامج): ملوّن للخلفيات الفاتحة، وأبيض للمساحات الزرقاء. */
import logoColor from '@/assets/qiyam-logo.webp';
import logoWhite from '@/assets/qiyam-logo-white.webp';

export function Logo({
  variant = 'color',
  className = 'h-12',
  lazy = false,
}: {
  variant?: 'color' | 'white';
  /** للشعار المخفي في بعض المقاسات: لا يُحمَّل إلا إذا ظهر */
  lazy?: boolean;
  /** يحدد الارتفاع (مثل h-12)؛ العرض يتبع النسبة */
  className?: string;
}) {
  return (
    <img
      src={variant === 'white' ? logoWhite : logoColor}
      alt="قيم"
      width={variant === 'white' ? 600 : 480}
      height={variant === 'white' ? 356 : 285}
      loading={lazy ? 'lazy' : undefined}
      decoding="async"
      draggable={false}
      className={`w-auto select-none ${className}`}
    />
  );
}
