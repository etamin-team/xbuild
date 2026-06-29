import { useNavigate } from 'react-router-dom';
import { Clock, AlertTriangle, Zap } from 'lucide-react';
import { useAuthStore } from '../../store/authStore';

export function TrialBanner() {
  const navigate = useNavigate();
  const isTrialExpired = useAuthStore(s => s.isTrialExpired());
  const daysLeft = useAuthStore(s => s.trialDaysLeft());
  const plan = useAuthStore(s => s.tenant?.subscription?.plan);

  if (plan !== 'trial') return null;
  if (isTrialExpired) return null;

  if (daysLeft === null) return null;

  const isUrgent = daysLeft <= 2;

  return (
    <div className={`flex items-center justify-between px-4 py-2 text-sm ${
      isUrgent
        ? 'bg-red-500/10 border-b border-red-400/20 text-red-300'
        : 'bg-amber-500/10 border-b border-amber-400/20 text-amber-300'
    }`}>
      <div className="flex items-center gap-2">
        {isUrgent
          ? <AlertTriangle size={14} className="text-red-400 shrink-0" />
          : <Clock size={14} className="text-amber-400 shrink-0" />
        }
        <span>
          Синов тарифи:{' '}
          <strong>
            {daysLeft === 0 ? 'Бугун тугайди' : `${daysLeft} кун қолди`}
          </strong>
        </span>
      </div>
      <button
        onClick={() => navigate('/upgrade')}
        className={`flex items-center gap-1 font-semibold px-3 py-1 rounded-lg text-xs transition-colors ${
          isUrgent
            ? 'bg-red-500/20 hover:bg-red-500/30 text-red-300'
            : 'bg-amber-500/20 hover:bg-amber-500/30 text-amber-300'
        }`}
      >
        <Zap size={12} />
        Тарифни янгилаш
      </button>
    </div>
  );
}
