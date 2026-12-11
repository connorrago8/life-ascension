'use client';

export function GoalSealSheet({
  title,
  rewardText,
  onClose,
}: {
  title: string;
  rewardText: string | null;
  onClose: () => void;
}) {
  return (
    <section className="couple-card" role="dialog" aria-label="Goal complete">
      <p className="couple-kicker">Goal Seal</p>
      <h2>Goal complete: {title}. Goal Seal earned.</h2>
      {rewardText && <p>Your reward: {rewardText}</p>}
      <p>No bonus XP. Every step already counted.</p>
      <div className="couple-actions">
        <button className="btn" type="button" onClick={onClose}>View</button>
        <button className="btn ghost" type="button" onClick={onClose}>Keep going</button>
      </div>
    </section>
  );
}
