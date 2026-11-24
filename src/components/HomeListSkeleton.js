// Shimmer placeholder for the Home script list while the scripts are read
// for the first time. Each card has the shape of a real ScriptCard: format
// icon, title with its format tag, description and the "edited · words ·
// pages" line.

import { View } from 'react-native';
import { radius, spacing } from '../theme/colors';
import { useThemedStyles } from '../theme/ThemeProvider';
import { ShimmerBar, ShimmerCard } from './Shimmer';

const CARDS = [
  { title: '52%', desc: '70%', meta: '58%' },
  { title: '40%', desc: '62%', meta: '50%' },
  { title: '58%', desc: '76%', meta: '62%' },
  { title: '36%', desc: '55%', meta: '48%' },
  { title: '48%', desc: '68%', meta: '56%' },
];

export function HomeListSkeleton() {
  const styles = useThemedStyles(makeStyles);
  return (
    <View accessibilityRole="progressbar" accessibilityLabel="Loading scripts">
      {CARDS.map((card, i) => (
        <ShimmerCard key={i} style={styles.card}>
          <ShimmerBar width={40} height={40} round style={styles.icon} />
          <View style={styles.body}>
            <View style={styles.titleRow}>
              <ShimmerBar width={card.title} height={14} />
              <ShimmerBar width={52} height={16} round />
            </View>
            <ShimmerBar width={card.desc} height={10} style={styles.line} />
            <ShimmerBar width={card.meta} height={9} style={styles.line} />
          </View>
          <ShimmerBar width={14} height={14} round />
        </ShimmerCard>
      ))}
    </View>
  );
}

// Module-level so `useThemedStyles` gets a stable factory. Same box as a
// ScriptCard (radius, padding, gap between cards).
const makeStyles = () => ({
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: spacing.md,
    marginBottom: spacing.md,
    borderRadius: radius.md,
  },
  icon: { marginRight: spacing.md },
  body: { flex: 1, paddingRight: spacing.sm },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, marginBottom: 8 },
  line: { marginTop: 6 },
});
