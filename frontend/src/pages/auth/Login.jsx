import { useState, useRef, useEffect, useCallback } from 'react';
import { useNavigate, Link, useSearchParams } from 'react-router-dom';
import { useController, useForm } from 'react-hook-form';
import {
  AlertCircle,
  ArrowLeft,
  Building2,
  Loader2,
  LockKeyhole,
  Mail,
  Phone,
  RefreshCw,
  ShieldCheck,
  Eye,
  EyeOff,
} from 'lucide-react';
import api, { getAuthErrorMessage } from '../../api';
import { useAuthStore } from '../../store/authStore';
import { connectSocket } from '../../socket';
import FloatingVideoWidget from '../../components/FloatingVideoWidget';

const COUNTDOWN = 60;

function classNames(...values) {
  return values.filter(Boolean).join(' ');
}

function formatPhoneDigits(digits) {
  const clean = String(digits || '').replace(/\D/g, '').slice(0, 9);
  if (!clean) return '';

  const parts = [];
  const area = clean.slice(0, 2);
  const first = clean.slice(2, 5);
  const second = clean.slice(5, 7);
  const third = clean.slice(7, 9);

  if (area) parts.push(`(${area}`);
  if (clean.length >= 2) parts[0] = `(${area})`;
  if (first) parts.push(first);
  if (second) parts.push(second);
  if (third) parts.push(third);

  return parts.join(' ');
}

function getDigitIndexFromCursor(value, cursorPosition) {
  return value.slice(0, cursorPosition).replace(/\D/g, '').length;
}

function MethodSwitch({ mode, onChange }) {
  const options = [
    {
      id: 'password',
      title: 'Логин ва парол',
      subtitle: 'Email орқали тез кириш',
      icon: LockKeyhole,
    },
    {
      id: 'phone',
      title: 'Телефон рақам',
      subtitle: 'SMS код билан тасдиқлаш',
      icon: Phone,
    },
  ];

  return (
    <div className="grid grid-cols-2 gap-3">
      {options.map((option) => {
        const Icon = option.icon;
        const active = mode === option.id;

        return (
          <button
            key={option.id}
            type="button"
            onClick={() => onChange(option.id)}
            className={classNames(
              'rounded-2xl border transition-all cursor-pointer',
              'px-4 py-4 text-left sm:px-4 sm:py-4',
              active
                ? 'border-blue-600 bg-blue-600 text-white shadow-lg shadow-blue-900/20'
                : 'border-slate-200 bg-slate-50 text-slate-700 hover:border-slate-300 hover:bg-white'
            )}
          >
            <div className="flex sm:hidden items-center justify-center">
              <div
                className={classNames(
                  'flex h-11 w-11 items-center justify-center rounded-xl',
                  active ? 'bg-white/15 text-white' : 'bg-white text-blue-600'
                )}
              >
                <Icon size={22} />
              </div>
            </div>

            <div className="hidden sm:flex items-start gap-3">
              <div
                className={classNames(
                  'flex h-10 w-10 items-center justify-center rounded-xl',
                  active ? 'bg-white/15 text-white' : 'bg-white text-blue-600'
                )}
              >
                <Icon size={18} />
              </div>
              <div className="min-w-0">
                <p className="text-sm font-semibold">{option.title}</p>
                <p className={classNames('mt-1 text-xs', active ? 'text-blue-100' : 'text-slate-500')}>
                  {option.subtitle}
                </p>
              </div>
            </div>
          </button>
        );
      })}
    </div>
  );
}

