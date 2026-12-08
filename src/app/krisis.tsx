import { router } from 'expo-router';
import { ScrollView, Text } from 'react-native';

import { Button } from '@/components/Button';
import { InfoCard } from '@/components/InfoCard';
import { StackHeader } from '@/components/ScreenHeader';
import { CenterHero, layout } from '@/components/ui/parts';
import { Screen } from '@/components/ui/Screen';
import { Type } from '@/constants/theme';
import { openHealing } from '@/utils/healing';

/**
 * Crisis help (FR-29, FR-32): a calm pointer to Healing119.id. It gives no diagnosis and
 * no automated counselling.
 */
export default function CrisisScreen() {
  return (
    <Screen sky="calm">
      <StackHeader title="Bantuan krisis" />
      <ScrollView contentContainerStyle={layout.content}>
        <CenterHero
          mascot="company"
          width={170}
          title={'Kamu nggak\nsendirian.'}
          body="Saat semuanya terasa terlalu berat, kamu boleh mencari dukungan. Ada orang yang siap mendengarkan."
        />
        <Button label="Hubungi Healing119.id" onPress={openHealing} />
        <Text style={[Type.soft, layout.centerText]}>
          Tombol akan membuka situs Healing119.id untuk melihat pilihan dukungan yang tersedia.
        </Text>
        <InfoCard
          tone="white"
          title="Ambil satu langkah kecil"
          body="Kalau bisa, hubungi orang yang kamu percaya dan minta ditemani."
        />
        <Button
          variant="outline"
          label="Kembali"
          onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))}
        />
      </ScrollView>
    </Screen>
  );
}
