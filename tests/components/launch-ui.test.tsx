import { act, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const h = vi.hoisted(() => ({
  updateUser: vi.fn(),
  update: vi.fn(),
  eq: vi.fn(),
  signOut: vi.fn(),
}));

vi.mock('@/lib/supabase', () => ({
  isConfigured: true,
  supabase: {
    auth: { updateUser: h.updateUser, signOut: h.signOut, getSession: () => Promise.resolve({ data: { session: null } }) },
    from: () => ({ update: (v: unknown) => (h.update(v), { eq: h.eq }) }),
  },
}));

import { FeedbackHost, ask, askText, toast } from '@/components/feedback';
import { AutoField } from '@/components/ui';
import { AccountSheet } from '@/components/AccountSheet';
import { SummaryView } from '@/components/SummaryView';
import { useApp } from '@/store/session';

beforeEach(() => {
  h.updateUser.mockReset().mockResolvedValue({ error: null });
  h.update.mockReset();
  h.eq.mockReset().mockResolvedValue({ error: null });
});

describe('رسائل وتأكيدات داخل التطبيق', () => {
  it('ask: «تأكيد» يرجع true و«إلغاء» يرجع false، بلا نوافذ المتصفح', async () => {
    const native = vi.spyOn(window, 'confirm');
    render(<FeedbackHost />);
    const user = userEvent.setup();

    let result: Promise<boolean>;
    act(() => void (result = ask({ title: 'حذف التكليف؟', body: 'لا يمكن التراجع', confirm: 'حذف', danger: true })));
    const dialog = await screen.findByRole('alertdialog', { name: 'حذف التكليف؟' });
    expect(dialog).toHaveTextContent('لا يمكن التراجع');
    await user.click(screen.getByRole('button', { name: 'حذف' }));
    await expect(result!).resolves.toBe(true);

    act(() => void (result = ask({ title: 'متأكد؟' })));
    await user.click(await screen.findByRole('button', { name: 'إلغاء' }));
    await expect(result!).resolves.toBe(false);
    expect(native).not.toHaveBeenCalled();
  });

  it('Esc يلغي التأكيد', async () => {
    render(<FeedbackHost />);
    let result: Promise<boolean>;
    act(() => void (result = ask({ title: 'متأكد؟' })));
    await screen.findByRole('alertdialog');
    await userEvent.keyboard('{Escape}');
    await expect(result!).resolves.toBe(false);
  });

  it('askText: لا يقبل نصًا أقصر من الحد، ويرجع النص منقّحًا', async () => {
    render(<FeedbackHost />);
    const user = userEvent.setup();
    let result: Promise<string | null>;
    act(() => void (result = askText({ title: 'عكس الإيصال', label: 'سبب العكس', confirm: 'عكس', minLength: 3 })));
    const input = await screen.findByLabelText('سبب العكس');
    const ok = screen.getByRole('button', { name: 'عكس' });
    await user.type(input, 'خط');
    expect(ok).toBeDisabled();
    await user.type(input, 'أ في المبلغ  ');
    expect(ok).toBeEnabled();
    await user.click(ok);
    await expect(result!).resolves.toBe('خطأ في المبلغ');
  });

  it('toast يظهر ويُخفى، والخطأ بدور alert', async () => {
    render(<FeedbackHost />);
    act(() => toast('حُفظت الملاحظة'));
    expect(await screen.findByRole('status')).toHaveTextContent('حُفظت الملاحظة');
    act(() => toast('تعذّر الحفظ', 'error'));
    expect(await screen.findByRole('alert')).toHaveTextContent('تعذّر الحفظ');
    await userEvent.click(screen.getAllByRole('button', { name: 'إخفاء' })[0]);
    await waitFor(() => expect(screen.queryByText('حُفظت الملاحظة')).toBeNull());
  });
});

describe('الحقل ذو الحفظ التلقائي', () => {
  it('لا يحفظ عند الفتح، ويحفظ بعد التعديل مرة واحدة', async () => {
    const onSave = vi.fn();
    render(<AutoField label="الاسم" value="أحمد" onSave={onSave} />);
    await new Promise((r) => setTimeout(r, 800));
    expect(onSave).not.toHaveBeenCalled();

    await userEvent.type(screen.getByLabelText('الاسم'), ' علي');
    await waitFor(() => expect(onSave).toHaveBeenCalledTimes(1), { timeout: 2000 });
    expect(onSave).toHaveBeenCalledWith('أحمد علي');
    expect(await screen.findByText('تم الحفظ')).toBeInTheDocument();
  });

  it('إغلاق النافذة قبل انقضاء المهلة لا يُضيّع آخر ما كُتب', async () => {
    const onSave = vi.fn();
    const { unmount } = render(<AutoField label="الهاتف" value="" onSave={onSave} />);
    await userEvent.type(screen.getByLabelText('الهاتف'), '0100');
    unmount();
    expect(onSave).toHaveBeenCalledWith('0100');
  });
});

describe('حسابي', () => {
  const setUser = () =>
    useApp.setState({
      loading: false,
      auth: { user: { id: 'me' } } as never,
      profile: { id: 'me', full_name: 'أحمد الشريف', phone: '0100', username: 'ahmed' } as never,
      roles: [],
      circles: [{ id: 'A', name: 'المجلس العام' } as never],
      activeCircleId: 'A',
      pendingSync: 0,
    });

  it('يعرض الاسم واسم المستخدم ويحدد «طالب» لمن لا دور له', () => {
    setUser();
    render(<AccountSheet open onClose={() => {}} />);
    expect(screen.getByRole('dialog', { name: 'حسابي' })).toHaveTextContent('أحمد الشريف');
    expect(screen.getByText('@ahmed')).toBeInTheDocument();
    expect(screen.getByText('طالب')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /تسجيل الخروج/ })).toBeInTheDocument();
  });

  it('تغيير كلمة المرور: ٨ أحرف وتطابق، ثم تُرسل لـ Supabase Auth', async () => {
    setUser();
    render(
      <>
        <AccountSheet open onClose={() => {}} />
        <FeedbackHost />
      </>,
    );
    const user = userEvent.setup();
    await user.click(screen.getByRole('button', { name: /تغيير كلمة المرور/ }));
    await user.type(screen.getByLabelText('كلمة المرور الجديدة'), 'short');
    await user.type(screen.getByLabelText('أعد كتابتها'), 'short');
    await user.click(screen.getByRole('button', { name: 'حفظ كلمة المرور' }));
    expect(screen.getByText(/٨ أحرف على الأقل/)).toBeInTheDocument();

    await user.clear(screen.getByLabelText('كلمة المرور الجديدة'));
    await user.type(screen.getByLabelText('كلمة المرور الجديدة'), 'longpassword1');
    await user.clear(screen.getByLabelText('أعد كتابتها'));
    await user.type(screen.getByLabelText('أعد كتابتها'), 'longpassword2');
    await user.click(screen.getByRole('button', { name: 'حفظ كلمة المرور' }));
    expect(screen.getByText('الكلمتان غير متطابقتين.')).toBeInTheDocument();
    expect(h.updateUser).not.toHaveBeenCalled();

    await user.clear(screen.getByLabelText('أعد كتابتها'));
    await user.type(screen.getByLabelText('أعد كتابتها'), 'longpassword1');
    await user.click(screen.getByRole('button', { name: 'حفظ كلمة المرور' }));
    expect(h.updateUser).toHaveBeenCalledWith({ password: 'longpassword1' });
    expect(await screen.findByRole('status')).toHaveTextContent('غُيّرت كلمة المرور');
  });

  it('تعديل الرقم يُحفظ على ملفي أنا فقط', async () => {
    setUser();
    render(<AccountSheet open onClose={() => {}} />);
    await userEvent.type(screen.getByLabelText('رقم الهاتف (واتساب)'), '9');
    await waitFor(() => expect(h.update).toHaveBeenCalledWith({ phone: '01009' }), { timeout: 2000 });
    expect(h.eq).toHaveBeenCalledWith('id', 'me');
  });
});

describe('عرض الملخص', () => {
  it('يعرض التكليف بشارة نوعه، ولا يُدخل أي HTML من النص', () => {
    const { container } = render(<SummaryView md={'## الفوائد\n- [عبادة] ورد يومي\n- <img src=x onerror=alert(1)>'} />);
    expect(screen.getByRole('heading', { name: 'الفوائد' })).toBeInTheDocument();
    expect(screen.getByText('عبادة')).toHaveClass('chip');
    expect(container.querySelector('img')).toBeNull();
    expect(screen.getByText('<img src=x onerror=alert(1)>')).toBeInTheDocument();
  });
});
