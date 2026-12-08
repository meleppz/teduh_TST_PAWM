import { router } from 'expo-router';

import { getLatestEntryForDay } from '@/services/moodService';

/** Opens the latest check-in of a day, from the week and month views. */
export async function openCheckInOfDay(day: string): Promise<void> {
  const entry = await getLatestEntryForDay(day);
  if (entry) router.push({ pathname: '/checkin/[id]', params: { id: String(entry.id) } });
}

/** Opens the check-in form to fill in a missed day. */
export function fillDay(day: string): void {
  router.push({ pathname: '/checkin', params: { day } });
}
