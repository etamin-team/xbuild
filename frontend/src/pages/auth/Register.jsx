import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Building2, Loader2 } from 'lucide-react';
import api from '../../api';
import { useAuthStore } from '../../store/authStore';
import { connectSocket } from '../../socket';

const schema = z.object({
  companyName: z.string().min(2, 'Kamida 2 ta belgi'),
  firstName: z.string().min(2, 'Kamida 2 ta belgi'),
  lastName: z.string().min(2, 'Kamida 2 ta belgi'),
  phone: z.string().min(9, "Noto'g'ri raqam"),
  email: z.string().email("Noto'g'ri email"),
  password: z.string().min(6, 'Kamida 6 ta belgi'),
});

export default function Register() {
  const navigate = useNavigate();
  const { setSession, setProfile } = useAuthStore();
  const [serverErr, setServerErr] = useState('');
  const { register, handleSubmit, formState: { errors, isSubmitting } } = useForm({ resolver: zodResolver(schema) });

  const onSubmit = async (data) => {
    setServerErr('');
    try {
      const res = await api.post('/auth/register', data);
      const { accessToken, refreshToken } = res.data;
      setSession(accessToken, refreshToken);
      const me = await api.get('/users/me');
      setProfile(me.data.user, me.data.tenant);
      connectSocket();
      navigate(useAuthStore.getState().getDefaultHomePath());
    } catch (e) { setServerErr(e.message || 'Xatolik'); }
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-900 via-blue-950 to-slate-900 flex items-center justify-center p-4">
      <div className="w-full max-w-md">
        <div className="text-center mb-8">
          <div className="inline-flex items-center justify-center w-14 h-14 bg-blue-600 rounded-2xl mb-4">
            <Building2 size={26} className="text-white" />
          </div>
          <h1 className="text-2xl font-bold text-white">Build ERP</h1>
          <p className="text-slate-400 text-sm mt-1">14 kunlik bepul sinov</p>
        </div>
        <div className="bg-white rounded-2xl shadow-2xl p-8">
          <h2 className="text-xl font-bold text-slate-900 mb-6">Ro'yxatdan o'tish</h2>
          <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
            {[
              { name: 'companyName', label: 'Kompaniya nomi', placeholder: 'Qurilish MChJ', col: 2 },
              { name: 'firstName',   label: 'Ism',             placeholder: 'Abdulloh'       },
              { name: 'lastName',    label: 'Familiya',        placeholder: 'Toshmatov'      },
              { name: 'phone',       label: 'Telefon',         placeholder: '+998901234567'  },
              { name: 'email',       label: 'Email',           placeholder: 'admin@co.com', type: 'email' },
              { name: 'password',    label: 'Parol',           placeholder: '••••••••',     type: 'password' },
            ].map(f => (
              <div key={f.name} className={f.col === 2 ? 'col-span-2' : ''}>
                <label className="label">{f.label}</label>
                <input {...register(f.name)} type={f.type || 'text'} placeholder={f.placeholder} className="input" />
                {errors[f.name] && <p className="form-error">{errors[f.name].message}</p>}
              </div>
            ))}
            {serverErr && <div className="bg-red-50 border border-red-200 rounded-lg px-4 py-3"><p className="text-sm text-red-700">{serverErr}</p></div>}
            <button type="submit" disabled={isSubmitting} className="w-full bg-blue-700 text-white rounded-xl py-3 font-semibold hover:bg-blue-800 transition-colors disabled:opacity-50 flex items-center justify-center gap-2">
              {isSubmitting ? <><Loader2 size={16} className="animate-spin" />...</> : "Ro'yxatdan o'tish"}
            </button>
          </form>
          <p className="text-center text-sm text-slate-500 mt-4">
            Hisobingiz bormi? <Link to="/login" className="text-blue-600 font-semibold hover:underline">Kirish</Link>
          </p>
        </div>
      </div>
    </div>
  );
}
