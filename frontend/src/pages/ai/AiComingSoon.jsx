import { Sparkles } from 'lucide-react';
import { PageWrapper } from '../../components/layout/PageWrapper';
import { EmptyState } from '../../components/common/EmptyState';

/** Honest placeholder while the AI module has no product yet. */
export default function AiComingSoon() {
  return (
    <PageWrapper title="AI ёрдамчи" subtitle="Enterprise модули">
      <EmptyState
        icon={Sparkles}
        title="Тез кунда"
        description="AI ёрдамчи ҳали ишлаб чиқилмоқда. Тарифда модул очиқ, лекин функциялар кейинроқ қўшилади."
      />
    </PageWrapper>
  );
}