function PasswordStep({ onSuccess }) {
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
    clearErrors,
    setError,
  } = useForm({
    defaultValues: { email: '', password: '' },
  });
  const [err, setErr] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  const submit = handleSubmit(async (values) => {
    setErr('');
    try {
      const response = await api.post('/auth/login', {
        email: values.email.trim(),
        password: values.password,
      });
      await onSuccess(response.data);
    } catch (error) {
      const message = getAuthErrorMessage(error);
      setErr(message);
      setError('root.serverError', { type: 'server', message });
    }
  });

  return (
    <form onSubmit={submit} className="space-y-5">
      <div className="space-y-4">
        <div>
          <label className="mb-2 block text-sm font-semibold text-slate-700">Email</label>
          <div className="flex items-center gap-3 rounded-2xl border border-slate-200 bg-white px-4 py-3 focus-within:border-blue-500 focus-within:ring-2 focus-within:ring-blue-100">
            <Mail size={18} className="text-slate-400" />
            <input
              type="email"
              {...register('email', {
                required: "Email киритинг",
                pattern: {
                  value: /^[^\s@]+@[^\s@]+\.[^\s@]+$/,
                  message: "Тўғри email киритинг",
                },
                onChange: () => {
                  setErr('');
                  clearErrors('root.serverError');
                },
              })}
              placeholder="admin@company.uz"
              className={classNames(
                'w-full bg-white text-sm text-slate-900 outline-none placeholder:text-slate-400 autofill:bg-white autofill:text-slate-900 autofill:shadow-[inset_0_0_0px_1000px_white]',
                errors.email && 'text-red-700 placeholder:text-red-300'
              )}
              autoComplete="email"
              autoFocus
            />
          </div>
          {errors.email && <p className="form-error">{errors.email.message}</p>}
        </div>

        <div>
          <label className="mb-2 block text-sm font-semibold text-slate-700">Парол</label>
          <div className="flex items-center gap-3 rounded-2xl border border-slate-200 bg-white px-4 py-3 focus-within:border-blue-500 focus-within:ring-2 focus-within:ring-blue-100">
            <LockKeyhole size={18} className="text-slate-400" />
            <input
              type={showPassword ? "text" : "password"}
              {...register('password', {
                required: "Парол киритинг",
                minLength: {
                  value: 6,
                  message: "Парол камида 6 та белгидан иборат бўлсин",
                },
                onChange: () => {
                  setErr('');
                  clearErrors('root.serverError');
                },
              })}
              placeholder="Паролингизни киритинг"
              className={classNames(
                'w-full bg-white text-sm text-slate-900 outline-none placeholder:text-slate-400 autofill:bg-white autofill:text-slate-900 autofill:shadow-[inset_0_0_0px_1000px_white]',
                errors.password && 'text-red-700 placeholder:text-red-300'
              )}
              autoComplete="current-password"
            />
            <button
              type="button"
              onClick={() => setShowPassword(!showPassword)}
              className="px-1 text-slate-400 hover:text-blue-600 transition-colors shrink-0 outline-none"
            >
              {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
            </button>
          </div>
          {errors.password && <p className="form-error">{errors.password.message}</p>}
        </div>
      </div>

      {(err || errors.root?.serverError?.message) && (
        <div className="flex items-start gap-2 rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          <AlertCircle size={16} className="mt-0.5 shrink-0" />
          <span>{errors.root?.serverError?.message || err}</span>
        </div>
      )}

      <button
        type="submit"
        disabled={isSubmitting}
        className="flex w-full items-center justify-center gap-2 rounded-2xl bg-slate-900 py-3.5 text-sm font-semibold text-white transition-all hover:bg-slate-800 disabled:bg-slate-300"
      >
        {isSubmitting ? <><Loader2 size={16} className="animate-spin" /> Текширилмоқда...</> : 'Кириш'}
      </button>
    </form>
  );
}

