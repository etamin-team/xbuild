import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import {
  AlertCircle,
  Building2,
  Loader2,
  LockKeyhole,
  Mail,
  Phone,
  User,
} from 'lucide-react';
import api, { unwrapApiData } from '../../api';
import { useAuthStore } from '../../store/authStore';
import { connectSocket } from '../../socket';
import { XBuildLogo } from '../../components/brand/XBuildLogo';
import authHero from '../../assets/auth/auth-hero.jpg';
import './auth.css';

const schema = z.object({
  companyName: z.string().min(2, 'Kamida 2 ta belgi'),
  firstName: z.string().min(2, 'Kamida 2 ta belgi'),
  lastName: z.string().min(2, 'Kamida 2 ta belgi'),
  phone: z.string().min(9, "Noto'g'ri raqam"),
  email: z.string().email("Noto'g'ri email"),
  password: z.string().min(6, 'Kamida 6 ta belgi'),
});

const fields = [
  { name: 'companyName', label: 'Kompaniya nomi', placeholder: 'Qurilish MChJ', col: 2, icon: Building2 },
  { name: 'firstName',   label: 'Ism',             placeholder: 'Abdulloh',      icon: User },
  { name: 'lastName',    label: 'Familiya',        placeholder: 'Toshmatov',     icon: User },
  { name: 'phone',       label: 'Telefon',         placeholder: '+998 90 123 45 67', icon: Phone },
  { name: 'email',       label: 'Email',           placeholder: 'admin@co.uz',   type: 'email', icon: Mail },
  { name: 'password',    label: 'Parol',           placeholder: 'Kamida 6 ta belgi', type: 'password', icon: LockKeyhole },
];

