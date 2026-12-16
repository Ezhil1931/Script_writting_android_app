// SceneBreakdownSheet — the single place where a writer answers
// "What does this scene need?"
//
// Opens as a bottom sheet from the Scene Navigator or the editor.
// Shows and edits: Location · Props · Characters · Notes.
// All data changes happen in-place — no page navigation needed.
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Alert,
  Animated,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useSQLiteContext } from 'expo-sqlite';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { PropStatusPill } from './PropStatusPill';
import { KeyboardAvoidingView } from 'react-native-keyboard-controller';
import { KeyboardScrollView } from './KeyboardScrollView';
import { getLocations, createLocation } from '../db/locations';
import { getProps, createProp, setPropStatus } from '../db/props';
import {
  getSceneMetadata,
  setSceneLocation,
  setSceneProps,
  setSceneNotes,
} from '../db/sceneMetadata';
import {
  PROP_STATUSES,
  PROP_STATUS_LABELS,
  DEFAULT_PROP_STATUS,
  nextPropStatus,
} from '../models/props';
import { radius, spacing } from '../theme/colors';
import { useTheme, useThemedStyles } from '../theme/ThemeProvider';

// ---------------------------------------------------------------------------
// Public component
// ---------------------------------------------------------------------------

export function SceneBreakdownSheet({
  visible,
  sceneId,
  scriptId,
  sceneNum,
  sceneHeading, // raw heading text e.g. "INT. COFFEE SHOP — DAY"
  characters,   // string[] extracted from screenplay blocks
  onClose,
}) {
  const { colors } = useTheme();
  const s = useSheetStyles();
  const insets = useSafeAreaInsets();
  const db = useSQLiteContext();
  const [mounted, setMounted] = useState(false);
  const [opacity] = useState(() => new Animated.Value(0));
  const [translateY] = useState(() => new Animated.Value(400));

  // Data
  const [locations, setLocations] = useState([]);
  const [allProps, setAllProps] = useState([]);
  const [locationId, setLocationId] = useState(null);
  const [propIds, setPropIds] = useState([]);
  const [notes, setNotes] = useState('');
  const [retryKey, setRetryKey] = useState(0);
  const mountedRef = useRef(true);

  // Sub-picker state
  const [pickerVisible, setPickerVisible] = useState(false);
  const [pickerMode, setPickerMode] = useState('location'); // 'location' | 'props'
  const [tempLocationId, setTempLocationId] = useState(null); // Temporary location selection

  useEffect(() => {
    mountedRef.current = true;
    return () => { mountedRef.current = false; };
  }, []);

  // Animate in/out
  useEffect(() => {
    if (!visible) return;
    const raf = requestAnimationFrame(() => {
      setMounted(true);
      opacity.setValue(0);
      translateY.setValue(400);
      Animated.parallel([
        Animated.timing(opacity, { toValue: 1, duration: 200, useNativeDriver: true }),
        Animated.timing(translateY, { toValue: 0, duration: 260, useNativeDriver: true }),
      ]).start();
    });
    return () => cancelAnimationFrame(raf);
  }, [visible, opacity, translateY]);

  useEffect(() => {
    if (visible || !mounted) return;
    const raf = requestAnimationFrame(() => {
      Animated.parallel([
        Animated.timing(opacity, { toValue: 0, duration: 160, useNativeDriver: true }),
        Animated.timing(translateY, { toValue: 400, duration: 180, useNativeDriver: true }),
      ]).start(() => setMounted(false));
    });
    return () => cancelAnimationFrame(raf);
  }, [visible, mounted, opacity, translateY]);

  // Load data whenever the sheet opens for a scene
  const loadData = useCallback(async () => {
    if (!sceneId || !scriptId) return;
    try {
      const [locs, prps, meta] = await Promise.all([
        getLocations(db, scriptId),
        getProps(db, scriptId),
        getSceneMetadata(db, sceneId, scriptId),
      ]);
      if (!mountedRef.current) return;
      setLocations(locs);
      setAllProps(prps);
      setLocationId(meta.locationId);
      setPropIds(meta.propIds);
      setNotes(meta.notes);
    } catch (_e) {
      Alert.alert('Could not load scene details', 'Please try again.', [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Retry', onPress: () => setRetryKey((k) => k + 1) },
      ]);
    }
  }, [db, sceneId, scriptId]);

  useEffect(() => {
    // setState runs after the awaited DB reads inside loadData, not
    // synchronously during render; the compiler lint cannot see through it.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (visible && sceneId) loadData();
  }, [visible, sceneId, loadData, retryKey]);

  // Handlers
  const handleTempLocationSelect = (id) => {
    setTempLocationId(id);
  };

  const handleApplyLocation = async () => {
    setLocationId(tempLocationId);
    setPickerVisible(false);
    await setSceneLocation(db, sceneId, scriptId, tempLocationId);
    await loadData(); // refresh list in case a new item was just created
  };

  const handlePickerClose = () => {
    setPickerVisible(false);
    setTempLocationId(null); // Reset temp selection
  };

  const handleSetLocation = async (id) => {
    // For backward compatibility when called from other parts
    setLocationId(id);
    await setSceneLocation(db, sceneId, scriptId, id);
    await loadData();
  };

  const handleToggleProp = async (id) => {
    const next = propIds.includes(id)
      ? propIds.filter((p) => p !== id)
      : [...propIds, id];
    setPropIds(next);
    await setSceneProps(db, sceneId, scriptId, next);
  };

  const handleSetPropStatus = async (id, status) => {
    setAllProps((prev) => prev.map((p) => (p.id === id ? { ...p, status } : p)));
    try {
      await setPropStatus(db, id, status);
    } catch (_e) {
      Alert.alert('Could not update prop status', 'Please try again.');
      loadData();
    }
  };

  const handleCreated = async (type, newId) => {
    await loadData();
    if (type === 'location') {
      setTempLocationId(newId);
      await handleSetLocation(newId);
    } else {
      const next = [...propIds, newId];
      setPropIds(next);
      await setSceneProps(db, sceneId, scriptId, next);
    }
  };

  const handleNotesChange = (text) => {
    setNotes(text);
  };

  const handleNotesBlur = async () => {
    await setSceneNotes(db, sceneId, scriptId, notes);
  };

  const selectedLocation = locations.find((l) => l.id === locationId);
  const selectedProps = allProps.filter((p) => propIds.includes(p.id));

  if (!mounted) return null;

  const headingLabel = sceneHeading?.trim()
    ? `Scene ${sceneNum} — ${sceneHeading}`
    : sceneNum != null ? `Scene ${sceneNum}` : 'Scene Breakdown';

  return (
    <Modal
      visible
      transparent
      animationType="none"
      onRequestClose={onClose}
      statusBarTranslucent
      navigationBarTranslucent
    >
      {/* Backdrop */}
      <Animated.View style={[s.backdrop, { opacity }]}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} />
      </Animated.View>

      {/* Sheet */}
      <Animated.View style={[s.sheet, { opacity, transform: [{ translateY }], paddingBottom: Math.max(insets.bottom, spacing.xl) }]}>
        {/* Handle bar */}
        <View style={s.handle} />

        {/* Header */}
        <View style={s.header}>
          <View style={s.headerLeft}>
            <Text style={s.headerLabel}>Scene Breakdown</Text>
            <Text style={s.headerHeading} numberOfLines={2}>{headingLabel}</Text>
          </View>
          <Pressable onPress={onClose} hitSlop={10} style={s.closeBtn} accessibilityRole="button" accessibilityLabel="Close">
            <Ionicons name="close" size={20} color={colors.ink} />
          </Pressable>
        </View>

        <KeyboardScrollView
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
          contentContainerStyle={s.body}
        >
          {/* ── Location ── */}
          <SectionHeader icon="location-outline" label="Location" />
          <Pressable
            onPress={() => { setPickerMode('location'); setPickerVisible(true); }}
            style={({ pressed }) => [s.locationRow, pressed && s.rowPressed]}
            accessibilityRole="button"
            accessibilityLabel="Set location"
          >
            {selectedLocation ? (
              <View style={s.locationFill}>
                <Text style={s.locationName} numberOfLines={1}>
                  {selectedLocation.name}
                </Text>
                {(selectedLocation.intExt || selectedLocation.dayNight) ? (
                  <Text style={s.locationMeta}>
                    {[selectedLocation.intExt, selectedLocation.dayNight].filter(Boolean).join(' · ')}
                  </Text>
                ) : null}
              </View>
            ) : (
              <Text style={s.placeholder}>Tap to set location…</Text>
            )}
            <View style={s.locationActions}>
              {selectedLocation ? (
                <Pressable
                  onPress={() => handleSetLocation(null)}
                  hitSlop={10}
                  style={s.clearBtn}
                  accessibilityRole="button"
                  accessibilityLabel="Remove location"
                >
                  <Ionicons name="close-circle" size={18} color={colors.inkFaint} />
                </Pressable>
              ) : null}
              <Ionicons name="chevron-forward" size={16} color={colors.inkFaint} />
            </View>
          </Pressable>

          {/* ── Props ── */}
          <SectionHeader
            icon="cube-outline"
            label="Props"
            action="+ Add"
            onAction={() => { setPickerMode('props'); setPickerVisible(true); }}
          />
          {selectedProps.length === 0 ? (
            <Pressable
              onPress={() => { setPickerMode('props'); setPickerVisible(true); }}
              style={({ pressed }) => [s.emptyRow, pressed && s.rowPressed]}
              accessibilityRole="button"
            >
              <Text style={s.placeholder}>Tap to add props…</Text>
            </Pressable>
          ) : (
            <View style={s.chipsWrap}>
              {selectedProps.map((p) => (
                <Pressable
                  key={p.id}
                  onPress={() => handleToggleProp(p.id)}
                  style={s.chip}
                  accessibilityRole="button"
                  accessibilityLabel={`Remove ${p.name}`}
                >
                  <Text style={s.chipText} numberOfLines={1}>{p.name}</Text>
                  <Ionicons name="close" size={13} color={colors.accentDeep} />
                </Pressable>
              ))}
              <Pressable
                onPress={() => { setPickerMode('props'); setPickerVisible(true); }}
                style={({ pressed }) => [s.addChip, pressed && s.rowPressed]}
                accessibilityRole="button"
                accessibilityLabel="Add prop"
              >
                <Ionicons name="add" size={14} color={colors.accent} />
                <Text style={s.addChipText}>Add</Text>
              </Pressable>
            </View>
          )}

          {/* ── Characters ── */}
          <SectionHeader icon="people-outline" label="Characters" />
          {characters && characters.length > 0 ? (
            <View style={s.chipsWrap}>
              {characters.map((name) => (
                <View key={name} style={s.charChip}>
                  <Text style={s.charChipText} numberOfLines={1}>{name}</Text>
                </View>
              ))}
            </View>
          ) : (
            <View style={s.emptyRow}>
              <Text style={s.placeholder}>No characters in this scene yet.</Text>
            </View>
          )}

          {/* ── Notes ── */}
          <SectionHeader icon="document-text-outline" label="Notes" />
          <TextInput
            style={s.notesInput}
            value={notes}
            onChangeText={handleNotesChange}
            onBlur={handleNotesBlur}
            placeholder="Director notes, reminders, ideas…"
            placeholderTextColor={colors.inkFaint}
            multiline
            textAlignVertical="top"
          />
        </KeyboardScrollView>
      </Animated.View>

      {/* Sub-picker */}
      <PickerSheet
        visible={pickerVisible}
        mode={pickerMode}
        locations={locations}
        allProps={allProps}
        selectedLocationId={locationId}
        tempLocationId={tempLocationId}
        selectedPropIds={propIds}
        scriptId={scriptId}
        db={db}
        onSelectLocation={handleSetLocation}
        onTempLocationSelect={handleTempLocationSelect}
        onApplyLocation={handleApplyLocation}
        onToggleProp={handleToggleProp}
        onSetPropStatus={handleSetPropStatus}
        onClose={handlePickerClose}
        onCreated={handleCreated}
      />
    </Modal>
  );
}