function PhoneStep({ onSent }) {
  const {
    control,
    handleSubmit,
    clearErrors,
    formState: { errors, isSubmitting },
    setError,
  } = useForm({
    defaultValues: { phoneDigits: '' },
  });
  const [err, setErr] = useState('');
  const { field } = useController({
    name: 'phoneDigits',
    control,
    rules: {
      required: "Телефон рақам киритинг",
      validate: (value) => value.length === 9 || "Тўлиқ телефон рақам киритинг",
    },
  });

  const digits = field.value || '';
  const send = handleSubmit(async (values) => {
    setErr('');
    const phone = `998${values.phoneDigits}`;

    try {
      await api.post('/auth/send-sms', { phone });
      onSent(phone);
    } catch (error) {
      const message = getAuthErrorMessage(error, 'SMS юборишда хатолик');
      setErr(message);
      setError('root.serverError', { type: 'server', message });
    }
  });

  const handleKey = (e) => {
    if (e.key === 'Enter') {
      send();
      return;
    }

    if (e.key !== 'Backspace' && e.key !== 'Delete') return;

    const input = e.currentTarget;
    const start = input.selectionStart ?? 0;
    const end = input.selectionEnd ?? start;

    if (start !== end) {
      const digitStart = getDigitIndexFromCursor(displayPhone, start);
      const digitEnd = getDigitIndexFromCursor(displayPhone, end);
      const nextDigits = digits.slice(0, digitStart) + digits.slice(digitEnd);

      e.preventDefault();
      field.onChange(nextDigits);
      setErr('');
      clearErrors('root.serverError');
      return;
    }

    const digitIndex =
      e.key === 'Backspace'
        ? getDigitIndexFromCursor(displayPhone, start) - 1
        : getDigitIndexFromCursor(displayPhone, start);

    if (digitIndex < 0 || digitIndex >= digits.length) return;

    e.preventDefault();
    field.onChange(digits.slice(0, digitIndex) + digits.slice(digitIndex + 1));
    setErr('');
    clearErrors('root.serverError');
  };

  const displayPhone = formatPhoneDigits(digits);

  return (
    <form onSubmit={send} className="space-y-5">
      <div className="rounded-2xl border border-blue-100 bg-blue-50 px-4 py-3">
        <p className="text-sm font-semibold text-blue-900">Телефон орқали кириш</p>
        <p className="mt-1 text-xs text-blue-700">Рақамни киритинг, тизим сизга 6 хонали SMS код юборади.</p>
      </div>

      <div>
        <label className="mb-2 block text-sm font-semibold text-slate-700">Телефон рақам</label>
        <div className="flex items-stretch overflow-hidden rounded-2xl border border-slate-200 bg-white focus-within:border-blue-500 focus-within:ring-2 focus-within:ring-blue-100">
          <div className="flex items-center gap-2 border-r border-slate-200 bg-white px-4 text-sm font-bold text-slate-700">
            <Phone size={16} className="text-blue-600" />
            <span>+998</span>
          </div>
          <input
            type="tel"
            inputMode="numeric"
            maxLength={14}
            placeholder="(90) 123 45 67"
            value={displayPhone}
            onChange={(e) => {
              const clean = e.target.value.replace(/\D/g, '').slice(0, 9);
              field.onChange(clean);
              setErr('');
              clearErrors('root.serverError');
            }}
            onKeyDown={handleKey}
            onBlur={field.onBlur}
            name={field.name}
            ref={field.ref}
            className="flex-1 bg-white px-4 py-3.5 font-mono text-base text-slate-900 outline-none placeholder:text-slate-300 autofill:bg-white autofill:text-slate-900 autofill:shadow-[inset_0_0_0px_1000px_white]"
            autoFocus
          />
        </div>
        <p className="mt-2 text-xs text-slate-500">Фақат 9 хонани киритинг. Кўриниши: (91) 353 99 92</p>
        {(errors.phoneDigits || err || errors.root?.serverError?.message) && (
          <div className="mt-3 flex items-center gap-2 text-sm text-red-600">
            <AlertCircle size={14} />
            <span>{errors.phoneDigits?.message || errors.root?.serverError?.message || err}</span>
          </div>
        )}
      </div>

      <button
        type="submit"
        disabled={isSubmitting || digits.length !== 9}
        className="flex w-full items-center justify-center gap-2 rounded-2xl bg-blue-600 py-3.5 text-sm font-semibold text-white shadow-sm transition-all hover:bg-blue-700 disabled:bg-slate-200 disabled:text-slate-400"
      >
        {isSubmitting ? <><Loader2 size={16} className="animate-spin" /> Юборилмоқда...</> : <><Phone size={16} /> SMS код юбориш</>}
      </button>
    </form>
  );
}

