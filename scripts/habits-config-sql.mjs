// Prints the SQL copy of lib/habits/config.ts.
//   node scripts/habits-config-sql.mjs          -> the seed block used in the migration
//   node scripts/habits-config-sql.mjs --retune -> idempotent upserts to retune a live database
import { HABITS, HABIT_SETTINGS } from '../lib/habits/config.ts';

const q = (text) => "'" + String(text).replace(/'/g, "''") + "'";

export function seedSql(upsert = false) {
  const lines = [];
  lines.push('insert into private.core_habit_settings (id, golf_round_minutes, move20_minutes, income_category_pattern, savings_category_pattern, lookback_days) values');
  lines.push('  (true, ' + [HABIT_SETTINGS.golfRoundMinutes, HABIT_SETTINGS.move20Minutes, q(HABIT_SETTINGS.incomeCategoryPattern), q(HABIT_SETTINGS.savingsCategoryPattern), HABIT_SETTINGS.lookbackDays].join(', ') + ')'
    + (upsert ? '\non conflict (id) do update set golf_round_minutes = excluded.golf_round_minutes, move20_minutes = excluded.move20_minutes, income_category_pattern = excluded.income_category_pattern, savings_category_pattern = excluded.savings_category_pattern, lookback_days = excluded.lookback_days;' : ';'));
  lines.push('insert into private.core_habit_defs (habit_key, title, cadence, slot_mode, max_amount, max_log, domain) values');
  lines.push(HABITS.map((h) => '  (' + [q(h.key), q(h.title), q(h.cadence), q(h.slotMode), h.maxAmount === null ? 'null' : h.maxAmount, h.maxLog, q(h.domain)].join(', ') + ')').join(',\n')
    + (upsert ? '\non conflict (habit_key) do update set title = excluded.title, cadence = excluded.cadence, slot_mode = excluded.slot_mode, max_amount = excluded.max_amount, max_log = excluded.max_log, domain = excluded.domain;' : ';'));
  lines.push('insert into private.core_habit_tiers (habit_key, tier, amount, goal, event_xp, bonus_xp, unlock_run, unlock_habit_level) values');
  const rows = [];
  for (const h of HABITS) h.tiers.forEach((tier, i) => rows.push('  (' + [q(h.key), i + 1, tier.amount, tier.goal, tier.eventXp, tier.bonusXp, tier.unlockRun, tier.unlockHabitLevel].join(', ') + ')'));
  lines.push(rows.join(',\n')
    + (upsert ? '\non conflict (habit_key, tier) do update set amount = excluded.amount, goal = excluded.goal, event_xp = excluded.event_xp, bonus_xp = excluded.bonus_xp, unlock_run = excluded.unlock_run, unlock_habit_level = excluded.unlock_habit_level;' : ';'));
  return lines.join('\n');
}

export function retuneSql() {
  return '-- Retune Core Habits from lib/habits/config.ts. Safe to re-run. Open periods keep the goal they started with.\n' + seedSql(true);
}

if (process.argv[1] && process.argv[1].endsWith('habits-config-sql.mjs')) {
  console.log(process.argv.includes('--retune') ? retuneSql() : seedSql());
}
