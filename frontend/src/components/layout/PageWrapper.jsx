import { Header } from './Header';

export function PageWrapper({ title, subtitle, actions, children }) {
  return (
    <div className="flex min-h-full flex-col">
      <Header title={title} subtitle={subtitle} actions={actions} />
      <div className="flex flex-1 flex-col gap-5 p-5">{children}</div>
    </div>
  );
}
