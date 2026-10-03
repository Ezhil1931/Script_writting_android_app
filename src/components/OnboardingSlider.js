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
// Styles (defined first to avoid hoisting issues)
// ---------------------------------------------------------------------------

const styles = StyleSheet.create({
  root: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  skipBtn: {
    position: 'absolute',
    top: 20,
    right: 20,
    zIndex: 10,
    paddingHorizontal: 14,
    paddingVertical: 6,
    borderRadius: 999,
  },
  skipText: {
    fontSize: 13,
    fontWeight: '600',
  },
  slide: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 20,
    paddingTop: 40,
    paddingBottom: 160,
    width: '100%',
    minHeight: 400,
  },
  cardWrap: {
    marginBottom: 32,
    borderRadius: 18,
    overflow: 'hidden',
    alignSelf: 'center',
    justifyContent: 'center',
    alignItems: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.1,
    shadowRadius: 8,
    elevation: 4,
  },
  title: {
    fontSize: 22,
    fontWeight: '700',
    textAlign: 'center',
    marginBottom: 8,
    letterSpacing: -0.3,
  },
  subtitle: {
    fontSize: 14,
    lineHeight: 21,
    textAlign: 'center',
  },
  footer: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    paddingHorizontal: 20,
    paddingBottom: 38,
    paddingTop: 20,
    alignItems: 'center',
    gap: 14,
    borderTopWidth: StyleSheet.hairlineWidth,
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
    maxWidth: 320,
    borderRadius: 999,
    paddingVertical: 14,
  },
  nextText: {
    fontSize: 16,
    fontWeight: '700',
  },

  // Card styles
  card: {
    flex: 1,
    width: '100%',
    height: '100%',
    padding: 14,
    justifyContent: 'center',
    alignItems: 'center',
  },

  // Welcome card
  welcomeIcon: {
    width: 60,
    height: 60,
    borderRadius: 999,
    alignItems: 'center',
    justifyContent: 'center',
    alignSelf: 'center',
    marginBottom: 12,
    marginTop: 4,
    backgroundColor: '#F5E7DB',
  },
  welcomeTitle: {
    fontSize: 20,
    fontWeight: '800',
    textAlign: 'center',
    letterSpacing: -0.5,
    marginBottom: 4,
  },
  welcomeSub: {
    fontSize: 12,
    textAlign: 'center',
    marginBottom: 10,
  },
  welcomeDivider: {
    height: StyleSheet.hairlineWidth,
    marginVertical: 10,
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
  },
  editorDot: { width: 10, height: 10, borderRadius: 5 },
  editorFileName: { fontSize: 11, fontFamily: 'CourierPrime-Bold' },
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
  sbHeaderText: { flex: 1, fontSize: 11, fontWeight: '700', textTransform: 'uppercase', letterSpacing: 0.5, color: '#FFFFFF' },
  sbHeaderScene: { fontSize: 11, color: '#FFFFFF', opacity: 0.8 },
  sbRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    borderRadius: 8,
    paddingHorizontal: 8,
    paddingVertical: 6,
    marginBottom: 4,
  },
  sbLabel: { fontSize: 10, fontWeight: '700', width: 52 },
  sbValue: { flex: 1, fontSize: 11 },

  // Characters card
  listHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingBottom: 8,
    borderBottomWidth: 1,
    marginBottom: 8,
  },
  listIconWrap: { width: 28, height: 28, borderRadius: 999, alignItems: 'center', justifyContent: 'center' },
  listTitle: { flex: 1, fontSize: 14, fontWeight: '700' },
  listCount: { width: 22, height: 22, borderRadius: 11, alignItems: 'center', justifyContent: 'center' },
  listCountText: { fontSize: 11, fontWeight: '700', color: '#FFFFFF' },
  castRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingVertical: 7,
  },
  castAvatar: { width: 28, height: 28, borderRadius: 999, alignItems: 'center', justifyContent: 'center' },
  castName: { fontSize: 11, fontWeight: '700', fontFamily: 'CourierPrime-Bold' },
  castRole: { fontSize: 10 },

  // Production card
  prodSection: {
    borderWidth: 1,
    borderRadius: 8,
    padding: 8,
    gap: 4,
  },
  prodSectionHead: { flexDirection: 'row', alignItems: 'center', gap: 4, marginBottom: 2 },
  prodSectionTitle: { fontSize: 11, fontWeight: '700', textTransform: 'uppercase', letterSpacing: 0.4 },
  prodItem: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  prodDot: { width: 6, height: 6, borderRadius: 3, flexShrink: 0 },
  prodText: { flex: 1, fontSize: 11 },

  // Export card
  exportTitle: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 14,
  },
  exportGrid: {
    flexDirection: 'row',
    gap: 6,
    marginBottom: 10,
  },
  exportItem: {
    flex: 1,
    borderWidth: 1,
    borderRadius: 12,
    padding: 8,
    alignItems: 'center',
    gap: 4,
  },
  exportIcon: {
    width: 36,
    height: 36,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  exportLabel: { fontSize: 13, fontWeight: '700' },
  exportSub: { fontSize: 10, textAlign: 'center' },
  exportNote: { fontSize: 10, textAlign: 'center', lineHeight: 14 },
});

