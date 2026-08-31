import { Header } from './Header';
import { cn } from '../../utils/cn';

export function PageWrapper({ title, subtitle, actions, children, fill = false }) {
  return (
    <div className={cn('flex flex-col', fill ? 'h-full min-h-0 overflow-hidden' : 'min-h-full')}>
      <Header title={title} subtitle={subtitle} actions={actions} />
      <div className={cn('flex min-h-0 flex-1 flex-col', fill ? 'gap-3 p-3 sm:p-4' : 'gap-5 p-5')}>
        {children}
      </div>
    </div>
  );
}