function OtpStep({ phone, otpDigits, onOtpDigitsChange, onBack, onSuccess }) {
  const [loading, setLoading] = useState(false);
  const [err, setErr] = useState('');
  const [countdown, setCountdown] = useState(COUNTDOWN);
  const [resending, setResending] = useState(false);
  const [blocked, setBlocked] = useState(false);
  const refs = useRef([]);
  const timerRef = useRef(null);
  const verifyingCodeRef = useRef('');
  const digits = otpDigits;

  useEffect(() => {
    timerRef.current = setInterval(() => {
      setCountdown((current) => {
        if (current <= 1) {
          clearInterval(timerRef.current);
          return 0;
        }
        return current - 1;
      });
    }, 1000);

    return () => clearInterval(timerRef.current);
  }, []);

  const focusNext = (index) => {
    if (index < 5) refs.current[index + 1]?.focus();
  };

  const focusPrev = (index) => {
    if (index > 0) refs.current[index - 1]?.focus();
  };

  const setDigits = (nextDigits) => {
    onOtpDigitsChange(typeof nextDigits === 'function' ? nextDigits(otpDigits) : nextDigits);
  };

  const handleChange = (index, value) => {
    const clean = value.replace(/\D/g, '');
    if (!clean) {
      setDigits((current) => {
        const next = [...current];
        next[index] = '';
        return next;
      });
      setErr('');
      return;
    }

    if (clean.length > 1) {
      const next = [...digits];
      for (let offset = 0; offset < clean.length && index + offset < 6; offset += 1) {
        next[index + offset] = clean[offset];
      }
      setDigits(next);
      setErr('');
      refs.current[Math.min(index + clean.length, 5)]?.focus();
      return;
    }

    const digit = clean.slice(-1);
    setDigits((current) => {
      const next = [...current];
      next[index] = digit;
      return next;
    });
    setErr('');
    if (digit) focusNext(index);
  };

  const handleKeyDown = (index, e) => {
    if (e.key === 'Backspace' || e.key === 'Delete') {
      e.preventDefault();
      if (digits[index]) {
        setDigits((current) => {
          const next = [...current];
          next[index] = '';
          return next;
        });
      } else {
        setDigits((current) => {
          if (index === 0) return current;
          const next = [...current];
          next[index - 1] = '';
          return next;
        });
        focusPrev(index);
      }
      setErr('');
      return;
    }

    if (e.key === 'ArrowLeft') {
      e.preventDefault();
      focusPrev(index);
    }
    if (e.key === 'ArrowRight') {
      e.preventDefault();
      focusNext(index);
    }
  };

  const handlePaste = (e) => {
    e.preventDefault();
    const text = e.clipboardData.getData('text').replace(/\D/g, '').slice(0, 6);
    if (!text) return;

    const next = ['', '', '', '', '', ''];
    for (let index = 0; index < 6; index += 1) {
      next[index] = text[index] || '';
    }
    setDigits(next);
    refs.current[Math.min(text.length, 5)]?.focus();
  };

  const code = digits.join('');
  const isComplete = code.length === 6;

  const verify = useCallback(async () => {
    if (!isComplete) return;
    if (verifyingCodeRef.current === code) return;

    verifyingCodeRef.current = code;
    setLoading(true);
    setErr('');

    try {
      const response = await api.post('/auth/verify-sms', { phone, code });
      await onSuccess(response.data);
    } catch (error) {
      if (error.status === 429) setBlocked(true);
      setErr(getAuthErrorMessage(error, 'Нотўғри код'));
      setDigits(['', '', '', '', '', '']);
      verifyingCodeRef.current = '';
      setTimeout(() => refs.current[0]?.focus(), 50);
    } finally {
      setLoading(false);
    }
  }, [code, isComplete, onSuccess, phone]);

  useEffect(() => {
    if (isComplete && !loading) verify();
  }, [isComplete, loading, verify]);

  const resend = async () => {
    if (countdown > 0) return;

    setResending(true);
    setErr('');

    try {
      await api.post('/auth/send-sms', { phone });
      setDigits(['', '', '', '', '', '']);
      verifyingCodeRef.current = '';
      setCountdown(COUNTDOWN);
      setBlocked(false);
      clearInterval(timerRef.current);
      timerRef.current = setInterval(() => {
        setCountdown((current) => {
          if (current <= 1) {
            clearInterval(timerRef.current);
            return 0;
          }
          return current - 1;
        });
      }, 1000);
      setTimeout(() => refs.current[0]?.focus(), 50);
    } catch (error) {
      setErr(error.message || 'SMS қайта юборишда хатолик');
    } finally {
      setResending(false);
    }
  };

  const displayPhone = `+${phone.slice(0, 3)} ${phone.slice(3, 5)} ${phone.slice(5, 8)} ${phone.slice(8, 10)} ${phone.slice(10)}`;

  return (
    <div className="space-y-5">
      <div className="flex items-start gap-3 rounded-2xl border border-blue-100 bg-blue-50 px-4 py-3">
        <ShieldCheck size={18} className="mt-0.5 shrink-0 text-blue-600" />
        <div>
          <p className="text-sm font-semibold text-blue-900">SMS код юборилди</p>
          <p className="mt-1 text-xs text-blue-700">{displayPhone} рақамига юборилган 6 хонали кодни киритинг.</p>
        </div>
      </div>

      <div>
        <label className="mb-3 block text-sm font-semibold text-slate-700">Тасдиқлаш коди</label>
        <div className="flex justify-between gap-2" onPaste={handlePaste}>
          {digits.map((digit, index) => (
            <input
              key={index}
              ref={(element) => {
                refs.current[index] = element;
              }}
              type="tel"
              inputMode="numeric"
              maxLength={2}
              value={digit}
              onChange={(e) => handleChange(index, e.target.value)}
              onKeyDown={(e) => handleKeyDown(index, e)}
              onFocus={(e) => e.target.select()}
              autoFocus={index === 0}
              disabled={loading || blocked}
              style={{ animationDelay: `${index * 100}ms` }}
              className={classNames(
                'otp-rise-in h-14 w-12 rounded-2xl border-2 text-center text-2xl font-bold outline-none transition-all',
                'focus:border-blue-500 focus:bg-blue-50',
                digit ? 'border-blue-400 bg-blue-50 text-blue-700' : 'border-slate-200 bg-white text-slate-900',
                loading && 'opacity-50',
                blocked && 'cursor-not-allowed opacity-40'
              )}
            />
          ))}
        </div>

        {err && (
          <div className="mt-3 flex items-center gap-2 text-sm text-red-600">
            <AlertCircle size={14} className="shrink-0" />
            <span>{err}</span>
          </div>
        )}
      </div>

      <button
        onClick={verify}
        disabled={!isComplete || loading || blocked}
        className="flex w-full items-center justify-center gap-2 rounded-2xl bg-blue-600 py-3.5 text-sm font-semibold text-white transition-all hover:bg-blue-700 disabled:bg-slate-200 disabled:text-slate-400"
      >
        {loading ? <><Loader2 size={16} className="animate-spin" /> Текширилмоқда...</> : 'Кириш'}
      </button>

      <div className="flex items-center justify-between text-sm">
        <button
          onClick={onBack}
          className="flex items-center gap-1.5 text-slate-500 transition-colors hover:text-slate-700"
        >
          <ArrowLeft size={14} />
          <span>Рақамни ўзгартириш</span>
        </button>

        {countdown > 0 ? (
          <span className="text-slate-400">
            Қайта юбориш: <span className="font-mono font-semibold text-slate-600">{countdown}s</span>
          </span>
        ) : (
          <button
            onClick={resend}
            disabled={resending}
            className="flex items-center gap-1.5 font-semibold text-blue-600 transition-colors hover:text-blue-700 disabled:opacity-50"
          >
            {resending ? <Loader2 size={13} className="animate-spin" /> : <RefreshCw size={13} />}
            Қайта юбориш
          </button>
        )}
      </div>
    </div>
  );
}

