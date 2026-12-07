import { CLAIMED_KEY, getDb } from './db';
import { cancelAllReminders } from './reminderService';

/**
 * Deletes everything Teduh keeps on this phone for whoever is using it now (UC-13): check-ins,
 * WHO-5, coping, journal, settings. The account itself is not touched: see `deleteAccount` in
 * the auth context for that.
 */
export async function clearAllData(): Promise<void> {
  const db = await getDb();
  await db.withTransactionAsync(async () => {
    await db.runAsync('DELETE FROM mood_entries');
    await db.runAsync('DELETE FROM wellbeing_assessments');
    await db.runAsync('DELETE FROM coping_sessions');
    await db.runAsync('DELETE FROM journal_notes');
    await db.runAsync('DELETE FROM sync_map');
    await db.runAsync('DELETE FROM sync_deletes');
    // The "guest data already taken over" mark stays, or the next sign-in could take it over again.
    await db.runAsync('DELETE FROM settings WHERE key <> ?', CLAIMED_KEY);
  });
  await cancelAllReminders();
}
