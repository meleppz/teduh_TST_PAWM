import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { Alert, ScrollView } from 'react-native';

import { Button } from '@/components/Button';
import { InfoCard } from '@/components/InfoCard';
import { RowCard } from '@/components/RowCard';
import { StackHeader } from '@/components/ScreenHeader';
import { ActionBar, Hero, layout, Loading } from '@/components/ui/parts';
import { Screen } from '@/components/ui/Screen';
import {
  DEFAULT_REMINDERS,
  ensureNotificationPermission,
  formatReminderTime,
  getReminderSettings,
  saveReminderSettings,
  timeZoneLabel,
  type ReminderSettings,
} from '@/services/reminderService';

/** Daily check-in reminder and WHO-5 reminder (FR-33, FR-34). Both are off until chosen. */
export default function ReminderScreen() {
  const [settings, setSettings] = useState<ReminderSettings | undefined>(undefined);

  useFocusEffect(
    useCallback(() => {
      let active = true;
      getReminderSettings()
        .then((saved) => active && setSettings(saved))
        .catch((error) => {
          console.warn('Gagal memuat pengingat', error);
          if (active) setSettings(DEFAULT_REMINDERS);
        });
      return () => {
        active = false;
      };
    }, []),
  );

  const toggle = async (key: 'dailyEnabled' | 'who5Enabled') => {
    if (!settings) return;
    const turningOn = !settings[key];

    if (turningOn && !(await ensureNotificationPermission())) {
      Alert.alert(
        'Notifikasi belum diizinkan',
        'Supaya pengingat bisa muncul, izinkan notifikasi untuk Teduh di pengaturan ponselmu.',
      );
      return;
    }

    try {
      setSettings(await saveReminderSettings({ [key]: turningOn }));
    } catch (error) {
      console.warn('Gagal menyimpan pengingat', error);
      Alert.alert('Belum tersimpan', 'Pengaturan pengingat belum bisa disimpan. Coba lagi.');
    }
  };

  const zone = timeZoneLabel().short;

  return (
    <Screen>
      <StackHeader title="Pengingat" />
      {settings === undefined ? (
        <Loading />
      ) : (
        <>
          <ScrollView contentContainerStyle={layout.content}>
            {/* The cloud rings its bell while a reminder is on, and dozes while none is. */}
            <Hero
              title={'Jeda yang\nkamu pilih.'}
              subtitle="Pengingat lembut, sesuai ritmemu."
              mascot={settings.dailyEnabled || settings.who5Enabled ? 'bell' : 'sleep'}
              width={124}
              pop
            />

            <RowCard
              icon="notification"
              tone="yellow"
              title="Check-in harian"
              subtitle={settings.dailyEnabled ? 'Aktif · Setiap hari' : 'Nonaktif'}
              role="switch"
              checked={settings.dailyEnabled}
              onPress={() => toggle('dailyEnabled')}
            />
            <RowCard
              icon="clock"
              tone="blue"
              title="Waktu pengingat"
              trailing="arrow-right"
              subtitle={`${formatReminderTime(settings.hour, settings.minute)}${zone ? ` ${zone}` : ''}`}
              onPress={() => router.push('/pengingat/waktu')}
            />
            <RowCard
              icon="calendar"
              tone="blueSoft"
              title="Pengingat WHO-5"
              subtitle={settings.who5Enabled ? 'Aktif · Setiap 14 hari' : 'Nonaktif · Setiap 14 hari'}
              role="switch"
              checked={settings.who5Enabled}
              onPress={() => toggle('who5Enabled')}
            />

            <InfoCard
              tone="yellowSoft"
              title="Boleh terlewat"
              body="Pengingat bukan kewajiban. Kamu bisa mematikannya kapan saja."
            />
          </ScrollView>
          <ActionBar>
            <Button label="Selesai" onPress={() => router.back()} />
          </ActionBar>
        </>
      )}
    </Screen>
  );
}
