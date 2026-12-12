import { ConnectorStatus } from '../../../../components/ascension/ConnectorStatus';

/** Last sync, status and Sync now for each connected app. Owner only. */
export default function ConnectorsPage() {
  return (
    <main className="wrap">
      <p className="eyebrow">SETTINGS</p>
      <h1>Connected apps</h1>
      <p className="muted">Oura and WHOOP sync when you open the app (every few hours) or when you tap Sync now. Re-syncing never pays a night twice, and whichever sleep source reports a night first is the one that counts. WHOOP workouts, strain and steps are shown here; steps and workouts earn through the shared activity rules.</p>
      <ConnectorStatus />
      <p className="foot"><a href="/health">Health</a> · <a href="/more">Settings</a></p>
    </main>
  );
}
