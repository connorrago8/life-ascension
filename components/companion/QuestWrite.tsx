'use client';

export function QuestWrite({ initial, onReview, onCancel }: { initial?: string; onReview: (text: string, note: string) => void; onCancel: () => void }) {
  return (
    <form onSubmit={(event) => { event.preventDefault(); const data = new FormData(event.currentTarget); onReview(String(data.get('quest') ?? ''), String(data.get('note') ?? '')); }}>
      <h2>Write Connor a Quest</h2>
      <input name="quest" required placeholder="e.g., gym tomorrow at 6 PM" defaultValue={initial} />
      <input name="note" placeholder="Anything you'd like him to know" />
      <p>Due date. No due date. Choose date.</p>
      <button type="submit">Review Quest</button>
      <button type="button" onClick={onCancel}>Cancel</button>
    </form>
  );
}