// ---------------------------------------------------------------------------
// Section header helper
// ---------------------------------------------------------------------------

function SectionHeader({ icon, label, action, onAction }) {
  const { colors } = useTheme();
  const s = useSheetStyles();
  return (
    <View style={s.sectionHeader}>
      <Ionicons name={icon} size={14} color={colors.inkMuted} />
      <Text style={s.sectionLabel}>{label}</Text>
      {action ? (
        <Pressable onPress={onAction} hitSlop={8} style={s.sectionAction} accessibilityRole="button">
          <Text style={s.sectionActionText}>{action}</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

// ---------------------------------------------------------------------------
// Picker bottom sheet (location or props list + quick create)
// ---------------------------------------------------------------------------

function PickerSheet({
  visible,
  mode,
  locations,
  allProps,
  selectedLocationId,
  tempLocationId,
  selectedPropIds,
  scriptId,
  db,
  onSelectLocation,
  onTempLocationSelect,
  onApplyLocation,
  onToggleProp,
  onSetPropStatus,
  onClose,
  onCreated,
}) {
  const { colors } = useTheme();
  const p = usePickerStyles();
  const insets = useSafeAreaInsets();
  const [mounted, setMounted] = useState(false);
  const [opacity] = useState(() => new Animated.Value(0));
  const [translateY] = useState(() => new Animated.Value(320));
  const [newName, setNewName] = useState('');
  const [newStatus, setNewStatus] = useState(DEFAULT_PROP_STATUS);
  const [adding, setAdding] = useState(false);

  useEffect(() => {
    if (!visible) return;
    /* eslint-disable react-hooks/set-state-in-effect */
    setNewName('');
    setNewStatus(DEFAULT_PROP_STATUS);
    setAdding(false);
    /* eslint-enable react-hooks/set-state-in-effect */
    // Initialize tempLocationId with current selection when opening location picker
    if (mode === 'location') {
      onTempLocationSelect?.(selectedLocationId ?? null);
    }
    const raf = requestAnimationFrame(() => {
      setMounted(true);
      opacity.setValue(0);
      translateY.setValue(320);
      Animated.parallel([
        Animated.timing(opacity, { toValue: 1, duration: 180, useNativeDriver: true }),
        Animated.timing(translateY, { toValue: 0, duration: 220, useNativeDriver: true }),
      ]).start();
    });
    return () => cancelAnimationFrame(raf);
    // onTempLocationSelect is intentionally omitted: it is called only when the
    // picker opens and re-running this effect on its identity would reset the
    // open form.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible, opacity, translateY, mode, selectedLocationId]);

  useEffect(() => {
    if (visible || !mounted) return;
    const raf = requestAnimationFrame(() => {
      Animated.parallel([
        Animated.timing(opacity, { toValue: 0, duration: 140, useNativeDriver: true }),
        Animated.timing(translateY, { toValue: 320, duration: 160, useNativeDriver: true }),
      ]).start(() => setMounted(false));
    });
    return () => cancelAnimationFrame(raf);
  }, [visible, mounted, opacity, translateY]);

  if (!mounted) return null;

  const isLoc = mode === 'location';
  const list = isLoc ? locations : allProps;

  const handleCreate = async () => {
    const n = newName.trim();
    if (!n || adding) return;
    setAdding(true);
    try {
      let created;
      if (isLoc) {
        created = await createLocation(db, scriptId, { name: n });
      } else {
        created = await createProp(db, scriptId, { name: n, status: newStatus });
      }
      setNewName('');
      onCreated?.(isLoc ? 'location' : 'prop', created.id);
    } catch (_e) {
      Alert.alert(
        isLoc ? 'Could not add location' : 'Could not add prop',
        'Please try again.'
      );
    }
    setAdding(false);
  };

  return (
    <Modal visible transparent animationType="none" onRequestClose={onClose} statusBarTranslucent navigationBarTranslucent>
      <Animated.View style={[p.backdrop, { opacity }]}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} />
      </Animated.View>
      <Animated.View style={[p.sheet, { opacity, transform: [{ translateY }], paddingBottom: Math.max(insets.bottom, spacing.xl) }]}>
        <View style={p.header}>
          <Text style={p.title}>{isLoc ? 'Set Location' : 'Add Props'}</Text>
          <Pressable onPress={onClose} hitSlop={10} style={p.closeBtn}>
            <Ionicons name="close" size={20} color={colors.ink} />
          </Pressable>
        </View>

        <ScrollView
          style={p.list}
          contentContainerStyle={{ paddingBottom: spacing.sm }}
          keyboardShouldPersistTaps="handled"
        >
          {isLoc && (
            <Pressable
              onPress={() => onTempLocationSelect(null)}
              style={[p.item, tempLocationId === null && p.itemChecked]}
            >
              <Text style={p.itemText}>None</Text>
              {tempLocationId === null && <Ionicons name="checkmark" size={16} color={colors.accent} />}
            </Pressable>
          )}
          {list.length === 0 && (
            <Text style={p.emptyText}>
              {isLoc ? 'No locations yet — create one below.' : 'No props yet — create one below.'}
            </Text>
          )}
          {list.map((item) => {
            const checked = isLoc ? tempLocationId === item.id : selectedPropIds.includes(item.id);
            const label = isLoc
              ? [item.intExt, item.name, item.dayNight].filter(Boolean).join(' · ')
              : item.name;
            if (isLoc) {
              return (
                <Pressable
                  key={item.id}
                  onPress={() => onTempLocationSelect(item.id)}
                  style={[p.item, checked && p.itemChecked]}
                  accessibilityRole="button"
                >
                  <Text style={p.itemText} numberOfLines={1}>{label}</Text>
                  {checked && <Ionicons name="checkmark" size={16} color={colors.accent} />}
                </Pressable>
              );
            }
            return (
              <View key={item.id} style={[p.item, p.itemRow, checked && p.itemChecked]}>
                <Pressable
                  onPress={() => onToggleProp(item.id)}
                  style={p.itemMain}
                  accessibilityRole="checkbox"
                  accessibilityState={{ checked }}
                  accessibilityLabel={`Use ${item.name} in this scene`}
                >
                  <Text style={p.itemText} numberOfLines={1}>{label}</Text>
                </Pressable>
                <PropStatusPill
                  status={item.status}
                  onPress={() => onSetPropStatus?.(item.id, nextPropStatus(item.status))}
                  accessibilityLabel={`Status of ${item.name}`}
                />
                <View style={p.checkSlot}>
                  {checked && <Ionicons name="checkmark" size={16} color={colors.accent} />}
                </View>
              </View>
            );
          })}
        </ScrollView>

        {!isLoc ? (
          <View style={p.statusRow}>
            <Text style={p.statusRowLabel}>New prop status</Text>
            <View style={p.segmentRow}>
              {PROP_STATUSES.map((st) => {
                const sel = newStatus === st;
                return (
                  <Pressable
                    key={st}
                    onPress={() => setNewStatus(st)}
                    style={[p.segment, sel && p.segmentSelected]}
                    accessibilityRole="button"
                    accessibilityState={{ selected: sel }}
                  >
                    <Text style={[p.segmentText, sel && p.segmentTextSelected]}>
                      {PROP_STATUS_LABELS[st]}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </View>
        ) : null}

        {/* Done button for location selection */}
        {isLoc ? (
          <View style={p.doneRow}>
            <Pressable
              onPress={onClose}
              style={[p.doneBtn, p.doneBtnSecondary]}
              accessibilityRole="button"
              accessibilityLabel="Cancel"
            >
              <Text style={p.doneBtnText}>Cancel</Text>
            </Pressable>
            <Pressable
              onPress={() => {
                onApplyLocation();
              }}
              style={[p.doneBtn, p.doneBtnPrimary]}
              accessibilityRole="button"
              accessibilityLabel="Done"
            >
              <Text style={[p.doneBtnText, p.doneBtnTextPrimary]}>Done</Text>
            </Pressable>
          </View>
        ) : null}

        {/* The create row is pinned below the scroll area, so it needs its own
            keyboard avoidance to stay above the keyboard. */}
        <KeyboardAvoidingView behavior="padding" automaticOffset style={p.createKeyboardArea}>
          <View style={p.createRow}>
            <TextInput
              style={p.createInput}
              value={newName}
              onChangeText={setNewName}
              placeholder={isLoc ? 'New location name…' : 'New prop name…'}
              placeholderTextColor={colors.inkFaint}
              returnKeyType="done"
              onSubmitEditing={handleCreate}
            />
            <Pressable
              onPress={handleCreate}
              disabled={!newName.trim() || adding}
              style={[p.createBtn, (!newName.trim() || adding) && p.createBtnOff]}
              accessibilityRole="button"
              accessibilityLabel="Create"
            >
              <Ionicons name="add" size={20} color={colors.surface} />
            </Pressable>
          </View>
        </KeyboardAvoidingView>
      </Animated.View>
    </Modal>
  );
}

// ---------------------------------------------------------------------------
// Styles — sheet
// ---------------------------------------------------------------------------

function useSheetStyles() {
  return useThemedStyles((c) => ({
    backdrop: {
      ...StyleSheet.absoluteFillObject,
      backgroundColor: c.scrim,
    },
    sheet: {
      position: 'absolute',
      left: 0,
      right: 0,
      bottom: 0,
      backgroundColor: c.surface,
      borderTopLeftRadius: radius.lg + 2,
      borderTopRightRadius: radius.lg + 2,
      maxHeight: '88%',
      paddingBottom: spacing.xl,
    },
    handle: {
      width: 36,
      height: 4,
      borderRadius: 2,
      backgroundColor: c.lineStrong,
      alignSelf: 'center',
      marginTop: spacing.sm,
      marginBottom: spacing.sm,
    },
    header: {
      flexDirection: 'row',
      alignItems: 'flex-start',
      paddingHorizontal: spacing.lg,
      paddingBottom: spacing.sm,
      borderBottomWidth: StyleSheet.hairlineWidth,
      borderBottomColor: c.line,
      marginBottom: spacing.sm,
    },
    headerLeft: { flex: 1 },
    headerLabel: {
      fontSize: 11,
      fontWeight: '700',
      color: c.accent,
      textTransform: 'uppercase',
      letterSpacing: 0.8,
      marginBottom: 2,
    },
    headerHeading: {
      fontSize: 15,
      fontWeight: '600',
      color: c.ink,
      lineHeight: 20,
    },
    closeBtn: {
      width: 32,
      height: 32,
      borderRadius: radius.pill,
      backgroundColor: c.surfaceMuted,
      alignItems: 'center',
      justifyContent: 'center',
      marginLeft: spacing.sm,
      marginTop: 2,
    },
    body: {
      paddingHorizontal: spacing.lg,
      paddingBottom: spacing.md,
    },
    sectionHeader: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.xs,
      marginTop: spacing.lg,
      marginBottom: spacing.sm,
    },
    sectionLabel: {
      flex: 1,
      fontSize: 11,
      fontWeight: '700',
      color: c.inkMuted,
      textTransform: 'uppercase',
      letterSpacing: 0.6,
    },
    sectionAction: {
      paddingHorizontal: spacing.sm,
      paddingVertical: 3,
      backgroundColor: c.accentSoft,
      borderRadius: radius.pill,
    },
    sectionActionText: {
      fontSize: 12,
      fontWeight: '700',
      color: c.accent,
    },
    locationRow: {
      flexDirection: 'row',
      alignItems: 'center',
      backgroundColor: c.surfaceMuted,
      borderRadius: radius.md,
      paddingHorizontal: spacing.md,
      paddingVertical: spacing.sm + 2,
      gap: spacing.sm,
    },
    locationFill: { flex: 1 },
    locationName: { fontSize: 14, fontWeight: '600', color: c.ink },
    locationMeta: { fontSize: 12, color: c.inkMuted, marginTop: 1 },
    locationActions: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
    clearBtn: { padding: 2 },
    emptyRow: {
      backgroundColor: c.surfaceMuted,
      borderRadius: radius.md,
      paddingHorizontal: spacing.md,
      paddingVertical: spacing.sm + 2,
    },
    rowPressed: { opacity: 0.7 },
    placeholder: { fontSize: 13, color: c.inkFaint },
    chipsWrap: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: spacing.sm,
    },
    chip: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
      backgroundColor: c.accentSoft,
      borderRadius: radius.pill,
      paddingHorizontal: spacing.sm + 2,
      paddingVertical: 6,
    },
    chipText: {
      fontSize: 13,
      color: c.accentDeep,
      fontWeight: '600',
      maxWidth: 120,
    },
    addChip: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 3,
      backgroundColor: c.surfaceMuted,
      borderRadius: radius.pill,
      paddingHorizontal: spacing.sm,
      paddingVertical: 6,
    },
    addChipText: { fontSize: 13, color: c.accent, fontWeight: '600' },
    charChip: {
      backgroundColor: c.surfaceMuted,
      borderRadius: radius.pill,
      paddingHorizontal: spacing.sm + 2,
      paddingVertical: 6,
    },
    charChipText: {
      fontSize: 12,
      fontWeight: '700',
      color: c.inkMuted,
      textTransform: 'uppercase',
      letterSpacing: 0.3,
    },
    notesInput: {
      backgroundColor: c.surfaceMuted,
      borderRadius: radius.md,
      paddingHorizontal: spacing.md,
      paddingVertical: spacing.sm + 2,
      fontSize: 14,
      color: c.ink,
      minHeight: 80,
      lineHeight: 20,
    },
  }));
}

// ---------------------------------------------------------------------------
// Styles — picker
// ---------------------------------------------------------------------------

function usePickerStyles() {
  return useThemedStyles((c) => ({
  backdrop: { ...StyleSheet.absoluteFillObject, backgroundColor: c.scrim },
  sheet: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: c.surface,
    borderTopLeftRadius: radius.lg,
    borderTopRightRadius: radius.lg,
    paddingTop: spacing.lg,
    paddingHorizontal: spacing.lg,
    paddingBottom: spacing.xl,
    maxHeight: '75%',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: spacing.sm,
  },
  title: { fontSize: 16, fontWeight: '700', color: c.ink },
  closeBtn: {
    width: 30,
    height: 30,
    borderRadius: radius.pill,
    backgroundColor: c.surfaceMuted,
    alignItems: 'center',
    justifyContent: 'center',
  },
  list: { maxHeight: 220 },
  item: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: spacing.sm + 2,
    paddingHorizontal: spacing.xs,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: c.line,
  },
  itemChecked: {
    backgroundColor: c.accentSoft,
    borderRadius: radius.sm,
    paddingHorizontal: spacing.sm,
  },
  itemRow: { paddingRight: spacing.xs },
  itemMain: { flex: 1, paddingRight: spacing.sm },
  checkSlot: { width: 18, alignItems: 'center' },
  statusRow: {
    marginTop: spacing.md,
    paddingTop: spacing.md,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: c.line,
  },
  statusRowLabel: {
    fontSize: 11,
    fontWeight: '700',
    color: c.inkMuted,
    textTransform: 'uppercase',
    letterSpacing: 0.6,
    marginBottom: 6,
  },
  segmentRow: { flexDirection: 'row', gap: spacing.sm },
  segment: {
    flex: 1,
    alignItems: 'center',
    borderRadius: radius.md,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: c.line,
    paddingVertical: 7,
    paddingHorizontal: spacing.sm,
    backgroundColor: c.surface,
  },
  segmentSelected: { backgroundColor: c.ink, borderColor: c.ink },
  segmentText: { fontSize: 12, color: c.inkMuted },
  segmentTextSelected: { color: c.surface, fontWeight: '600' },
  itemText: { flex: 1, fontSize: 14, color: c.ink },
  emptyText: { fontSize: 13, color: c.inkMuted, paddingVertical: spacing.md },
  createKeyboardArea: {
    width: '100%',
  },
  createRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    marginTop: spacing.md,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: c.line,
    paddingTop: spacing.md,
  },
  createInput: {
    flex: 1,
    backgroundColor: c.surfaceMuted,
    borderRadius: radius.md,
    paddingHorizontal: spacing.md,
    paddingVertical: 9,
    fontSize: 14,
    color: c.ink,
  },
  createBtn: {
    width: 38,
    height: 38,
    borderRadius: radius.pill,
    backgroundColor: c.accent,
    alignItems: 'center',
    justifyContent: 'center',
  },
  createBtnOff: { opacity: 0.35 },
  doneRow: {
    flexDirection: 'row',
    gap: spacing.sm,
    marginTop: spacing.md,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: c.line,
    paddingTop: spacing.md,
  },
  doneBtn: {
    flex: 1,
    borderRadius: radius.pill,
    paddingVertical: 14,
    alignItems: 'center',
  },
  doneBtnSecondary: {
    backgroundColor: c.surfaceMuted,
  },
  doneBtnPrimary: {
    backgroundColor: c.accent,
  },
  doneBtnDisabled: {
    opacity: 0.4,
  },
  doneBtnText: {
    fontSize: 15,
    fontWeight: '600',
    color: c.ink,
  },
  doneBtnTextPrimary: {
    color: c.surface,
  },
  }));
}