// ---------------------------------------------------------------------------
// Card components for each slide
// ---------------------------------------------------------------------------

function WelcomeCard({ accent, colors }) {
  const themeColors = colors || { surface: '#FFFFFF', ink: '#1A1916', inkMuted: '#5F5D56', line: '#D5D2C5' };
  
  return (
    <View style={[styles.card, { borderRadius: radius.lg, backgroundColor: themeColors.surface }]}>
      <View style={[styles.welcomeIcon, { backgroundColor: accent + '20' }]}>
        <Ionicons name="document-text" size={36} color={accent} />
      </View>
      <Text style={[styles.welcomeTitle, { color: themeColors.ink }]}>Key Scripts</Text>
      <Text style={[styles.welcomeSub, { color: themeColors.inkMuted }]}>Professional screenwriting on your phone</Text>
      <View style={[styles.welcomeDivider, { backgroundColor: themeColors.line }]} />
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

function EditorCard({ accent, colors }) {
  const themeColors = colors || { surface: '#FFFFFF', ink: '#1A1916', inkMuted: '#5F5D56', line: '#D5D2C5' };
  
  return (
    <View style={[styles.card, { borderRadius: radius.lg, backgroundColor: themeColors.surface }]}>
      <View style={[styles.editorHeader, { borderBottomColor: themeColors.line }]}>
        <View style={[styles.editorDot, { backgroundColor: accent }]} />
        <Text style={[styles.editorFileName, { color: themeColors.inkMuted }]}>SCENE_1.fountain</Text>
      </View>
      <View style={styles.editorLines}>
        <Text style={[styles.editorLine, { fontFamily: 'CourierPrime-Bold', color: themeColors.ink }]}>
          INT. COFFEE SHOP - DAY
        </Text>
        <Text style={[styles.editorLine, { fontFamily: 'CourierPrime-Regular', color: themeColors.ink }]}>
          Sarah sips her espresso, staring out the window.
        </Text>
        <Text style={[styles.editorLine, { fontFamily: 'CourierPrime-Bold', color: themeColors.ink, marginLeft: 40 }]}>
          SARAH
        </Text>
        <Text style={[styles.editorLine, { fontFamily: 'CourierPrime-Regular', color: themeColors.ink, marginLeft: 60 }]}>
          (to herself)
        </Text>
        <Text style={[styles.editorLine, { fontFamily: 'CourierPrime-Regular', color: themeColors.ink, marginLeft: 80 }]}>
          This can't be happening.
        </Text>
      </View>
    </View>
  );
}

function SceneBreakdownCard({ accent, colors }) {
  const themeColors = colors || { surface: '#FFFFFF', ink: '#1A1916', inkMuted: '#5F5D56', line: '#D5D2C5' };
  
  return (
    <View style={[styles.card, { borderRadius: radius.lg, backgroundColor: themeColors.surface }]}>
      <View style={[styles.sbHeader, { backgroundColor: accent }]}>
        <Text style={styles.sbHeaderText}>Scene 3</Text>
        <Text style={styles.sbHeaderScene}>INT. APARTMENT - NIGHT</Text>
      </View>
      <View style={[styles.sbRow, { backgroundColor: themeColors.surface + '80' }]}>
        <Text style={[styles.sbLabel, { color: themeColors.inkMuted }]}>Location</Text>
        <Text style={[styles.sbValue, { color: themeColors.ink }]}>John's Apartment</Text>
      </View>
      <View style={[styles.sbRow, { backgroundColor: themeColors.surface + '80' }]}>
        <Text style={[styles.sbLabel, { color: themeColors.inkMuted }]}>Props</Text>
        <Text style={[styles.sbValue, { color: themeColors.ink }]}>Laptop, Coffee mug, Notebook</Text>
      </View>
      <View style={[styles.sbRow, { backgroundColor: themeColors.surface + '80' }]}>
        <Text style={[styles.sbLabel, { color: themeColors.inkMuted }]}>Notes</Text>
        <Text style={[styles.sbValue, { color: themeColors.ink }]}>Tense conversation, rain outside</Text>
      </View>
    </View>
  );
}

function CharactersCard({ accent, colors }) {
  const themeColors = colors || { surface: '#FFFFFF', ink: '#1A1916', inkMuted: '#5F5D56', line: '#D5D2C5' };
  const cast = [
    { name: 'SARAH', role: 'Protagonist' },
    { name: 'JOHN', role: 'Antagonist' },
    { name: 'LENA', role: 'Supporting' },
  ];
  
  return (
    <View style={[styles.card, { borderRadius: radius.lg, backgroundColor: themeColors.surface }]}>
      <View style={[styles.listHeader, { borderBottomColor: themeColors.line }]}>
        <View style={[styles.listIconWrap, { backgroundColor: accent }]}>
          <Ionicons name="people" size={16} color={themeColors.surface} />
        </View>
        <Text style={[styles.listTitle, { color: themeColors.ink }]}>Characters</Text>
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
            <Text style={[styles.castName, { color: themeColors.ink }]}>{char.name}</Text>
            <Text style={[styles.castRole, { color: themeColors.inkMuted }]}>{char.role}</Text>
          </View>
        </View>
      ))}
    </View>
  );
}