export default function Register() {
  const navigate = useNavigate();
  const { setSession, setProfile } = useAuthStore();
  const [serverErr, setServerErr] = useState('');
  const { register, handleSubmit, formState: { errors, isSubmitting } } = useForm({
    resolver: zodResolver(schema),
  });

  const onSubmit = async (data) => {
    setServerErr('');
    try {
      const res = unwrapApiData(await api.post('/auth/register', data));
      const { accessToken, refreshToken, user, tenant } = res || {};
      setSession(accessToken, refreshToken);
      if (user) {
        setProfile(user, tenant);
      } else {
        const me = unwrapApiData(await api.get('/users/me'));
        setProfile(me.user, me.tenant);
      }
      connectSocket();
      navigate(useAuthStore.getState().getDefaultHomePath());
    } catch (e) { setServerErr(e.message || 'Xatolik'); }
  };

  const isError = (name) => Boolean(errors[name]);

  return (
    <div className="auth-theme">
      <div className="auth-page">
        <aside className="auth-aside" style={{ '--auth-aside-bg': `url(${authHero})` }} aria-hidden="false">
          <Link to="/" className="auth-aside-brand" aria-label="XBuild bosh sahifa">
            <XBuildLogo size={28} className="auth-aside-brand-lockup" markClassName="auth-aside-brand-mark" />
          </Link>
          <div className="auth-aside-body">
            <span className="auth-aside-eyebrow">Bepul sinov · 14 kun</span>
            <h1>
              Qurilishni boshqarish uchun yagona ish maydoni.
            </h1>
            <p>
              Loyihalar, ombor, savdo va moliya — bitta tizimda.
              Jamoangiz doim aniq raqamlar bilan ishlaydi.
            </p>
            <ul className="auth-aside-bullets">
              <li>Real vaqt loyiha holati va xarajatlar nazorati</li>
              <li>Ombor, materiallar va buyurtmalar yagona joyda</li>
              <li>Hisobotlar va tahlil — har bir qaror uchun</li>
            </ul>
          </div>
        </aside>

        <main className="auth-main" id="main-content">
          <section className="auth-card" aria-labelledby="auth-register-title">
            <header className="auth-card-header">
              <span className="auth-eyebrow">Ro'yxatdan o'tish</span>
              <h2 className="auth-title" id="auth-register-title">
                Yangi hisob yarating
              </h2>
              <p className="auth-subtitle">
                Bir necha daqiqada ishni boshlaymiz. Karta talab qilinmaydi.
              </p>
            </header>

            <form className="auth-form" onSubmit={handleSubmit(onSubmit)} noValidate>
              <div className="auth-field">
                <label className="auth-label" htmlFor="companyName">Kompaniya nomi</label>
                <div className={`auth-input${isError('companyName') ? ' auth-input--error' : ''}`}>
                  <Building2 size={18} aria-hidden="true" />
                  <input
                    id="companyName"
                    type="text"
                    autoComplete="organization"
                    placeholder="Qurilish MChJ"
                    aria-invalid={isError('companyName')}
                    {...register('companyName')}
                  />
                </div>
                {errors.companyName && <p className="auth-error">{errors.companyName.message}</p>}
              </div>

              <div className="auth-field">
                <label className="auth-label" htmlFor="firstName">Ism</label>
                <div className={`auth-input${isError('firstName') ? ' auth-input--error' : ''}`}>
                  <User size={18} aria-hidden="true" />
                  <input
                    id="firstName"
                    type="text"
                    autoComplete="given-name"
                    placeholder="Abdulloh"
                    aria-invalid={isError('firstName')}
                    {...register('firstName')}
                  />
                </div>
                {errors.firstName && <p className="auth-error">{errors.firstName.message}</p>}
              </div>

              <div className="auth-field">
                <label className="auth-label" htmlFor="lastName">Familiya</label>
                <div className={`auth-input${isError('lastName') ? ' auth-input--error' : ''}`}>
                  <User size={18} aria-hidden="true" />
                  <input
                    id="lastName"
                    type="text"
                    autoComplete="family-name"
                    placeholder="Toshmatov"
                    aria-invalid={isError('lastName')}
                    {...register('lastName')}
                  />
                </div>
                {errors.lastName && <p className="auth-error">{errors.lastName.message}</p>}
              </div>

              <div className="auth-field">
                <label className="auth-label" htmlFor="phone">Telefon</label>
                <div className={`auth-input${isError('phone') ? ' auth-input--error' : ''}`}>
                  <Phone size={18} aria-hidden="true" />
                  <input
                    id="phone"
                    type="tel"
                    inputMode="tel"
                    autoComplete="tel"
                    placeholder="+998 90 123 45 67"
                    aria-invalid={isError('phone')}
                    {...register('phone')}
                  />
                </div>
                {errors.phone && <p className="auth-error">{errors.phone.message}</p>}
              </div>

              <div className="auth-field">
                <label className="auth-label" htmlFor="email">Email</label>
                <div className={`auth-input${isError('email') ? ' auth-input--error' : ''}`}>
                  <Mail size={18} aria-hidden="true" />
                  <input
                    id="email"
                    type="email"
                    autoComplete="email"
                    placeholder="admin@co.uz"
                    aria-invalid={isError('email')}
                    {...register('email')}
                  />
                </div>
                {errors.email && <p className="auth-error">{errors.email.message}</p>}
              </div>

              <div className="auth-field">
                <label className="auth-label" htmlFor="password">Parol</label>
                <div className={`auth-input${isError('password') ? ' auth-input--error' : ''}`}>
                  <LockKeyhole size={18} aria-hidden="true" />
                  <input
                    id="password"
                    type="password"
                    autoComplete="new-password"
                    placeholder="Kamida 6 ta belgi"
                    aria-invalid={isError('password')}
                    {...register('password')}
                  />
                </div>
                {errors.password && <p className="auth-error">{errors.password.message}</p>}
              </div>

              {serverErr && (
                <div className="auth-alert" role="alert">
                  <AlertCircle size={16} aria-hidden="true" />
                  <span>{serverErr}</span>
                </div>
              )}

              <button type="submit" className="auth-submit" disabled={isSubmitting}>
                {isSubmitting ? (
                  <>
                    <Loader2 size={16} className="animate-spin" aria-hidden="true" />
                    <span>Yaratilmoqda...</span>
                  </>
                ) : (
                  <span>Hisob yaratish</span>
                )}
              </button>
            </form>

            <p className="auth-footer">
              Hisobingiz bormi?{' '}
              <Link to="/login">Kirish</Link>
            </p>
          </section>
        </main>
      </div>
    </div>
  );
}
