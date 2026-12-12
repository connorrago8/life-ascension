'use client';

import Link from 'next/link';
import { clearCompanionRoleCache, visibleMoreHrefs } from '../../../lib/companionAccess';
import { supabase } from '../../../lib/supabase';
import { useCompanionRole } from '../../../components/useCompanionRole';
import { usePersonalSetup } from '../../../components/usePersonalSetup';
import { playNote } from '../../../lib/personalSetup';
import { StreakShieldNote } from '../../../components/couple/StreakShieldNote';

const LINKS = [
  { href: '/specialists', label: 'Specialists', note: 'Assigned quests, journal, memory and corrections' },
  { href: '/izzy', label: 'Relationship & invitations', note: 'Bond, invites, and partner settings' },
  { href: '/more/history', label: 'Activity history', note: 'Your logged activities' },
  { href: '/more/rewards', label: 'Reward notes', note: 'A personal note. Nothing here is redeemed.' },
  { href: '/life-map', label: 'Life Map', note: 'Your map and boss fight. Only you can see it.' },
  { href: '/quests/manage', label: 'Manage quests', note: 'Edit and archive your own quests' },
  { href: '/quests/journal', label: 'Quest notes', note: 'Notes on your completions' },
  { href: '/more/notifications', label: 'Notifications', note: 'Push, quiet hours, and the evening reminder' },
  { href: '/settings/api-keys', label: 'API keys', note: 'Private keys for your account' },
  { href: '/settings/connectors', label: 'Connected apps', note: 'Oura, Apple Health and Monarch: last sync and Sync now' },
  { href: '/settings/apple-health', label: 'Apple Health', note: 'Lights Out and private nutrition from your iPhone' },
  { href: '/settings/wellness', label: 'Wellness', note: 'Readings stay on your account' },
] as const;

export default function MorePage() {
  const role = useCompanionRole();
  const personal = usePersonalSetup();
  async function signOut() {
    clearCompanionRoleCache();
    try { await supabase().auth.signOut(); } catch { /* Cache is already clear. */ }
    window.location.assign('/');
  }
  return (
    <main className="wrap more-page">
      <p className="eyebrow">SETTINGS</p>
      <h1>More</h1>
      <section aria-label="Home">
        <h2>Home</h2>
        <nav className="more-list" aria-label="Home">
          <Link href="/chores"><strong>Chore board</strong><small>This week's shared chores. Claim one, finish it, clear the board together.</small></Link>
          <Link href="/house"><strong>Izzy's house</strong><small>Her dollhouse. Her chores earn home tokens for furniture. Visit and leave a heart.</small></Link>
        </nav>
      </section>
      <section aria-label="My Space">
        <h2>My Space</h2>
        <nav className="more-list" aria-label="My Space">
          <Link href="/more/check-ins"><strong>Check-ins</strong><small>Private reflections, shared only when you choose.</small></Link>
        </nav>
      </section>
      <nav className="more-list" aria-label="Settings">
        {LINKS.filter((item) => visibleMoreHrefs(role.status === 'loading' || role.mode === 'companion' ? 'companion' : role.mode, [item.href]).length > 0).map((item) => (
          <Link key={item.href} href={item.href}>
            <strong>{item.label}</strong>
            <small>{item.note}</small>
          </Link>
        ))}
        {role.mode !== 'companion' && (
          <Link href="/play"><strong>Play</strong><small>{playNote(personal)}</small></Link>
        )}
      </nav>
      <section aria-label="Streak shield">
        <h2>Streak shield</h2>
        <StreakShieldNote />
      </section>
      <button className="btn ghost" type="button" onClick={() => { void signOut(); }}>Sign out</button>
    </main>
  );
}
