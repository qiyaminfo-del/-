/** @type {import('tailwindcss').Config} */
/**
 * هوية «قيم» — برنامج تربوي لمتابعة الأساسيات والتمسيك بها.
 * مأخوذة من لوحة البرنامج نفسها: أزرق الشعار الملكي (#0475BF)، وسماوي الفراشة، وخلفية زرقاء
 * فاتحة بنقش زهري، وكحلي النص. مرحة وواضحة، بلا صخب.
 *
 * الصفحات تستخدم أسماء Tailwind المعتادة؛ لذا:
 *  - brand = أزرق الشعار (الأساس)
 *  - gold  = سماوي الفراشة (اللمسة) — أبقينا الاسم كي لا تتغير الصفحات
 *  - emerald / rose / amber / sky = ألوان الحالة، منسجمة مع الأزرق
 *
 * الخطوط: `--font-display` و`--font-sans` في src/index.css وحدهما.
 */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      fontFamily: {
        sans: ['var(--font-sans)', 'system-ui', 'sans-serif'],
        display: ['var(--font-display)', 'var(--font-sans)', 'sans-serif'],
      },
      colors: {
        // أزرق الشعار: الأساس (600 = لون الشعار بالضبط)
        brand: {
          50: '#eef6fc',
          100: '#d9ebf8',
          200: '#b4d8f1',
          300: '#7fbde6',
          400: '#3f9bd7',
          500: '#1784ca',
          600: '#0475bf',
          700: '#05609e',
          800: '#0a4d80',
          900: '#0d3d66',
          950: '#0a2747',
        },
        // سماوي الفراشة: اللمسة
        gold: {
          50: '#ecfbff',
          100: '#d2f4fd',
          200: '#a6e9fb',
          300: '#6bd8f5',
          400: '#2ec3ec',
          500: '#0fa7d4',
          600: '#0a86ae',
          700: '#0e6b8c',
        },
        emerald: {
          50: '#edfaf4',
          100: '#d4f3e5',
          200: '#a9e6cc',
          500: '#27a774',
          600: '#1a8b5f',
          700: '#15704e',
          800: '#135a40',
        },
        rose: {
          50: '#fdf1f4',
          100: '#fbe0e7',
          200: '#f5bfcd',
          500: '#dc5476',
          600: '#c43a5e',
          700: '#a02c4b',
          800: '#80253e',
        },
        amber: {
          50: '#fff8eb',
          100: '#ffedc9',
          200: '#ffd98d',
          400: '#f5b335',
          500: '#e59a17',
          600: '#c47c0d',
          700: '#9d600f',
          800: '#7e4d12',
        },
        sky: {
          100: '#e4f0fb',
          200: '#c6def4',
          600: '#2f6fb0',
          800: '#1d4a7a',
        },
        // رماديات باردة بلمسة زرقاء
        stone: {
          50: '#f6f9fc',
          100: '#edf2f8',
          200: '#dfe7f0',
          300: '#c8d3e0',
          400: '#9aa8ba',
          500: '#6d7b8f',
          700: '#3b4859',
        },
        ink: {
          DEFAULT: '#1b2a40',
          soft: '#536279',
          faint: '#8a97ab',
        },
        surface: '#eef3f9',
        line: '#dbe4ef',
        side: '#ffffff',
      },
      boxShadow: {
        card: '0 1px 2px rgba(13,61,102,.05), 0 2px 10px rgba(13,61,102,.05)',
        lift: '0 2px 4px rgba(13,61,102,.06), 0 14px 30px rgba(13,61,102,.11)',
        sheet: '0 -8px 40px rgba(10,39,71,.22)',
      },
      borderRadius: {
        '2xl': '1.125rem',
        '3xl': '1.5rem',
      },
      keyframes: {
        rise: { from: { opacity: 0, transform: 'translateY(8px)' }, to: { opacity: 1, transform: 'none' } },
        fade: { from: { opacity: 0 }, to: { opacity: 1 } },
        sheet: { from: { opacity: 0, transform: 'translateY(24px)' }, to: { opacity: 1, transform: 'none' } },
        sway: { '0%,100%': { transform: 'rotate(-2deg)' }, '50%': { transform: 'rotate(2deg)' } },
      },
      animation: {
        rise: 'rise .35s cubic-bezier(.2,.7,.2,1) both',
        fade: 'fade .2s ease-out both',
        sheet: 'sheet .28s cubic-bezier(.2,.8,.2,1) both',
        sway: 'sway 6s ease-in-out infinite',
      },
    },
  },
  plugins: [],
};
