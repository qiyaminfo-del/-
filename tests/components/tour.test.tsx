import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Tour, startTour, isTourDone, type TourStep } from '@/components/Tour';

const steps: TourStep[] = [
  { title: 'أهلًا بك في قيم', body: 'مقدمة' },
  { target: 'nav:/wird', title: 'الأوراد', body: 'أورادك' },
  { title: 'من أين تبدأ؟', body: 'ابدأ' },
];

beforeEach(() => {
  localStorage.clear();
  vi.useFakeTimers();
});
afterEach(() => vi.useRealTimers());

describe('الجولة التعريفية', () => {
  it('تظهر تلقائيًا أول مرة، وتنتقل بالأزرار، وتُحفظ منتهيةً', () => {
    render(<Tour uid="u1" steps={steps} autoStart />);
    act(() => vi.advanceTimersByTime(700));
    expect(screen.getByRole('dialog')).toHaveTextContent('أهلًا بك في قيم');

    fireEvent.click(screen.getByRole('button', { name: /ابدأ الجولة/ }));
    expect(screen.getByRole('dialog')).toHaveTextContent('الأوراد');
    fireEvent.click(screen.getByRole('button', { name: 'السابق' }));
    expect(screen.getByRole('dialog')).toHaveTextContent('أهلًا بك في قيم');

    fireEvent.keyDown(document, { key: 'ArrowLeft' });
    fireEvent.keyDown(document, { key: 'ArrowLeft' });
    fireEvent.click(screen.getByRole('button', { name: /تمام، لنبدأ/ }));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(isTourDone('u1')).toBe(true);
  });

  it('لا تظهر تلقائيًا لمن أنهاها، وتُفتح يدويًا من الزر', () => {
    localStorage.setItem('qiyam.tour.v1.u2', '1');
    render(<Tour uid="u2" steps={steps} autoStart />);
    act(() => vi.advanceTimersByTime(1000));
    expect(screen.queryByRole('dialog')).toBeNull();

    act(() => startTour());
    expect(screen.getByRole('dialog')).toBeInTheDocument();
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('«لاحقًا» يغلقها ولا تعود تلقائيًا', () => {
    render(<Tour uid="u3" steps={steps} autoStart />);
    act(() => vi.advanceTimersByTime(700));
    fireEvent.click(screen.getByRole('button', { name: 'لاحقًا' }));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(isTourDone('u3')).toBe(true);
  });
});
