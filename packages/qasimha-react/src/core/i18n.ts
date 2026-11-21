import type { Language } from './types';

export interface Copy {
  wordmark: string;
  summary: string;
  learnMore: string;
  interestFree: string;
  sharia: string;
  optionTitle: string;
  optionSub: string;
  optionUnavailable: string;
  payButton: string;
  paying: string;
  popupLoadingTitle: string;
  popupLoading: string;
  popupOpen: string;
  popupLost: string;
  popupReopen: string;
  popupCancel: string;
  dialogTitle: string;
  merchantLine: string;
  colNo: string;
  colDue: string;
  colAmount: string;
  fees: string;
  total: string;
  howTitle: string;
  steps: string[];
  compliance: string;
  close: string;
  today: string;
}

const ar: Copy = {
  wordmark: 'قسّمها',
  summary: 'قسّمها على {plan} بقيمة {money}',
  learnMore: 'المزيد',
  interestFree: 'بدون فوائد',
  sharia: 'متوافق مع الشريعة',
  optionTitle: 'ادفع على دفعات مع قسّمها',
  optionSub: '{plan} بقيمة {money}',
  optionUnavailable: 'قسّم مشترياتك على دفعات شهرية ميسّرة.',
  payButton: 'ادفع مع قسّمها',
  paying: 'جارٍ تحويلك إلى قسّمها…',
  popupLoadingTitle: 'قسّمها',
  popupLoading: 'جارٍ فتح صفحة الدفع الآمنة…',
  popupOpen: 'أكمل الدفع في نافذة قسّمها.',
  popupLost: 'لا ترى نافذة الدفع؟',
  popupReopen: 'افتح النافذة مجددًا',
  popupCancel: 'إلغاء',
  dialogTitle: 'قسّمها على {plan}',
  merchantLine: 'متاح لدى {merchant}',
  colNo: 'الدفعة',
  colDue: 'الاستحقاق',
  colAmount: 'المبلغ',
  fees: 'الرسوم (شاملة الضريبة)',
  total: 'الإجمالي المستحق',
  howTitle: 'كيف تعمل؟',
  steps: [
    'اختر «قسّمها» كطريقة دفع عند إتمام الشراء.',
    'وثّق هويتك عبر نفاذ ورمز التحقق خلال دقائق.',
    'ادفع الدفعة الأولى الآن واستلم مشترياتك، وتُخصم الدفعات المتبقية تلقائيًا.',
  ],
  compliance: '[نص الإفصاح النظامي — بانتظار اعتماد العميل]',
  close: 'إغلاق',
  today: 'اليوم',
};

const en: Copy = {
  wordmark: 'Qasimha',
  summary: 'Split into {plan} of {money}',
  learnMore: 'Learn more',
  interestFree: 'Interest-free',
  sharia: 'Sharia-compliant',
  optionTitle: 'Pay in instalments with Qasimha',
  optionSub: '{plan} of {money}',
  optionUnavailable: 'Split your purchase into easy monthly instalments.',
  payButton: 'Pay with Qasimha',
  paying: 'Taking you to Qasimha…',
  popupLoadingTitle: 'Qasimha',
  popupLoading: 'Opening the secure checkout…',
  popupOpen: 'Complete your payment in the Qasimha window.',
  popupLost: "Can't see the payment window?",
  popupReopen: 'Open it again',
  popupCancel: 'Cancel',
  dialogTitle: 'Split into {plan}',
  merchantLine: 'Available at {merchant}',
  colNo: 'Payment',
  colDue: 'Due',
  colAmount: 'Amount',
  fees: 'Fees (incl. VAT)',
  total: 'Total payable',
  howTitle: 'How it works',
  steps: [
    'Choose Qasimha as your payment method at checkout.',
    'Verify your identity with Nafath and a one-time code in minutes.',
    'Pay the first instalment now and receive your order; the remaining instalments are charged automatically.',
  ],
  compliance: '[Regulatory disclosure statement — pending client sign-off]',
  close: 'Close',
  today: 'Today',
};

export const COPY: Record<Language, Copy> = { ar, en };

export function planPhrase(lang: Language, n: number, frequency: string): string {
  if (lang === 'en') {
    const word =
      frequency === 'monthly'
        ? 'monthly '
        : frequency === 'weekly'
          ? 'weekly '
          : frequency === 'biweekly' || frequency === 'fortnightly'
            ? 'fortnightly '
            : '';
    return n + ' ' + word + (n === 1 ? 'payment' : 'payments');
  }
  let freq = '';
  if (frequency === 'monthly') freq = n === 2 ? 'شهريتين' : 'شهرية';
  else if (frequency === 'weekly') freq = n === 2 ? 'أسبوعيتين' : 'أسبوعية';
  else if (frequency === 'biweekly' || frequency === 'fortnightly') freq = 'كل أسبوعين';
  const suffix = freq ? ' ' + freq : '';
  if (n === 1) return 'دفعة واحدة' + suffix;
  if (n === 2) return 'دفعتين' + suffix;
  if (n <= 10) return n + ' دفعات' + suffix;
  return n + ' دفعة' + suffix;
}

export function dueLabel(lang: Language, frequency: string, index: number): string {
  if (index === 0) return COPY[lang].today;
  const weekly = frequency === 'weekly' || frequency === 'biweekly' || frequency === 'fortnightly';
  const step = frequency === 'biweekly' || frequency === 'fortnightly' ? 2 : 1;
  const k = index * step;
  if (frequency !== 'monthly' && !weekly) return lang === 'en' ? 'Payment ' + (index + 1) : 'الدفعة ' + (index + 1);
  if (lang === 'en') return 'In ' + k + ' ' + (weekly ? 'week' : 'month') + (k === 1 ? '' : 's');
  if (!weekly) {
    if (k === 1) return 'بعد شهر';
    if (k === 2) return 'بعد شهرين';
    if (k <= 10) return 'بعد ' + k + ' أشهر';
    return 'بعد ' + k + ' شهرًا';
  }
  if (k === 1) return 'بعد أسبوع';
  if (k === 2) return 'بعد أسبوعين';
  if (k <= 10) return 'بعد ' + k + ' أسابيع';
  return 'بعد ' + k + ' أسبوعًا';
}

/** Splits a template around `{money}` so the amount can be rendered as a component. */
export function splitAroundMoney(template: string, plan: string): [string, string] {
  const text = template.replace('{plan}', plan);
  const at = text.indexOf('{money}');
  return at === -1 ? [text, ''] : [text.slice(0, at), text.slice(at + '{money}'.length)];
}
