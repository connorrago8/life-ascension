'use client';

import { useRouter } from 'next/navigation';
import { ActivityLog } from '../../../components/companion/ActivityLog';
import { useCompanionRole } from '../../../components/useCompanionRole';
import { COMPANION_LOG_RECEIPT_KEY, postLogPath, readCompanionRoleCache, type ActivityReceipt } from '../../../lib/companionAccess';

export default function LogPage() {
  const router = useRouter();
  const role = useCompanionRole();
  function finish(receipt: ActivityReceipt) {
    const mode = role.status === 'ready' ? role.mode : readCompanionRoleCache()?.mode ?? role.mode;
    if (mode === 'companion') {
      window.sessionStorage.setItem(COMPANION_LOG_RECEIPT_KEY, JSON.stringify(receipt));
    }
    router.push(postLogPath(mode));
  }
  return (
    <main className="wrap companion-page">
      <ActivityLog
        onLogged={finish}
        onCancel={() => router.push(postLogPath(role.mode === 'companion' ? 'companion' : 'adventurer'))}
      />
    </main>
  );
}
