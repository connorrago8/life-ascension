'use client';

import { useRouter } from 'next/navigation';
import { ActivityLog } from '../../../../components/companion/ActivityLog';
import { COMPANION_LOG_RECEIPT_KEY, type ActivityReceipt } from '../../../../lib/companionAccess';

export default function CompanionLogPage() {
  const router = useRouter();
  function finish(receipt: ActivityReceipt) {
    window.sessionStorage.setItem(COMPANION_LOG_RECEIPT_KEY, JSON.stringify(receipt));
    router.push('/');
  }
  return (
    <main className="wrap companion-page">
      <ActivityLog
        onLogged={finish}
        onCancel={() => router.push('/')}
      />
    </main>
  );
}
