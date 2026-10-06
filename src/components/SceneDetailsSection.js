// SceneDetailsSection — collapsible card shown below the Characters section
// in the editor (scene-only mode). Matches the CharactersSection card style
// exactly. Location and props are edited via centered modal popups.
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Animated,
  Easing,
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
import { PropStatusPill } from './PropStatusPill';
import { getLocations, createLocation } from '../db/locations';
import { getProps, createProp, setPropStatus } from '../db/props';
import { getSceneMetadata, setSceneLocation, setSceneProps, setSceneNotes } from '../db/sceneMetadata';
import {
  PROP_STATUSES,
  PROP_STATUS_LABELS,
  DEFAULT_PROP_STATUS,
  nextPropStatus,
} from '../models/props';
import { radius, spacing, shadow } from '../theme/colors';
import { KeyboardAvoidingView } from 'react-native-keyboard-controller';
import { useTheme, useThemedStyles } from '../theme/ThemeProvider';

const OPEN_HEIGHT = 400;

export function SceneDetailsSection({ sceneId, scriptId, characters, expanded = false, onToggle }) {
  const { colors } = useTheme();
  const styles = useStyles();
  const db = useSQLiteContext();
  const toggle = onToggle ?? (() => {});

  const [progress] = useState(() => new Animated.Value(expanded ? 1 : 0));

  useEffect(() => {
    Animated.timing(progress, {
      toValue: expanded ? 1 : 0,
      duration: 300,
      easing: expanded ? Easing.out(Easing.cubic) : Easing.in(Easing.cubic),
      useNativeDriver: false,
    }).start();
  }, [expanded, progress]);

  // Data
  const [locations, setLocations] = useState([]);
  const [allProps, setAllProps] = useState([]);
  const [locationId, setLocationId] = useState(null);
  const [propIds, setPropIds] = useState([]);
  const [notes, setNotes] = useState('');
  const mounted = useRef(true);

  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; };
  }, []);

  const loadData = useCallback(async () => {
    if (!sceneId || !scriptId) return;
    try {
      const [locs, prps, meta] = await Promise.all([
        getLocations(db, scriptId),
        getProps(db, scriptId),
        getSceneMetadata(db, sceneId, scriptId),
      ]);
      if (!mounted.current) return;
      setLocations(locs);
      setAllProps(prps);
      setLocationId(meta.locationId);
      setPropIds(meta.propIds);
      setNotes(meta.notes);
    } catch (_e) {}
  }, [db, sceneId, scriptId]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  // Popup state
  const [locationPopupVisible, setLocationPopupVisible] = useState(false);
  const [propsPopupVisible, setPropsPopupVisible] = useState(false);
  const [notesPopupVisible, setNotesPopupVisible] = useState(false);

  const selectedLocation = locations.find((l) => l.id === locationId);
  const selectedProps = allProps.filter((p) => propIds.includes(p.id));

  const handleSetLocation = async (id) => {
    setLocationId(id);
    setLocationPopupVisible(false);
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
      loadData();
    }
  };

  const handleSaveNotes = async (text) => {
    setNotes(text);
    setNotesPopupVisible(false);
    await setSceneNotes(db, sceneId, scriptId, text);
  };

  const handleCreatedLocation = async (newId) => {
    await loadData();
    await handleSetLocation(newId);
  };

  const handleCreatedProp = async (newId) => {
    await loadData();
    const next = [...propIds, newId];
    setPropIds(next);
    await setSceneProps(db, sceneId, scriptId, next);
  };

  if (!sceneId) return null;

  return (
    <View style={styles.card}>
      {/* Header — same pattern as CharactersSection */}
      <Pressable
        onPress={toggle}
        style={({ pressed }) => [styles.header, pressed && styles.headerPressed]}
        accessibilityRole="button"
        accessibilityLabel="Toggle scene breakdown"
      >
        <Text style={styles.title}>Scene Breakdown</Text>
        <Text style={styles.arrow}>{expanded ? '↑' : '↓'}</Text>
      </Pressable>

      {/* Animated body */}
      <Animated.View
        style={[
          styles.body,
          {
            maxHeight: progress.interpolate({ inputRange: [0, 1], outputRange: [0, OPEN_HEIGHT] }),
            opacity: progress.interpolate({ inputRange: [0, 1], outputRange: [0, 1] }),
            transform: [{ translateY: progress.interpolate({ inputRange: [0, 1], outputRange: [-8, 0] }) }],
          },
        ]}
      >
        <View style={styles.inner}>

          {/* Location row */}
          <View style={styles.row}>
            <View style={styles.rowLeft}>
              <Ionicons name="location-outline" size={14} color={colors.inkMuted} />
              <Text style={styles.rowLabel}>Location</Text>
            </View>
            <Pressable
              onPress={() => setLocationPopupVisible(true)}
              style={({ pressed }) => [styles.rowValue, pressed && styles.rowValuePressed]}
              accessibilityRole="button"
              accessibilityLabel="Edit location"
            >
              <Text
                style={[styles.rowValueText, !selectedLocation && styles.rowValueEmpty]}
                numberOfLines={1}
              >
                {selectedLocation
                  ? [selectedLocation.intExt, selectedLocation.name, selectedLocation.dayNight].filter(Boolean).join(' · ')
                  : 'Not set'}
              </Text>
              <Ionicons name="pencil" size={13} color={colors.inkFaint} />
            </Pressable>
          </View>

          {/* Props row */}
          <View style={[styles.row, styles.rowBorder]}>
            <View style={styles.rowLeft}>
              <Ionicons name="cube-outline" size={14} color={colors.inkMuted} />
              <Text style={styles.rowLabel}>Props</Text>
            </View>
            <Pressable
              onPress={() => setPropsPopupVisible(true)}
              style={({ pressed }) => [styles.rowValue, pressed && styles.rowValuePressed]}
              accessibilityRole="button"
              accessibilityLabel="Edit props"
            >
              <Text
                style={[styles.rowValueText, selectedProps.length === 0 && styles.rowValueEmpty]}
                numberOfLines={1}
              >
                {selectedProps.length === 0
                  ? 'None'
                  : selectedProps.map((p) => p.name).join(', ')}
              </Text>
              <Ionicons name="pencil" size={13} color={colors.inkFaint} />
            </Pressable>
          </View>

          {/* Notes row */}
          <View style={[styles.row, styles.rowBorder, styles.rowTop]}>
            <View style={styles.rowLeft}>
              <Ionicons name="document-text-outline" size={14} color={colors.inkMuted} />
              <Text style={styles.rowLabel}>Notes</Text>
            </View>
            <Pressable
              onPress={() => setNotesPopupVisible(true)}
              style={({ pressed }) => [styles.rowValue, styles.rowValueMulti, pressed && styles.rowValuePressed]}
              accessibilityRole="button"
              accessibilityLabel="Edit notes"
            >
              <Text
                style={[styles.rowValueText, !notes && styles.rowValueEmpty]}
              >
                {notes || 'Add note…'}
              </Text>
              <Ionicons name="pencil" size={13} color={colors.inkFaint} style={styles.pencilTop} />
            </Pressable>
          </View>

        </View>
      </Animated.View>

      {/* Location popup */}
      <LocationPopup
        visible={locationPopupVisible}
        locations={locations}
        selectedId={locationId}
        scriptId={scriptId}
        db={db}
        onSelect={handleSetLocation}
        onCreated={handleCreatedLocation}
        onClose={() => setLocationPopupVisible(false)}
      />

      {/* Props popup */}
      <PropsPopup
        visible={propsPopupVisible}
        allProps={allProps}
        selectedIds={propIds}
        scriptId={scriptId}
        db={db}
        onToggle={handleToggleProp}
        onSetPropStatus={handleSetPropStatus}
        onCreated={handleCreatedProp}
        onClose={() => setPropsPopupVisible(false)}
      />

      {/* Notes popup */}
      <NotesPopup
        visible={notesPopupVisible}
        initial={notes}
        onSave={handleSaveNotes}
        onClose={() => setNotesPopupVisible(false)}
      />
    </View>
  );
}

