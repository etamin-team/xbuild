import { Header } from './Header';

export function PageWrapper({ title, subtitle, actions, children }) {
  return (
    <div className="flex min-h-full flex-col">
      <Header title={title} subtitle={subtitle} actions={actions} />
      <div className="flex-1 p-5 space-y-5">{children}</div>
    </div>
  );
}
