import { useState, useRef, useEffect, useCallback } from 'react';
import { useNavigate, Link, useSearchParams } from 'react-router-dom';
import { useController, useForm } from 'react-hook-form';
import {
  AlertCircle,
  ArrowLeft,
  Loader2,
  LockKeyhole,
  Mail,
  Phone,
  RefreshCw,
  ShieldCheck,
  Eye,
  EyeOff,
} from 'lucide-react';
import api, { getAuthErrorMessage, unwrapApiData } from '../../api';
import { useAuthStore } from '../../store/authStore';
import { connectSocket } from '../../socket';
import FloatingVideoWidget from '../../components/FloatingVideoWidget';
import { XBuildLogo } from '../../components/brand/XBuildLogo';
import authHero from '../../assets/auth/auth-hero.jpg';
import './auth.css';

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
    { id: 'password', label: 'Email va parol', Icon: LockKeyhole },
    { id: 'phone',    label: 'Telefon va SMS', Icon: Phone },
  ];

  return (
    <div className="auth-method-switch" role="tablist" aria-label="Kirish usulini tanlash">
      {options.map(({ id, label, Icon }) => (
        <button
          key={id}
          type="button"
          role="tab"
          aria-selected={mode === id}
          data-active={mode === id}
          className="auth-method-tab"
          onClick={() => onChange(id)}
        >
          <Icon size={16} aria-hidden="true" />
          <span>{label}</span>
        </button>
      ))}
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
      await onSuccess(unwrapApiData(response));
    } catch (error) {
      const message = getAuthErrorMessage(error);
      setErr(message);
      setError('root.serverError', { type: 'server', message });
    }
  });

  return (
    <form className="auth-form" onSubmit={submit} noValidate>
      <div className="auth-field">
        <label className="auth-label" htmlFor="login-email">Email</label>
        <div className={`auth-input${errors.email ? ' auth-input--error' : ''}`}>
          <Mail size={18} aria-hidden="true" />
          <input
            id="login-email"
            type="email"
            placeholder="admin@company.uz"
            autoComplete="email"
            aria-invalid={Boolean(errors.email)}
            {...register('email', {
              required: "Email kiriting",
              pattern: {
                value: /^[^\s@]+@[^\s@]+\.[^\s@]+$/,
                message: "To'g'ri email kiriting",
              },
              onChange: () => {
                setErr('');
                clearErrors('root.serverError');
              },
            })}
          />
        </div>
        {errors.email && <p className="auth-error">{errors.email.message}</p>}
      </div>

      <div className="auth-field">
        <label className="auth-label" htmlFor="login-password">Parol</label>
        <div className={`auth-input${errors.password ? ' auth-input--error' : ''}`}>
          <LockKeyhole size={18} aria-hidden="true" />
          <input
            id="login-password"
            type={showPassword ? 'text' : 'password'}
            placeholder="Parolingizni kiriting"
            autoComplete="current-password"
            aria-invalid={Boolean(errors.password)}
            {...register('password', {
              required: "Parol kiriting",
              minLength: {
                value: 6,
                message: "Parol kamida 6 ta belgidan iborat bo'lsin",
              },
              onChange: () => {
                setErr('');
                clearErrors('root.serverError');
              },
            })}
          />
          <button
            type="button"
            className="auth-input-toggle"
            onClick={() => setShowPassword((s) => !s)}
            aria-label={showPassword ? 'Parolni yashirish' : 'Parolni ko\'rsatish'}
          >
            {showPassword ? <EyeOff size={18} aria-hidden="true" /> : <Eye size={18} aria-hidden="true" />}
          </button>
        </div>
        {errors.password && <p className="auth-error">{errors.password.message}</p>}
      </div>

      {(err || errors.root?.serverError?.message) && (
        <div className="auth-alert" role="alert">
          <AlertCircle size={16} aria-hidden="true" />
          <span>{errors.root?.serverError?.message || err}</span>
        </div>
      )}

      <button type="submit" className="auth-submit" disabled={isSubmitting}>
        {isSubmitting ? (
          <>
            <Loader2 size={16} className="animate-spin" aria-hidden="true" />
            <span>Tekshirilmoqda...</span>
          </>
        ) : (
          <span>Kirish</span>
        )}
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
      required: "Telefon raqam kiriting",
      validate: (value) => value.length === 9 || "To'liq telefon raqam kiriting",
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
      const message = getAuthErrorMessage(error, 'SMS yuborishda xatolik');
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
    <form className="auth-form" onSubmit={send} noValidate>
      <div className="auth-field">
        <label className="auth-label" htmlFor="login-phone">Telefon raqam</label>
        <div className={`auth-input${errors.phoneDigits ? ' auth-input--error' : ''}`}>
          <span className="auth-input-affix">
            <Phone size={16} aria-hidden="true" />
            <span style={{ marginLeft: 6 }}>+998</span>
          </span>
          <input
            id="login-phone"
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
            aria-invalid={Boolean(errors.phoneDigits)}
          />
        </div>
        <p className="auth-input-helper">
          Faqat 9 honani kiriting. Ko'rinishi: (91) 353 99 92
        </p>
        {(errors.phoneDigits || err || errors.root?.serverError?.message) && (
          <div className="auth-alert" role="alert">
            <AlertCircle size={16} aria-hidden="true" />
            <span>{errors.phoneDigits?.message || errors.root?.serverError?.message || err}</span>
          </div>
        )}
      </div>

      <button
        type="submit"
        className="auth-submit"
        disabled={isSubmitting || digits.length !== 9}
      >
        {isSubmitting ? (
          <>
            <Loader2 size={16} className="animate-spin" aria-hidden="true" />
            <span>Yuborilmoqda...</span>
          </>
        ) : (
          <>
            <Phone size={16} aria-hidden="true" />
            <span>SMS kod yuborish</span>
          </>
        )}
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
      await onSuccess(unwrapApiData(response));
    } catch (error) {
      if (error.status === 429) setBlocked(true);
      setErr(getAuthErrorMessage(error, "Noto'g'ri kod"));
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
      setErr(error.message || "SMS qayta yuborishda xatolik");
    } finally {
      setResending(false);
    }
  };

  const displayPhone = `+${phone.slice(0, 3)} ${phone.slice(3, 5)} ${phone.slice(5, 8)} ${phone.slice(8, 10)} ${phone.slice(10)}`;

  return (
    <div className="auth-form">
      <div className="auth-otp-notice">
        <span className="auth-otp-notice-icon" aria-hidden="true">
          <ShieldCheck size={16} />
        </span>
        <div>
          <strong>SMS kod yuborildi</strong>
          <span>{displayPhone} raqamiga yuborilgan 6 honali kodni kiriting.</span>
        </div>
      </div>

      <div className="auth-field">
        <label className="auth-label" htmlFor="login-otp-0">Tasdiqlash kodi</label>
        <div className="auth-otp-grid" onPaste={handlePaste}>
          {digits.map((digit, index) => (
            <input
              key={index}
              id={`login-otp-${index}`}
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
              data-filled={Boolean(digit)}
              style={{ animationDelay: `${index * 60}ms` }}
              className="auth-otp-input"
              aria-label={`Tasdiqlash kodi ${index + 1}-chi raqam`}
            />
          ))}
        </div>
        {err && (
          <div className="auth-alert" role="alert" style={{ marginTop: 12 }}>
            <AlertCircle size={16} aria-hidden="true" />
            <span>{err}</span>
          </div>
        )}
      </div>

      <button
        type="button"
        onClick={verify}
        className="auth-submit"
        disabled={!isComplete || loading || blocked}
      >
        {loading ? (
          <>
            <Loader2 size={16} className="animate-spin" aria-hidden="true" />
            <span>Tekshirilmoqda...</span>
          </>
        ) : (
          <span>Kirish</span>
        )}
      </button>

      <div className="auth-otp-row">
        <button type="button" className="auth-otp-back" onClick={onBack}>
          <ArrowLeft size={14} aria-hidden="true" />
          <span>Raqamni o'zgartirish</span>
        </button>

        {countdown > 0 ? (
          <span>
            Qayta yuborish:{' '}
            <span className="auth-otp-countdown">{countdown}s</span>
          </span>
        ) : (
          <button
            type="button"
            className="auth-otp-resend"
            onClick={resend}
            disabled={resending}
          >
            {resending ? (
              <Loader2 size={13} className="animate-spin" aria-hidden="true" />
            ) : (
              <RefreshCw size={13} aria-hidden="true" />
            )}
            <span>Qayta yuborish</span>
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
    const { accessToken, refreshToken, user, tenant } = payload || {};
    setSession(accessToken, refreshToken);
    if (user) {
      setProfile(user, tenant);
    } else {
      const me = unwrapApiData(await api.get('/users/me'));
      setProfile(me.user, me.tenant);
    }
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
      ? 'Email va parol bilan kiring'
      : step === 'otp'
        ? 'SMS kodni tasdiqlang'
        : 'Telefon orqali kiring';

  const subtitle =
    mode === 'password'
      ? "Administrator yoki xodim akkauntingiz bilan tizimga kiring"
      : step === 'otp'
        ? 'Telefoningizga yuborilgan kodni kiriting'
        : "Telefon raqamingizni kiriting va SMS kod oling";

  return (
    <>
      <FloatingVideoWidget />
      <div className="auth-theme">
        <div className="auth-page">
          <aside className="auth-aside" style={{ '--auth-aside-bg': `url(${authHero})` }}>
            <Link to="/" className="auth-aside-brand" aria-label="XBuild bosh sahifa">
              <XBuildLogo size={28} className="auth-aside-brand-lockup" markClassName="auth-aside-brand-mark" />
            </Link>
            <div className="auth-aside-body">
              <span className="auth-aside-eyebrow">XBuild ERP</span>
              <h1>
                Qurilish, ombor, savdo va moliya — bitta tizimda.
              </h1>
              <p>
                Tizimga kirish ikki xil usulda amalga oshiriladi. Xodimlar email va parol orqali, savdo maydonida ishlovchilar telefon raqami va SMS orqali kiradi.
              </p>
              <ul className="auth-aside-bullets">
                <li>Loyihalar, smeta va xarajatlar nazorati</li>
                <li>Ombor, materiallar va buyurtmalar yagona joyda</li>
                <li>Hisobotlar va tahlil — har bir qaror uchun</li>
              </ul>
            </div>
          </aside>

          <main className="auth-main" id="main-content">
            <section className="auth-card" aria-labelledby="auth-login-title">
              <header className="auth-card-header">
                <span className="auth-eyebrow">Kirish</span>
                <h2 className="auth-title" id="auth-login-title">{title}</h2>
                <p className="auth-subtitle">{subtitle}</p>
              </header>

              <MethodSwitch mode={mode} onChange={handleModeChange} />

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

              <p className="auth-footer">
                Hisobingiz yo'qmi?{' '}
                <Link to="/register">Ro'yxatdan o'tish</Link>
              </p>
            </section>
          </main>
        </div>
      </div>
    </>
  );
}