// ---------------------------------------------------------------------------
// Location popup — centered modal, same style as CharacterRenameDialog
// ---------------------------------------------------------------------------

function LocationPopup({ visible, locations, selectedId, scriptId, db, onSelect, onCreated, onClose }) {
  const { colors } = useTheme();
  const styles = useStyles();
  const [fade] = useState(() => new Animated.Value(0));
  const [scale] = useState(() => new Animated.Value(0.92));
  const [newName, setNewName] = useState('');
  const [adding, setAdding] = useState(false);

  useEffect(() => {
    if (!visible) return;
    setNewName('');
    fade.setValue(0);
    scale.setValue(0.92);
    Animated.parallel([
      Animated.timing(fade, { toValue: 1, duration: 180, useNativeDriver: true }),
      Animated.timing(scale, { toValue: 1, duration: 220, useNativeDriver: true }),
    ]).start();
  }, [visible, fade, scale]);

  const handleCreate = async () => {
    const n = newName.trim();
    if (!n || adding) return;
    setAdding(true);
    try {
      const created = await createLocation(db, scriptId, { name: n });
      setNewName('');
      onCreated?.(created.id);
    } catch (_e) {}
    setAdding(false);
  };

  return (
    <Modal visible={visible} transparent animationType="none" onRequestClose={onClose} statusBarTranslucent>
      {/* Keeps the centred card inside the space the keyboard leaves free. */}
      <KeyboardAvoidingView behavior="padding" automaticOffset style={styles.popupKeyboardArea}>
        <Animated.View style={[styles.popupBackdrop, { opacity: fade }]}>
          <Pressable style={StyleSheet.absoluteFill} onPress={onClose} />
          <Animated.View style={[styles.popupCard, { transform: [{ scale }] }]}>
            <View style={styles.popupIconWrap}>
              <Ionicons name="location-outline" size={24} color={colors.accent} />
            </View>
            <Text style={styles.popupTitle}>Set Location</Text>

            <ScrollView style={styles.popupList} contentContainerStyle={{ paddingBottom: spacing.sm }} nestedScrollEnabled>
              <Pressable
                onPress={() => onSelect(null)}
                style={[styles.popupItem, selectedId == null && styles.popupItemSelected]}
              >
                <Text style={styles.popupItemText}>None</Text>
                {selectedId == null && <Ionicons name="checkmark" size={16} color={colors.accent} />}
              </Pressable>
              {locations.map((loc) => {
                const checked = selectedId === loc.id;
                const label = [loc.intExt, loc.name, loc.dayNight].filter(Boolean).join(' · ');
                return (
                  <Pressable
                    key={loc.id}
                    onPress={() => onSelect(loc.id)}
                    style={[styles.popupItem, checked && styles.popupItemSelected]}
                    accessibilityRole="button"
                  >
                    <Text style={styles.popupItemText} numberOfLines={1}>{label}</Text>
                    {checked && <Ionicons name="checkmark" size={16} color={colors.accent} />}
                  </Pressable>
                );
              })}
            </ScrollView>

            {/* Quick create */}
            <View style={styles.popupCreateRow}>
              <TextInput
                style={styles.popupCreateInput}
                value={newName}
                onChangeText={setNewName}
                placeholder="New location name…"
                placeholderTextColor={colors.inkFaint}
                returnKeyType="done"
                onSubmitEditing={handleCreate}
              />
              <Pressable
                onPress={handleCreate}
                disabled={!newName.trim() || adding}
                style={[styles.popupCreateBtn, (!newName.trim() || adding) && styles.popupCreateBtnOff]}
                accessibilityRole="button"
              >
                <Ionicons name="add" size={18} color={colors.surface} />
              </Pressable>
            </View>

            <Pressable style={styles.popupDoneBtn} onPress={onClose} accessibilityRole="button">
              <Text style={styles.popupDoneText}>Done</Text>
            </Pressable>
          </Animated.View>
        </Animated.View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

// ---------------------------------------------------------------------------
// Props popup
// ---------------------------------------------------------------------------

function PropsPopup({ visible, allProps, selectedIds, scriptId, db, onToggle, onSetPropStatus, onCreated, onClose }) {
  const { colors } = useTheme();
  const styles = useStyles();
  const [fade] = useState(() => new Animated.Value(0));
  const [scale] = useState(() => new Animated.Value(0.92));
  const [newName, setNewName] = useState('');
  const [newStatus, setNewStatus] = useState(DEFAULT_PROP_STATUS);
  const [adding, setAdding] = useState(false);

  useEffect(() => {
    if (!visible) return;
    setNewName('');
    setNewStatus(DEFAULT_PROP_STATUS);
    fade.setValue(0);
    scale.setValue(0.92);
    Animated.parallel([
      Animated.timing(fade, { toValue: 1, duration: 180, useNativeDriver: true }),
      Animated.timing(scale, { toValue: 1, duration: 220, useNativeDriver: true }),
    ]).start();
  }, [visible, fade, scale]);

  const handleCreate = async () => {
    const n = newName.trim();
    if (!n || adding) return;
    setAdding(true);
    try {
      const created = await createProp(db, scriptId, { name: n, status: newStatus });
      setNewName('');
      onCreated?.(created.id);
    } catch (_e) {}
    setAdding(false);
  };

  return (
    <Modal visible={visible} transparent animationType="none" onRequestClose={onClose} statusBarTranslucent>
      {/* Keeps the centred card inside the space the keyboard leaves free. */}
      <KeyboardAvoidingView behavior="padding" automaticOffset style={styles.popupKeyboardArea}>
        <Animated.View style={[styles.popupBackdrop, { opacity: fade }]}>
          <Pressable style={StyleSheet.absoluteFill} onPress={onClose} />
          <Animated.View style={[styles.popupCard, { transform: [{ scale }] }]}>
            <View style={styles.popupIconWrap}>
              <Ionicons name="cube-outline" size={24} color={colors.accent} />
            </View>
            <Text style={styles.popupTitle}>Props</Text>

            <ScrollView style={styles.popupList} contentContainerStyle={{ paddingBottom: spacing.sm }} nestedScrollEnabled>
              {allProps.length === 0 && (
                <Text style={styles.popupEmpty}>No props yet — create one below.</Text>
              )}
              {allProps.map((prop) => {
                const checked = selectedIds.includes(prop.id);
                return (
                  <View key={prop.id} style={[styles.popupItem, styles.popupItemRow, checked && styles.popupItemSelected]}>
                    <Pressable
                      onPress={() => onToggle(prop.id)}
                      style={styles.popupItemMain}
                      accessibilityRole="checkbox"
                      accessibilityState={{ checked }}
                      accessibilityLabel={`Use ${prop.name} in this scene`}
                    >
                      <Text style={styles.popupItemText} numberOfLines={1}>{prop.name}</Text>
                    </Pressable>
                    <PropStatusPill
                      status={prop.status}
                      onPress={() => onSetPropStatus?.(prop.id, nextPropStatus(prop.status))}
                      accessibilityLabel={`Status of ${prop.name}`}
                    />
                    <View style={styles.popupCheckSlot}>
                      {checked && <Ionicons name="checkmark" size={16} color={colors.accent} />}
                    </View>
                  </View>
                );
              })}
            </ScrollView>

            {/* Status for the prop about to be created */}
            <View style={styles.statusBlock}>
              <Text style={styles.statusBlockLabel}>New prop status</Text>
              <View style={styles.segmentRow}>
                {PROP_STATUSES.map((st) => {
                  const sel = newStatus === st;
                  return (
                    <Pressable
                      key={st}
                      onPress={() => setNewStatus(st)}
                      style={[styles.segment, sel && styles.segmentSelected]}
                      accessibilityRole="button"
                      accessibilityState={{ selected: sel }}
                    >
                      <Text style={[styles.segmentText, sel && styles.segmentTextSelected]}>
                        {PROP_STATUS_LABELS[st]}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            </View>

            {/* Quick create */}
            <View style={styles.popupCreateRow}>
              <TextInput
                style={styles.popupCreateInput}
                value={newName}
                onChangeText={setNewName}
                placeholder="New prop name…"
                placeholderTextColor={colors.inkFaint}
                returnKeyType="done"
                onSubmitEditing={handleCreate}
              />
              <Pressable
                onPress={handleCreate}
                disabled={!newName.trim() || adding}
                style={[styles.popupCreateBtn, (!newName.trim() || adding) && styles.popupCreateBtnOff]}
                accessibilityRole="button"
              >
                <Ionicons name="add" size={18} color={colors.surface} />
              </Pressable>
            </View>

            <Pressable style={styles.popupDoneBtn} onPress={onClose} accessibilityRole="button">
              <Text style={styles.popupDoneText}>Done</Text>
            </Pressable>
          </Animated.View>
        </Animated.View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

// ---------------------------------------------------------------------------
// Notes popup
// ---------------------------------------------------------------------------

function NotesPopup({ visible, initial, onSave, onClose }) {
  const { colors } = useTheme();
  const styles = useStyles();
  const [fade] = useState(() => new Animated.Value(0));
  const [scale] = useState(() => new Animated.Value(0.92));
  const [text, setText] = useState('');

  useEffect(() => {
    if (!visible) return;
    setText(initial ?? '');
    fade.setValue(0);
    scale.setValue(0.92);
    Animated.parallel([
      Animated.timing(fade, { toValue: 1, duration: 180, useNativeDriver: true }),
      Animated.timing(scale, { toValue: 1, duration: 220, useNativeDriver: true }),
    ]).start();
  }, [visible, initial, fade, scale]);

  return (
    <Modal visible={visible} transparent animationType="none" onRequestClose={onClose} statusBarTranslucent>
      {/* Keeps the centred card inside the space the keyboard leaves free. */}
      <KeyboardAvoidingView behavior="padding" automaticOffset style={styles.popupKeyboardArea}>
        <Animated.View style={[styles.popupBackdrop, { opacity: fade }]}>
          <Pressable style={StyleSheet.absoluteFill} onPress={onClose} />
          <Animated.View style={[styles.popupCard, { transform: [{ scale }] }]}>
            <View style={styles.popupIconWrap}>
              <Ionicons name="document-text-outline" size={24} color={colors.accent} />
            </View>
            <Text style={styles.popupTitle}>Scene Notes</Text>
            <TextInput
              style={styles.notesInput}
              value={text}
              onChangeText={setText}
              placeholder="Director notes, reminders, ideas…"
              placeholderTextColor={colors.inkFaint}
              multiline
              textAlignVertical="top"
              autoFocus
            />
            <View style={styles.popupActions}>
              <Pressable
                style={({ pressed }) => [styles.popupCancelBtn, pressed && styles.popupBtnPressed]}
                onPress={onClose}
                accessibilityRole="button"
              >
                <Text style={styles.popupCancelText}>Cancel</Text>
              </Pressable>
              <Pressable
                style={({ pressed }) => [styles.popupSaveBtn, pressed && styles.popupBtnPressed]}
                onPress={() => onSave(text)}
                accessibilityRole="button"
              >
                <Text style={styles.popupSaveText}>Save</Text>
              </Pressable>
            </View>
          </Animated.View>
        </Animated.View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

// ---------------------------------------------------------------------------
// Styles
// ---------------------------------------------------------------------------

function useStyles() {
  return useThemedStyles((c) => ({
    // Card - identical to CharactersSection
    card: {
      width: '100%',
      backgroundColor: c.surface,
      borderRadius: radius.lg,
      overflow: 'hidden',
      ...shadow.card,
    },
    header: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingVertical: spacing.md,
      paddingHorizontal: spacing.lg,
    },
    headerPressed: { backgroundColor: c.surfaceMuted },
    title: {
      fontSize: 14,
      fontWeight: '600',
      color: c.ink,
      textTransform: 'uppercase',
      letterSpacing: 0.5,
    },
    arrow: { fontSize: 18, lineHeight: 22, color: c.accent, fontWeight: '700' },
    body: { overflow: 'hidden' },
    inner: { paddingHorizontal: spacing.lg, paddingBottom: spacing.md },
  
    // Rows inside the card
    row: {
      flexDirection: 'row',
      alignItems: 'center',
      paddingVertical: spacing.sm + 2,
      gap: spacing.sm,
    },
    rowBorder: {
      borderTopWidth: StyleSheet.hairlineWidth,
      borderTopColor: c.line,
    },
    rowLeft: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.xs,
      width: 80,
    },
    rowLabel: {
      fontSize: 12,
      fontWeight: '600',
      color: c.inkMuted,
    },
    rowValue: {
      flex: 1,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      backgroundColor: c.surfaceMuted,
      borderRadius: radius.sm,
      paddingHorizontal: spacing.sm,
      paddingVertical: 6,
      gap: spacing.xs,
    },
    rowValueMulti: {
      alignItems: 'flex-start',
    },
    rowTop: {
      alignItems: 'flex-start',
      paddingTop: spacing.sm + 2,
    },
    rowValuePressed: { opacity: 0.7 },
    rowValueText: { flex: 1, fontSize: 13, color: c.ink, lineHeight: 18 },
    rowValueEmpty: { color: c.inkFaint },
    pencilTop: { marginTop: 2 },
  
    // Popup — same style as CharacterRenameDialog
    popupKeyboardArea: {
      flex: 1,
    },
    popupBackdrop: {
      flex: 1,
      backgroundColor: c.scrim,
      alignItems: 'center',
      justifyContent: 'center',
      padding: spacing.lg,
    },
    popupCard: {
      width: '100%',
      maxWidth: 360,
      backgroundColor: c.surface,
      borderRadius: radius.lg,
      padding: spacing.xl,
      alignItems: 'center',
      ...shadow.card,
      shadowOpacity: 0.18,
      shadowRadius: 20,
      elevation: 12,
    },
    popupIconWrap: {
      width: 48,
      height: 48,
      borderRadius: radius.pill,
      backgroundColor: c.accentSoft,
      alignItems: 'center',
      justifyContent: 'center',
      marginBottom: spacing.sm,
    },
    popupTitle: {
      fontSize: 17,
      fontWeight: '700',
      color: c.ink,
      marginBottom: spacing.md,
    },
    popupList: {
      width: '100%',
      maxHeight: 200,
    },
    popupEmpty: {
      fontSize: 13,
      color: c.inkMuted,
      paddingVertical: spacing.sm,
      textAlign: 'center',
    },
    popupItem: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingVertical: spacing.sm + 2,
      paddingHorizontal: spacing.sm,
      borderBottomWidth: StyleSheet.hairlineWidth,
      borderBottomColor: c.line,
    },
    popupItemSelected: {
      backgroundColor: c.accentSoft,
      borderRadius: radius.sm,
    },
    popupItemRow: { paddingRight: spacing.xs },
    popupItemMain: { flex: 1, paddingRight: spacing.sm },
    popupCheckSlot: { width: 18, alignItems: 'center' },
    statusBlock: {
      width: '100%',
      marginTop: spacing.md,
      paddingTop: spacing.md,
      borderTopWidth: StyleSheet.hairlineWidth,
      borderTopColor: c.line,
    },
    statusBlockLabel: {
      fontSize: 11,
      fontWeight: '700',
      color: c.inkMuted,
      textTransform: 'uppercase',
      letterSpacing: 0.6,
      marginBottom: 6,
    },
    segmentRow: { flexDirection: 'row', gap: spacing.sm, width: '100%' },
    segment: {
      flex: 1,
      alignItems: 'center',
      borderRadius: radius.md,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: c.line,
      paddingVertical: 7,
      paddingHorizontal: spacing.xs,
      backgroundColor: c.surfaceMuted,
    },
    segmentSelected: { backgroundColor: c.ink, borderColor: c.ink },
    segmentText: { fontSize: 12, color: c.inkMuted },
    segmentTextSelected: { color: c.surface, fontWeight: '600' },
    popupItemText: { flex: 1, fontSize: 14, color: c.ink },
    popupCreateRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.sm,
      marginTop: spacing.md,
      width: '100%',
      borderTopWidth: StyleSheet.hairlineWidth,
      borderTopColor: c.line,
      paddingTop: spacing.md,
    },
    popupCreateInput: {
      flex: 1,
      backgroundColor: c.surfaceMuted,
      borderRadius: radius.md,
      paddingHorizontal: spacing.md,
      paddingVertical: 9,
      fontSize: 14,
      color: c.ink,
    },
    popupCreateBtn: {
      width: 36,
      height: 36,
      borderRadius: radius.pill,
      backgroundColor: c.accent,
      alignItems: 'center',
      justifyContent: 'center',
    },
    popupCreateBtnOff: { opacity: 0.35 },
    popupDoneBtn: {
      marginTop: spacing.md,
      width: '100%',
      backgroundColor: c.ink,
      borderRadius: radius.pill,
      paddingVertical: 12,
      alignItems: 'center',
    },
    popupDoneText: { fontSize: 15, fontWeight: '700', color: c.surface },
    notesInput: {
      width: '100%',
      backgroundColor: c.surfaceMuted,
      borderRadius: radius.md,
      paddingHorizontal: spacing.md,
      paddingVertical: spacing.sm,
      fontSize: 14,
      color: c.ink,
      minHeight: 90,
      marginBottom: spacing.md,
      lineHeight: 20,
    },
    popupActions: {
      flexDirection: 'row',
      width: '100%',
      gap: spacing.sm,
    },
    popupBtnPressed: { opacity: 0.85 },
    popupCancelBtn: {
      flex: 1,
      backgroundColor: c.surfaceMuted,
      borderRadius: radius.pill,
      paddingVertical: 12,
      alignItems: 'center',
    },
    popupCancelText: { fontSize: 15, fontWeight: '600', color: c.ink },
    popupSaveBtn: {
      flex: 1,
      backgroundColor: c.accent,
      borderRadius: radius.pill,
      paddingVertical: 12,
      alignItems: 'center',
    },
    popupSaveText: { fontSize: 15, fontWeight: '700', color: c.surface },
  }));
}