function ProductionCard({ accent, colors }) {
  const themeColors = colors || { surface: '#FFFFFF', ink: '#1A1916', inkMuted: '#5F5D56', line: '#D5D2C5' };
  
  return (
    <View style={[styles.card, { borderRadius: radius.lg, backgroundColor: themeColors.surface }]}>
      <View style={[styles.prodSection, { borderColor: themeColors.line }]}>
        <View style={styles.prodSectionHead}>
          <Ionicons name="location" size={12} color={accent} />
          <Text style={[styles.prodSectionTitle, { color: accent }]}>Locations</Text>
        </View>
        <View style={styles.prodItem}>
          <View style={[styles.prodDot, { backgroundColor: accent }]} />
          <Text style={[styles.prodText, { color: themeColors.ink }]}>Coffee Shop (3 scenes)</Text>
        </View>
        <View style={styles.prodItem}>
          <View style={[styles.prodDot, { backgroundColor: accent }]} />
          <Text style={[styles.prodText, { color: themeColors.ink }]}>Apartment (2 scenes)</Text>
        </View>
      </View>
      <View style={{ height: spacing.sm }} />
      <View style={[styles.prodSection, { borderColor: themeColors.line }]}>
        <View style={styles.prodSectionHead}>
          <Ionicons name="cube" size={12} color={accent} />
          <Text style={[styles.prodSectionTitle, { color: accent }]}>Props</Text>
        </View>
        <View style={styles.prodItem}>
          <View style={[styles.prodDot, { backgroundColor: '#79D996' }]} />
          <Text style={[styles.prodText, { color: themeColors.ink }]}>Laptop (Ready)</Text>
        </View>
        <View style={styles.prodItem}>
          <View style={[styles.prodDot, { backgroundColor: '#FF8E86' }]} />
          <Text style={[styles.prodText, { color: themeColors.ink }]}>Coffee Mug (Not Ready)</Text>
        </View>
      </View>
    </View>
  );
}

