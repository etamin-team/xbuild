import { Navigate, useLocation } from 'react-router-dom';
import { useAuthStore } from '../../store/authStore';
import { findNavRule } from '../../config/navigation';

/**
 * Enforces the same role/module rules as the sidebar for direct URL access.
 */
export function RouteAccess({ children }) {
  const { pathname } = useLocation();
  const user = useAuthStore((s) => s.user);
  const hasRole = useAuthStore((s) => s.hasRole);
  const hasModule = useAuthStore((s) => s.hasModule);
  const home = useAuthStore((s) => s.getDefaultHomePath());

  if (!user || user.role === 'super_admin') return children;

  const rule = findNavRule(pathname, user.role);
  if (!rule) return children;

  if (rule.roles?.length && !hasRole(...rule.roles)) {
    return <Navigate to={home} replace />;
  }

  if (rule.module && !hasModule(rule.module)) {
    return <Navigate to="/upgrade" replace />;
  }

  return children;
}
