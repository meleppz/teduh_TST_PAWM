import { CLAIMED_KEY, getDb } from './db';
import { unlinkHealthify } from './healthifyService';
import { setSyncEnabled } from './syncService';
import { cancelAllReminders } from './reminderService';
import { unlinkTidurku } from './tidurkuService';

/**
 * Deletes everything Teduh keeps on this phone for whoever is using it now (UC-13): check-ins,
 * WHO-5, coping, journal, settings and the links to TidurKu and Healthify. The account itself is not touched: see `deleteAccount` in
 * the auth context for that.
 */
export async function clearAllData(signedIn: boolean): Promise<void> {
  await unlinkTidurku();
  await unlinkHealthify();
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
  // Off for an account that stays signed in, or the next backup run would bring the data back.
  if (signedIn) await setSyncEnabled(false);
  await cancelAllReminders();
}