function ExportCard({ accent, colors }) {
  const themeColors = colors || { surface: '#FFFFFF', ink: '#1A1916', inkMuted: '#5F5D56', line: '#D5D2C5' };
  const formats = [
    { icon: 'document-text', label: 'PDF', sub: 'Print-ready', color: '#B2403A' },
    { icon: 'film', label: 'FDX', sub: 'Final Draft', color: '#5B7FA6' },
    { icon: 'code-working', label: 'Fountain', sub: 'Plain text', color: '#4E7B52' },
  ];
  
  return (
    <View style={[styles.card, { borderRadius: radius.lg, backgroundColor: themeColors.surface }]}>
      <View style={styles.exportTitle}>
        <Ionicons name="share-social" size={16} color={accent} />
        <Text style={[styles.listTitle, { color: themeColors.ink }]}>Export Formats</Text>
      </View>
      <View style={styles.exportGrid}>
        {formats.map((f) => (
          <View key={f.label} style={[styles.exportItem, { borderColor: f.color + '44' }]}>
            <View style={[styles.exportIcon, { backgroundColor: f.color + '18' }]}>
              <Ionicons name={f.icon} size={22} color={f.color} />
            </View>
            <Text style={[styles.exportLabel, { color: f.color }]}>{f.label}</Text>
            <Text style={[styles.exportSub, { color: themeColors.inkMuted }]}>{f.sub}</Text>
          </View>
        ))}
      </View>
      <Text style={[styles.exportNote, { color: themeColors.inkMuted }]}>Share directly from the editor via the export button.</Text>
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
  
  // Debug logging
  console.log('OnboardingSlider rendering:', { visible, SW, hasColors: !!colors });
  
  // Test if theme colors are available
  if (!colors) {
    console.error('Theme colors are undefined in OnboardingSlider');
  }
  
  const CARD_SIZE = Math.min(SW * 0.75, 280);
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
    <View style={[styles.root, { backgroundColor: colors.background }]}>
      {/* Skip button */}
      <Pressable style={[styles.skipBtn, { backgroundColor: colors.surfaceMuted }]} onPress={onComplete}>
        <Text style={[styles.skipText, { color: colors.inkMuted }]}>Skip</Text>
      </Pressable>

      {/* Slides */}
      <View style={{ flex: 1, width: '100%' }}>
        <FlatList
          ref={flatListRef}
          data={slides}
          keyExtractor={(_, i) => i.toString()}
          horizontal
          pagingEnabled
          showsHorizontalScrollIndicator={false}
          onMomentumScrollEnd={handleMomentumScrollEnd}
          getItemLayout={(_, index) => ({ length: SW, offset: SW * index, index })}
          renderItem={({ item }) => (
            <View style={[styles.slide, { width: SW }]}>
              <View style={[styles.cardWrap, { width: CARD_SIZE, height: CARD_SIZE, borderWidth: 2, borderColor: item.accent }]}>
                <item.component accent={item.accent} colors={colors} />
              </View>
              <Text style={[styles.title, { color: colors.ink }]}>{item.title}</Text>
              <Text style={[styles.subtitle, { color: colors.inkMuted }]}>{item.subtitle}</Text>
            </View>
          )}
          contentContainerStyle={{ alignItems: 'center' }}
          snapToAlignment="center"
          style={{ flex: 1 }}
        />
      </View>

      {/* Footer with dots and next button */}
      <View style={[styles.footer, { backgroundColor: colors.background, borderTopColor: colors.line }]}>
        <View style={styles.dots}>
          {slides.map((_, i) => {
            const width = dotRefs.current[i].interpolate({
              inputRange: [0, 1],
              outputRange: [7, 20],
            });
            const bgColor = dotRefs.current[i].interpolate({
              inputRange: [0, 1],
              outputRange: [colors.lineStrong, accent],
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
          <Text style={[styles.nextText, { color: colors.surface }]}>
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