export default function Login() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const redirectTo = searchParams.get('redirect');
  const { setSession, setProfile } = useAuthStore();
  const [mode, setMode] = useState('password');
  const [step, setStep] = useState('phone');
  const [phone, setPhone] = useState('');
  const [otpDigits, setOtpDigits] = useState(['', '', '', '', '', '']);

  const handleModeChange = (nextMode) => {
    setMode(nextMode);
  };

  const handleSent = (nextPhone) => {
    setPhone(nextPhone);
    setOtpDigits(['', '', '', '', '', '']);
    setStep('otp');
  };

  const handleSuccess = async (payload) => {
    const { accessToken, refreshToken } = payload;
    setSession(accessToken, refreshToken);
    const me = await api.get('/users/me');
    setProfile(me.data.user, me.data.tenant);
    connectSocket();
    // Honour the ?redirect=... set by Private when a deep link bounced
    // through the auth wall (e.g. a phone camera scan landing here).
    // Only follow it if it points back at our own app.
    const target = (() => {
      if (!redirectTo) return useAuthStore.getState().getDefaultHomePath();
      try {
        const decoded = decodeURIComponent(redirectTo);
        return decoded.startsWith('/') ? decoded : useAuthStore.getState().getDefaultHomePath();
      } catch {
        return useAuthStore.getState().getDefaultHomePath();
      }
    })();
    navigate(target);
  };

  const title =
    mode === 'password'
      ? 'Email ва парол билан киринг'
      : step === 'otp'
        ? 'SMS кодни тасдиқланг'
        : 'Телефон орқали киринг';

  const subtitle =
    mode === 'password'
      ? 'Администратор ёки ходим аккаунтингиз билан тизимга киринг'
      : step === 'otp'
        ? 'Телефонингизга юборилган кодни киритинг'
        : 'Телефон рақамингизни киритинг ва SMS код олинг';

  return (
    <>
      <FloatingVideoWidget />
      <div className="min-h-screen bg-[radial-gradient(circle_at_top,_rgba(59,130,246,0.24),_transparent_36%),linear-gradient(135deg,#020617_0%,#0f172a_46%,#172554_100%)] px-3 py-3 sm:px-4 sm:py-5">
        <div className="mx-auto flex min-h-[calc(100vh-1.5rem)] w-full max-w-5xl items-center justify-center sm:min-h-[calc(100vh-2.5rem)]">
          <div className="grid w-full overflow-hidden rounded-[32px] border border-white/10 bg-white/95 shadow-2xl shadow-slate-950/30 backdrop-blur xl:grid-cols-[1.05fr_0.95fr]">
            <div className="relative hidden overflow-hidden bg-slate-950 p-10 text-white xl:flex xl:flex-col xl:justify-between">
              <div className="absolute inset-0 bg-[radial-gradient(circle_at_top_right,_rgba(59,130,246,0.35),_transparent_28%),radial-gradient(circle_at_bottom_left,_rgba(14,165,233,0.22),_transparent_28%)]" />
              <div className="relative">
                <div className="inline-flex h-16 w-16 items-center justify-center rounded-2xl bg-blue-600 shadow-lg shadow-blue-950/40">
                  <Building2 size={30} />
                </div>
                <h1 className="mt-8 text-4xl font-black tracking-tight">X-Build ERP</h1>
                <p className="mt-4 max-w-sm text-sm leading-6 text-slate-300">
                  Қурилиш компанияси, омбор, сотув ва жамоа жараёнларини битта тизимда бошқаринг.
                </p>
              </div>

              <div className="relative space-y-4 mt-12">
                <div className="rounded-3xl border border-white/10 bg-white/5 p-5">
                  <p className="text-sm font-semibold text-white">Тизимга кириш икки хил усулда амалга оширилади</p>
                  <p className="mt-2 text-sm leading-6 text-slate-300">
                    Ходимлар email ва парол орқали тизимга киради. Савдо майдонида ишловчи ходимлар эса телефон рақами ва SMS тасдиқлаш коди орқали тизимга киради.
                  </p>
                </div>
                <div className="rounded-3xl border border-blue-400/20 bg-blue-500/10 p-5">
                  <p className="text-sm font-semibold text-blue-100">Тез ва тушунарли</p>
                  <p className="mt-2 text-sm leading-6 text-blue-50/80">
                    Бир саҳифада керакли усулни танланг ва тизимга тез киринг.
                  </p>
                </div>
              </div>
            </div>

            <div className="p-5 sm:p-6 lg:p-8">
              <div className="mx-auto w-full max-w-[430px]">
                <div className="xl:hidden">
                  <div className="mb-6 inline-flex h-14 w-14 items-center justify-center rounded-2xl bg-blue-600 text-white shadow-lg shadow-blue-900/20">
                    <Building2 size={26} />
                  </div>
                  <h1 className="text-3xl font-extrabold tracking-tight text-slate-900">X-Build ERP</h1>
                  <p className="mt-2 text-sm text-slate-500">Қурилиш бошқаруви учун ягона иш майдони</p>
                </div>

                <div className="mt-4 xl:mt-0">
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-[0.24em] text-blue-600">Кириш</p>
                    <h2 className="mt-3 text-2xl font-bold text-slate-900">{title}</h2>
                    <p className="mt-2 text-sm leading-6 text-slate-500">{subtitle}</p>
                  </div>

                  <div className="mt-6">
                    <MethodSwitch mode={mode} onChange={handleModeChange} />
                  </div>

                  <div className="mt-6">
                    {mode === 'password' ? (
                      <PasswordStep onSuccess={handleSuccess} />
                    ) : step === 'phone' ? (
                      <PhoneStep onSent={handleSent} />
                    ) : (
                      <OtpStep
                        phone={phone}
                        otpDigits={otpDigits}
                        onOtpDigitsChange={setOtpDigits}
                        onBack={() => {
                          setOtpDigits(['', '', '', '', '', '']);
                          setStep('phone');
                        }}
                        onSuccess={handleSuccess}
                      />
                    )}
                  </div>
                  <p className="mt-6 text-center text-sm text-slate-500">
                    Ҳисобингиз йўқми?{' '}
                    <Link to="/register" className="font-semibold text-blue-600 hover:underline">Рўйхатдан ўтиш</Link>
                  </p>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </>
  );
}
