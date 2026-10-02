import { useRef, useState } from 'react';
import { 
  View, 
  Text, 
  StyleSheet, 
  Pressable, 
  FlatList, 
  useWindowDimensions,
  Animated 
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../theme/ThemeProvider';
import { radius, spacing } from '../theme/colors';

// ---------------------------------------------------------------------------
// Card components for each slide
// ---------------------------------------------------------------------------

function WelcomeCard({ size, accent }) {
  const { colors } = useTheme();
  return (
    <View style={[styles.card, { borderRadius: radius.lg, backgroundColor: colors.surface }]}>
      <View style={styles.welcomeIcon}>
        <Ionicons name="document-text" size={36} color={accent} />
      </View>
      <Text style={styles.welcomeTitle}>Key Scripts</Text>
      <Text style={styles.welcomeSub}>Professional screenwriting on your phone</Text>
      <View style={styles.welcomeDivider} />
      <View style={styles.welcomeRow}>
        <View style={[styles.welcomeTag, { borderColor: accent, backgroundColor: accent + '10' }]}>
          <Text style={[styles.welcomeTagText, { color: accent }]}>Scene</Text>
        </View>
        <View style={[styles.welcomeTag, { borderColor: accent, backgroundColor: accent + '10' }]}>
          <Text style={[styles.welcomeTagText, { color: accent }]}>Dialogue</Text>
        </View>
        <View style={[styles.welcomeTag, { borderColor: accent, backgroundColor: accent + '10' }]}>
          <Text style={[styles.welcomeTagText, { color: accent }]}>Action</Text>
        </View>
      </View>
    </View>
  );
}

function EditorCard({ size, accent }) {
  const { colors } = useTheme();
  return (
    <View style={[styles.card, { borderRadius: radius.lg, backgroundColor: colors.surface }]}>
      <View style={styles.editorHeader}>
        <View style={[styles.editorDot, { backgroundColor: accent }]} />
        <Text style={styles.editorFileName}>SCENE_1.fountain</Text>
      </View>
      <View style={styles.editorLines}>
        <Text style={[styles.editorLine, { fontFamily: 'CourierPrime-Bold', color: colors.ink }]}>
          INT. COFFEE SHOP - DAY
        </Text>
        <Text style={[styles.editorLine, { fontFamily: 'CourierPrime-Regular', color: colors.ink }]}>
          Sarah sips her espresso, staring out the window.
        </Text>
        <Text style={[styles.editorLine, { fontFamily: 'CourierPrime-Bold', color: colors.ink, marginLeft: 40 }]}>
          SARAH
        </Text>
        <Text style={[styles.editorLine, { fontFamily: 'CourierPrime-Regular', color: colors.ink, marginLeft: 60 }]}>
          (to herself)
        </Text>
        <Text style={[styles.editorLine, { fontFamily: 'CourierPrime-Regular', color: colors.ink, marginLeft: 80 }]}>
          This can't be happening.
        </Text>
      </View>
    </View>
  );
}

function SceneBreakdownCard({ size, accent }) {
  const { colors } = useTheme();
  return (
    <View style={[styles.card, { borderRadius: radius.lg, backgroundColor: colors.surface }]}>
      <View style={[styles.sbHeader, { backgroundColor: accent }]}>
        <Text style={styles.sbHeaderText}>Scene 3</Text>
        <Text style={styles.sbHeaderScene}>INT. APARTMENT - NIGHT</Text>
      </View>
      <View style={styles.sbRow}>
        <Text style={styles.sbLabel}>Location</Text>
        <Text style={styles.sbValue}>John's Apartment</Text>
      </View>
      <View style={styles.sbRow}>
        <Text style={styles.sbLabel}>Props</Text>
        <Text style={styles.sbValue}>Laptop, Coffee mug, Notebook</Text>
      </View>
      <View style={styles.sbRow}>
        <Text style={styles.sbLabel}>Notes</Text>
        <Text style={styles.sbValue}>Tense conversation, rain outside</Text>
      </View>
    </View>
  );
}

function CharactersCard({ size, accent }) {
  const { colors } = useTheme();
  const cast = [
    { name: 'SARAH', role: 'Protagonist' },
    { name: 'JOHN', role: 'Antagonist' },
    { name: 'LENA', role: 'Supporting' },
  ];
  
  return (
    <View style={[styles.card, { borderRadius: radius.lg, backgroundColor: colors.surface }]}>
      <View style={styles.listHeader}>
        <View style={[styles.listIconWrap, { backgroundColor: accent }]}>
          <Ionicons name="people" size={16} color={colors.surface} />
        </View>
        <Text style={[styles.listTitle, { color: colors.ink }]}>Characters</Text>
        <View style={[styles.listCount, { backgroundColor: accent }]}>
          <Text style={styles.listCountText}>3</Text>
        </View>
      </View>
      {cast.map((char, i) => (
        <View key={i} style={styles.castRow}>
          <View style={[styles.castAvatar, { backgroundColor: accent + '30' }]}>
            <Text style={{ color: accent, fontSize: 12, fontWeight: '700' }}>
              {char.name.charAt(0)}
            </Text>
          </View>
          <View style={{ flex: 1 }}>
            <Text style={[styles.castName, { color: colors.ink }]}>{char.name}</Text>
            <Text style={[styles.castRole, { color: colors.inkMuted }]}>{char.role}</Text>
          </View>
        </View>
      ))}
    </View>
  );
}

function ProductionCard({ size, accent }) {
  const { colors } = useTheme();
  return (
    <View style={[styles.card, { borderRadius: radius.lg, backgroundColor: colors.surface }]}>
      <View style={[styles.prodSection, { borderColor: colors.line }]}>
        <View style={styles.prodSectionHead}>
          <Ionicons name="location" size={12} color={accent} />
          <Text style={[styles.prodSectionTitle, { color: accent }]}>Locations</Text>
        </View>
        <View style={styles.prodItem}>
          <View style={[styles.prodDot, { backgroundColor: accent }]} />
          <Text style={[styles.prodText, { color: colors.ink }]}>Coffee Shop (3 scenes)</Text>
        </View>
        <View style={styles.prodItem}>
          <View style={[styles.prodDot, { backgroundColor: accent }]} />
          <Text style={[styles.prodText, { color: colors.ink }]}>Apartment (2 scenes)</Text>
        </View>
      </View>
      <View style={{ height: spacing.sm }} />
      <View style={[styles.prodSection, { borderColor: colors.line }]}>
        <View style={styles.prodSectionHead}>
          <Ionicons name="cube" size={12} color={accent} />
          <Text style={[styles.prodSectionTitle, { color: accent }]}>Props</Text>
        </View>
        <View style={styles.prodItem}>
          <View style={[styles.prodDot, { backgroundColor: '#79D996' }]} />
          <Text style={[styles.prodText, { color: colors.ink }]}>Laptop (Ready)</Text>
        </View>
        <View style={styles.prodItem}>
          <View style={[styles.prodDot, { backgroundColor: '#FF8E86' }]} />
          <Text style={[styles.prodText, { color: colors.ink }]}>Coffee Mug (Not Ready)</Text>
        </View>
      </View>
    </View>
  );
}

function ExportCard({ size, accent }) {
  const { colors } = useTheme();
  const formats = [
    { icon: 'document-text', label: 'PDF', sub: 'Print-ready', color: '#B2403A' },
    { icon: 'film', label: 'FDX', sub: 'Final Draft', color: '#5B7FA6' },
    { icon: 'code-working', label: 'Fountain', sub: 'Plain text', color: '#4E7B52' },
  ];
  return (
    <View style={[styles.card, { borderRadius: radius.lg, backgroundColor: colors.background }]}>
      <View style={styles.exportTitle}>
        <Ionicons name="share-social" size={16} color={accent} />
        <Text style={[styles.listTitle, { color: colors.ink }]}>Export Formats</Text>
      </View>
      <View style={styles.exportGrid}>
        {formats.map((f) => (
          <View key={f.label} style={[styles.exportItem, { borderColor: f.color + '44' }]}>
            <View style={[styles.exportIcon, { backgroundColor: f.color + '18' }]}>
              <Ionicons name={f.icon} size={22} color={f.color} />
            </View>
            <Text style={[styles.exportLabel, { color: f.color }]}>{f.label}</Text>
            <Text style={styles.exportSub}>{f.sub}</Text>
          </View>
        ))}
      </View>
      <Text style={styles.exportNote}>Share directly from the editor via the export button.</Text>
    </View>
  );
}

// ---------------------------------------------------------------------------
// Main OnboardingSlider component
// ---------------------------------------------------------------------------

export function OnboardingSlider({ visible, onComplete }) {
  const { colors } = useTheme();
  const { width: SW } = useWindowDimensions();
  const flatListRef = useRef(null);
  const [currentIndex, setCurrentIndex] = useState(0);
  
  // Create refs for dot animations - MUST be created at top level
  const dotRefs = useRef([]);
  
  // Initialize dot refs if not already created
  if (dotRefs.current.length === 0) {
    for (let i = 0; i < 6; i++) {
      dotRefs.current[i] = new Animated.Value(i === 0 ? 1 : 0);
    }
  }
  
  const CARD_SIZE = Math.min(SW * 0.78, 320);
  const accents = ['#A8471A', '#5B7FA6', '#4E7B52', '#8A3A16', '#B2403A', '#3D6A43'];
  
  const slides = [
    { title: 'Welcome', subtitle: 'Write screenplays anywhere', component: WelcomeCard, accent: accents[0] },
    { title: 'Screenplay Editor', subtitle: 'Professional formatting built-in', component: EditorCard, accent: accents[1] },
    { title: 'Scene Breakdown', subtitle: 'Track locations, props and notes', component: SceneBreakdownCard, accent: accents[2] },
    { title: 'Character Management', subtitle: 'Cast list with roles and details', component: CharactersCard, accent: accents[3] },
    { title: 'Locations & Props', subtitle: 'Production inventory tracking', component: ProductionCard, accent: accents[4] },
    { title: 'Export', subtitle: 'Multiple formats ready to share', component: ExportCard, accent: accents[5] },
  ];

  const goToSlide = (index) => {
    if (index < 0 || index >= slides.length) return;
    
    // Animate dots
    const animations = dotRefs.current.map((val, i) => 
      Animated.timing(val, {
        toValue: i === index ? 1 : 0,
        duration: 320,
        useNativeDriver: false,
      })
    );
    
    Animated.parallel(animations).start();
    setCurrentIndex(index);
    flatListRef.current?.scrollToIndex({ index, animated: true });
  };

  const handleMomentumScrollEnd = (e) => {
    const index = Math.round(e.nativeEvent.contentOffset.x / SW);
    if (index !== currentIndex) {
      goToSlide(index);
    }
  };

  if (!visible) return null;

  const accent = slides[currentIndex].accent;

  return (
    <View style={styles.root}>
      {/* Skip button */}
      <Pressable style={styles.skipBtn} onPress={onComplete}>
        <Text style={styles.skipText}>Skip</Text>
      </Pressable>

      {/* Slides */}
      <FlatList
        ref={flatListRef}
        data={slides}
        keyExtractor={(_, i) => i.toString()}
        horizontal
        pagingEnabled
        showsHorizontalScrollIndicator={false}
        onMomentumScrollEnd={handleMomentumScrollEnd}
        renderItem={({ item }) => (
          <View style={styles.slide}>
            <View style={[styles.cardWrap, { borderWidth: 2, borderColor: item.accent }]}>
              <item.component size={CARD_SIZE} accent={item.accent} />
            </View>
            <Text style={styles.title}>{item.title}</Text>
            <Text style={styles.subtitle}>{item.subtitle}</Text>
          </View>
        )}
      />

      {/* Footer with dots and next button */}
      <View style={styles.footer}>
        <View style={styles.dots}>
          {slides.map((_, i) => {
            const width = dotRefs.current[i].interpolate({
              inputRange: [0, 1],
              outputRange: [7, 20],
            });
            const bgColor = dotRefs.current[i].interpolate({
              inputRange: [0, 1],
              outputRange: ['#B4AF9D', accent], // Using hardcoded color instead of colors.lineStrong
            });
            
            return (
              <Pressable key={i} onPress={() => goToSlide(i)}>
                <Animated.View
                  style={[
                    styles.dot,
                    {
                      width,
                      backgroundColor: bgColor,
                    },
                  ]}
                />
              </Pressable>
            );
          })}
        </View>

        <Pressable
          style={[styles.nextBtn, { backgroundColor: accent }]}
          onPress={() => {
            if (currentIndex < slides.length - 1) {
              goToSlide(currentIndex + 1);
            } else {
              onComplete();
            }
          }}
        >
          <Text style={styles.nextText}>
            {currentIndex < slides.length - 1 ? 'Next' : 'Get Started'}
          </Text>
          {currentIndex < slides.length - 1 && (
            <Ionicons name="arrow-forward" size={18} color={colors.surface} />
          )}
        </Pressable>
      </View>
    </View>
  );
}

// ---------------------------------------------------------------------------
// Styles
// ---------------------------------------------------------------------------

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: '#F4F3EF', // Light background fallback
  },
  skipBtn: {
    position: 'absolute',
    top: 20,
    right: 20,
    zIndex: 10,
    paddingHorizontal: 14,
    paddingVertical: 6,
    backgroundColor: '#EFEDE7',
    borderRadius: 999,
  },
  skipText: {
    fontSize: 13,
    fontWeight: '600',
    color: '#5F5D56',
  },
  slide: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 28,
    paddingTop: 60,
    paddingBottom: 120,
    width: '100%', // Use full width for proper paging
  },
  cardWrap: {
    marginBottom: 28,
    borderRadius: 18,
    overflow: 'hidden',
  },
  title: {
    fontSize: 22,
    fontWeight: '700',
    color: '#1A1916',
    textAlign: 'center',
    marginBottom: 8,
    letterSpacing: -0.3,
  },
  subtitle: {
    fontSize: 14,
    lineHeight: 21,
    color: '#5F5D56',
    textAlign: 'center',
  },
  footer: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    paddingHorizontal: 28,
    paddingBottom: 38,
    paddingTop: 20,
    backgroundColor: '#F4F3EF',
    alignItems: 'center',
    gap: 14,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: '#D5D2C5',
  },
  dots: {
    flexDirection: 'row',
    gap: 8,
    alignItems: 'center',
  },
  dot: {
    height: 7,
    borderRadius: 4,
  },
  nextBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    width: '100%',
    borderRadius: 999,
    paddingVertical: 14,
  },
  nextText: {
    fontSize: 16,
    fontWeight: '700',
    color: '#FFFFFF',
  },

  // Card styles
  card: {
    flex: 1,
    padding: 20,
    backgroundColor: '#FFFFFF',
  },

  // Welcome card
  welcomeIcon: {
    width: 72,
    height: 72,
    borderRadius: 999,
    alignItems: 'center',
    justifyContent: 'center',
    alignSelf: 'center',
    marginBottom: 14,
    marginTop: 8,
    backgroundColor: '#F5E7DB',
  },
  welcomeTitle: {
    fontSize: 24,
    fontWeight: '800',
    textAlign: 'center',
    letterSpacing: -0.5,
    color: '#1A1916',
    marginBottom: 4,
  },
  welcomeSub: {
    fontSize: 13,
    color: '#5F5D56',
    textAlign: 'center',
    marginBottom: 14,
  },
  welcomeDivider: {
    height: StyleSheet.hairlineWidth,
    backgroundColor: '#D5D2C5',
    marginVertical: 14,
  },
  welcomeRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: 8,
  },
  welcomeTag: {
    borderWidth: 1,
    borderRadius: 999,
    paddingHorizontal: 8,
    paddingVertical: 5,
  },
  welcomeTagText: { fontSize: 12, fontWeight: '600' },

  // Editor card
  editorHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderBottomWidth: StyleSheet.hairlineWidth,
    paddingBottom: 8,
    marginBottom: 8,
    borderBottomColor: '#D5D2C5',
  },
  editorDot: { width: 10, height: 10, borderRadius: 5 },
  editorFileName: { fontSize: 11, color: '#5F5D56', fontFamily: 'CourierPrime-Bold' },
  editorLines: { gap: 4 },
  editorLine: {},

  // Scene Breakdown card
  sbHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    borderRadius: 8,
    paddingHorizontal: 8,
    paddingVertical: 7,
    marginBottom: 4,
  },
  sbHeaderText: { flex: 1, fontSize: 11, fontWeight: '700', color: '#FFFFFF', textTransform: 'uppercase', letterSpacing: 0.5 },
  sbHeaderScene: { fontSize: 11, color: '#FFFFFF', opacity: 0.8 },
  sbRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#EFEDE7',
    borderRadius: 8,
    paddingHorizontal: 8,
    paddingVertical: 6,
    marginBottom: 4,
  },
  sbLabel: { fontSize: 10, fontWeight: '700', color: '#5F5D56', width: 52 },
  sbValue: { flex: 1, fontSize: 11, color: '#1A1916' },

  // Characters card
  listHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingBottom: 8,
    borderBottomWidth: 1,
    marginBottom: 8,
    borderBottomColor: '#D5D2C5',
  },
  listIconWrap: { width: 28, height: 28, borderRadius: 999, alignItems: 'center', justifyContent: 'center' },
  listTitle: { flex: 1, fontSize: 14, fontWeight: '700', color: '#1A1916' },
  listCount: { width: 22, height: 22, borderRadius: 11, alignItems: 'center', justifyContent: 'center' },
  listCountText: { fontSize: 11, fontWeight: '700', color: '#FFFFFF' },
  castRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingVertical: 7,
  },
  castAvatar: { width: 28, height: 28, borderRadius: 999, alignItems: 'center', justifyContent: 'center' },
  castName: { fontSize: 11, fontWeight: '700', color: '#1A1916', fontFamily: 'CourierPrime-Bold' },
  castRole: { fontSize: 10, color: '#5F5D56' },

  // Production card
  prodSection: {
    borderWidth: 1,
    borderRadius: 8,
    padding: 8,
    gap: 4,
    borderColor: '#D5D2C5',
  },
  prodSectionHead: { flexDirection: 'row', alignItems: 'center', gap: 4, marginBottom: 2 },
  prodSectionTitle: { fontSize: 11, fontWeight: '700', textTransform: 'uppercase', letterSpacing: 0.4 },
  prodItem: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  prodDot: { width: 6, height: 6, borderRadius: 3, flexShrink: 0 },
  prodText: { flex: 1, fontSize: 11, color: '#1A1916' },

  // Export card
  exportTitle: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 14,
  },
  exportGrid: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: 14,
  },
  exportItem: {
    flex: 1,
    borderWidth: 1,
    borderRadius: 12,
    padding: 8,
    alignItems: 'center',
    gap: 4,
    borderColor: '#00000044',
  },
  exportIcon: {
    width: 44,
    height: 44,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  exportLabel: { fontSize: 13, fontWeight: '700' },
  exportSub: { fontSize: 10, color: '#5F5D56', textAlign: 'center' },
  exportNote: { fontSize: 11, color: '#5F5D56', textAlign: 'center', lineHeight: 16 },
});