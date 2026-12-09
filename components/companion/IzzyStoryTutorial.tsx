'use client';

import { useState } from 'react';
import { PixelAvatar } from '../PixelAvatar';
import { Tutorial } from '../../app/(app)/companion/Tutorial';
import { COMPANION_COLORS, COMPANION_TITLES } from '../../lib/companion';
import { IZZY_TUTORIAL_STORAGE_KEY } from '../../lib/companionAccess';
import { gameDayParts } from '../../lib/questStreak';
import { supabase } from '../../lib/supabase';

/** First-login story. Skip and finish share the existing once-only seen flag. */
export function IzzyStoryTutorial({
  userId,
  initialName = '',
  initialTitle = COMPANION_TITLES[0],
  initialColor = COMPANION_COLORS[0],
  onDismiss,
}: {
  userId: string;
  initialName?: string;
  initialTitle?: string;
  initialColor?: string;
  onDismiss: () => void;
}) {
  const [name, setName] = useState(initialName);
  const [title, setTitle] = useState(initialTitle);
  const [color, setColor] = useState(initialColor);
  const [questTitle, setQuestTitle] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');

  function remember() {
    localStorage.setItem(IZZY_TUTORIAL_STORAGE_KEY, userId);
    // A Supabase query builder is lazy and only sends when it is awaited or .then() is called.
    void supabase().from('companion_tutorial_seen').upsert({ user_id: userId, izzy_seen_at: new Date().toISOString() }).then(() => undefined);
    onDismiss();
  }

  return (
    <Tutorial
      cards={[
        { title: 'Your story starts here, Izzy.', body: 'Small things count. Every moment you log adds to your journey, and every level brings a new way to make your character your own.', nextLabel: 'Enter my story', jumpTo: 3, secondary: 'How it works', secondaryIndex: 1, art: (
          <div className="avatar-pair">
            <PixelAvatar who="izzy" size={72} alt="Izzy" />
            <PixelAvatar who="connor" size={72} alt="Connor's hero, a pixel knight in silver armor" />
          </div>
        ) },
        { title: 'Live it.', body: 'Cook, move, rest, create, or do something that matters to you.' },
        { title: 'Log it.', body: 'Write what you did. See your XP before you save it.' },
        { title: 'Make it yours.', body: 'Level up, unlock new gear, and choose what to wear. Nothing equips itself.' },
      ]}
      finishLabel="Start my journey"
      lastCard={(
        <form onSubmit={(event) => {
          event.preventDefault();
          setBusy(true);
          setMessage('');
          void (async () => {
            const saved = await supabase().rpc('companion_set_identity', { p_name: name, p_title: title, p_color: color });
            if (saved.error) {
              setMessage(saved.error.message);
              setBusy(false);
              return;
            }
            const sent = await supabase().rpc('companion_send_quest', {
              p_title: questTitle,
              p_description: '',
              p_due: gameDayParts(new Date()).date,
              p_reward: '',
              p_cadence: 'daily',
            });
            if (sent.error) {
              setMessage(sent.error.message);
              setBusy(false);
              return;
            }
            remember();
          })();
        }}>
          <label htmlFor="tutorial-name">Your name</label>
          <input id="tutorial-name" className="field" maxLength={40} value={name} onChange={(event) => setName(event.target.value)} required />
          <label htmlFor="tutorial-title">Title</label>
          <select id="tutorial-title" className="field" value={title} onChange={(event) => setTitle(event.target.value)}>
            {COMPANION_TITLES.map((item) => <option key={item} value={item}>{item}</option>)}
          </select>
          <label htmlFor="tutorial-color">Quest color</label>
          <select id="tutorial-color" className="field" value={color} onChange={(event) => setColor(event.target.value)}>
            {COMPANION_COLORS.map((item) => <option key={item} value={item}>{item}</option>)}
          </select>
          <label htmlFor="tutorial-quest">First quest</label>
          <input id="tutorial-quest" className="field" maxLength={120} value={questTitle} onChange={(event) => setQuestTitle(event.target.value)} required />
          <button className="btn" type="submit" disabled={busy || !questTitle.trim() || !name.trim()}>Start my journey</button>
          {message && <p className="message" role="status">{message}</p>}
        </form>
      )}
      onClose={remember}
      onFinish={remember}
    />
  );
}
