import { router } from 'expo-router';
import { ScrollView, StyleSheet } from 'react-native';

import { Button } from '@/components/Button';
import { StackHeader } from '@/components/ScreenHeader';
import { ActionBar, CenterHero, layout } from '@/components/ui/parts';
import { Screen } from '@/components/ui/Screen';

const toStart = () => router.replace('/');

export default function DataDeletedScreen() {
  return (
    <Screen sky="shine">
      <StackHeader title="Data terhapus" onBack={toStart} />
      <ScrollView contentContainerStyle={[layout.content, styles.content]}>
        <CenterHero
          mascot="wave"
          width={220}
          title={'Datamu sudah\ndihapus.'}
          body="Halaman baru selalu terbuka. Kamu bisa mulai lagi kapan pun siap."
        />
      </ScrollView>
      <ActionBar>
        <Button label="Kembali ke awal" onPress={toStart} />
      </ActionBar>
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: { flexGrow: 1, justifyContent: 'center' },
});
