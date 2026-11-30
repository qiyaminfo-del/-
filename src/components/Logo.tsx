/** شعار «قيم» (من لوحة البرنامج): ملوّن للخلفيات الفاتحة، وأبيض للمساحات الزرقاء. */
import logoColor from '@/assets/qiyam-logo.webp';
import logoWhite from '@/assets/qiyam-logo-white.webp';

export function Logo({
  variant = 'color',
  className = 'h-12',
}: {
  variant?: 'color' | 'white';
  /** يحدد الارتفاع (مثل h-12)؛ العرض يتبع النسبة */
  className?: string;
}) {
  return (
    <img
      src={variant === 'white' ? logoWhite : logoColor}
      alt="قيم"
      draggable={false}
      className={`w-auto select-none ${className}`}
    />
  );
}
