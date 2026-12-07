import { Ionicons } from '@expo/vector-icons';
import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { ProPassAdPopup } from './ProPassAdPopup';
import { ProPassUnlockedModal } from './ProPassUnlockedModal';
import { useProPassActive } from '../hooks/useProPassActive';
import { useRewardedProPass } from '../hooks/useRewardedProPass';
import { ACTIVATE_PASS_LABEL } from '../utils/proPassLabels';
import { useTheme } from '../theme/ThemeProvider';

export function ProPassAddButton({ label, onAdd, disabled, free = false, style, textStyle }) {
  const { colors } = useTheme();
  const active = useProPassActive();
  const flow = useRewardedProPass();
  const [justUnlocked, setJustUnlocked] = useState(false);
  const allowed = free || active === true || justUnlocked;
  const unknown = !free && active === null && !justUnlocked;
  const locked = !unknown && !allowed;

  async function unlock() {
    const granted = await flow.run();
    if (granted) setJustUnlocked(true);
  }

  const buttonText = unknown
    ? '…'
    : allowed
      ? label
      : flow.busy
        ? 'Loading video…'
        : ACTIVATE_PASS_LABEL;

  return (
    <>
      <Pressable accessibilityRole="button" disabled={disabled || unknown || flow.busy}
        style={[style, locked && { backgroundColor: colors.proTint, borderWidth: 1, borderColor: colors.proGold }]}
        onPress={() => (allowed ? onAdd() : unlock())}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          {locked ? <Ionicons name="diamond-outline" size={16} color={colors.proGold} accessible={false} /> : null}
          <Text style={[textStyle, locked && { color: colors.proGold, flexShrink: 1, textAlign: 'center' }]}>{buttonText}</Text>
        </View>
      </Pressable>
      <ProPassAdPopup
        visible={flow.popup === 'offline'}
        variant="offline"
        onClose={flow.closePopup}
      />
      <ProPassAdPopup
        visible={flow.popup === 'noAd'}
        variant="noAd"
        onClose={flow.closePopup}
        onRetry={flow.retry}
      />
      {flow.reward ? (
        <ProPassUnlockedModal
          seconds={flow.reward.afterSeconds}
          reward={flow.reward}
          onClose={flow.closeReward}
        />
      ) : null}
    </>
  );
}
