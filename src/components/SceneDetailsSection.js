// SceneDetailsSection — collapsible card shown below the Characters section
// in the editor (scene-only mode). Matches the CharactersSection card style
// exactly. Location and props are edited via centered modal popups.
import { useCallback, useEffect, useRef, useState } from 'react';
import Reanimated from 'react-native-reanimated';
import { useCollapseStyle } from './useCollapse';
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
import { PropStatusPill } from './PropStatusPill';
import { ProPassAdPopup } from './ProPassAdPopup';
import { ProPassUnlockedModal } from './ProPassUnlockedModal';
import { useProPassActive } from '../hooks/useProPassActive';
import { useRewardedProPass } from '../hooks/useRewardedProPass';
import { ACTIVATE_PASS_LABEL } from '../utils/proPassLabels';


import { getLocations, createLocation } from '../db/locations';
import { getProps, createProp, setPropStatus } from '../db/props';
import { getSceneMetadata, setSceneLocation, setSceneProps, setSceneNotes } from '../db/sceneMetadata';
import {
  PROP_STATUSES,
  PROP_STATUS_LABELS,
  DEFAULT_PROP_STATUS,
  nextPropStatus,
} from '../models/props';
import { radius, spacing } from '../theme/colors';
import { KeyboardAvoidingView, useKeyboardState, useWindowDimensions } from 'react-native-keyboard-controller';
import { useTheme, useThemedStyles } from '../theme/ThemeProvider';
import { getScriptFormat } from '../format/scriptFormats';

const OPEN_HEIGHT = 400;

export function SceneDetailsSection({ sceneId, scriptId, characters, formatId = 'film', collapseSignal = 0, onPopupOpenChange }) {
  const panel = getScriptFormat(formatId).panel;
  // Each format only offers the fields it uses: a set/location name, props.
  const showLocation = !!panel.location;
  const showProps = !!panel.props;
  const { colors } = useTheme();
  const styles = useStyles();
  const db = useSQLiteContext();
  // Adding new locations/props is a Pro feature everywhere in the app: the
  // popups share this one pass check so they stay in sync with the list pages.
  const proActive = useProPassActive();
  // Open/closed lives here so toggling never re-renders the whole script; the
  // editor bumps `collapseSignal` to close it when you start typing.
  const [expanded, setExpanded] = useState(false);
  const toggle = useCallback(() => setExpanded((v) => !v), []);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (collapseSignal > 0) setExpanded(false);
  }, [collapseSignal]);
  const bodyStyle = useCollapseStyle(expanded, OPEN_HEIGHT);

  // Data
  const [locations, setLocations] = useState([]);
  const [allProps, setAllProps] = useState([]);
  const [locationId, setLocationId] = useState(null);
  const [propIds, setPropIds] = useState([]);
  const [notes, setNotes] = useState('');
  const [retryKey, setRetryKey] = useState(0);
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
    } catch (_e) {
      Alert.alert('Could not load scene details', 'Please try again.', [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Retry', onPress: () => setRetryKey((k) => k + 1) },
      ]);
    }
  }, [db, sceneId, scriptId]);

  useEffect(() => {
    // setState happens after the awaited DB reads, not synchronously during
    // render; the compiler lint cannot see through the async callback.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    loadData();
  }, [loadData, retryKey]);

  // Popup state
  const [locationPopupVisible, setLocationPopupVisible] = useState(false);
  const [propsPopupVisible, setPropsPopupVisible] = useState(false);
  const [notesPopupVisible, setNotesPopupVisible] = useState(false);

  // Let the editor know a popup owns the keyboard so it can keep the Script
  // Elements toolbar and the editing area still while these popups are open.
  useEffect(() => {
    onPopupOpenChange?.(locationPopupVisible || propsPopupVisible || notesPopupVisible);
  }, [locationPopupVisible, propsPopupVisible, notesPopupVisible, onPopupOpenChange]);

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
      Alert.alert('Could not update prop status', 'Please try again.');
      loadData();
    }
  };

  const handleSaveNotes = async (text) => {
    setNotes(text);
    setNotesPopupVisible(false);
    await setSceneNotes(db, sceneId, scriptId, text);
  };

  const handleCreatedLocation = async () => {
    await loadData();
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
        <Text style={styles.title}>{panel.headingLabel} Breakdown</Text>
        <Text style={styles.arrow}>{expanded ? '↑' : '↓'}</Text>
      </Pressable>

      {/* Animated body */}
      <Reanimated.View style={[styles.body, bodyStyle]}>
        <View style={styles.inner}>

          {/* Location row */}
          {showLocation ? (
          <View style={styles.row}>
            <View style={styles.rowLeft}>
              <Ionicons name="location-outline" size={14} color={colors.inkMuted} />
              <Text style={styles.rowLabel}>{panel.location}</Text>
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
          ) : null}

          {/* Props row */}
          {showProps ? (
          <View style={[styles.row, showLocation && styles.rowBorder]}>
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
          ) : null}

          {/* Notes row */}
          <View style={[styles.row, (showLocation || showProps) && styles.rowBorder, styles.rowTop]}>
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
      </Reanimated.View>

      {/* Location popup */}
      {showLocation ? (
      <LocationPopup
        visible={locationPopupVisible}
        locations={locations}
        selectedId={locationId}
        scriptId={scriptId}
        db={db}
        noun={panel.location}
        proActive={proActive}
        onSelect={handleSetLocation}
        onCreated={handleCreatedLocation}
        onClose={() => setLocationPopupVisible(false)}
      />
      ) : null}

      {/* Props popup */}
      {showProps ? (
      <PropsPopup
        visible={propsPopupVisible}
        allProps={allProps}
        selectedIds={propIds}
        scriptId={scriptId}
        db={db}
        proActive={proActive}
        onToggle={handleToggleProp}
        onSetPropStatus={handleSetPropStatus}
        onCreated={handleCreatedProp}
        onClose={() => setPropsPopupVisible(false)}
      />
      ) : null}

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

function LocationPopup({ visible, locations, selectedId, scriptId, db, noun, proActive, onSelect, onCreated, onClose }) {
  const { colors } = useTheme();
  const styles = useStyles();
  const [fade] = useState(() => new Animated.Value(0));
  const [scale] = useState(() => new Animated.Value(0.92));
  const [newName, setNewName] = useState('');
  const [adding, setAdding] = useState(false);
  const [mounted, setMounted] = useState(false);
  // Selection is staged locally: tapping a row only highlights it, and the
  // choice is written to the scene only when Done is pressed (Cancel / backdrop
  // / back leave the scene untouched).
  const [pendingId, setPendingId] = useState(null);
  const { height: screenHeight } = useWindowDimensions();
  const [backdropH, setBackdropH] = useState(0);
  const flow = useRewardedProPass();
  const [justUnlocked, setJustUnlocked] = useState(false);
  const free = locations.length === 0;
  const canCreate = free || proActive === true || justUnlocked;
  const unlockPass = async () => {
    const granted = await flow.run();
    if (granted) setJustUnlocked(true);
  };

  useEffect(() => {
    if (!visible) return;
    const raf = requestAnimationFrame(() => {
      setMounted(true);
      setNewName('');
      setPendingId(selectedId ?? null);
      fade.setValue(0);
      scale.setValue(0.92);
      Animated.parallel([
        Animated.timing(fade, { toValue: 1, duration: 180, useNativeDriver: true }),
        Animated.timing(scale, { toValue: 1, duration: 220, useNativeDriver: true }),
      ]).start();
    });
    return () => cancelAnimationFrame(raf);
  }, [visible, selectedId, fade, scale]);

  useEffect(() => {
    if (visible || !mounted) return;
    Animated.parallel([
      Animated.timing(fade, { toValue: 0, duration: 140, useNativeDriver: true }),
      Animated.timing(scale, { toValue: 0.92, duration: 160, useNativeDriver: true }),
    ]).start(({ finished }) => {
      if (finished) setMounted(false);
    });
  }, [visible, mounted, fade, scale]);

  const handleCreate = async () => {
    const n = newName.trim();
    if (!n || adding || !canCreate) return;
    setAdding(true);
    try {
      const created = await createLocation(db, scriptId, { name: n });
      setNewName('');
      setPendingId(created.id);
      onCreated?.();
    } catch (_e) {
      Alert.alert('Could not add location', 'Please try again.');
    }
    setAdding(false);
  };

  return (
    <Modal visible={visible || mounted} transparent animationType="none" onRequestClose={onClose} statusBarTranslucent navigationBarTranslucent>
      {/* Full-screen scrim: a direct child of the Modal so it always fills the
          screen. The keyboard only moves the card, never shrinks the scrim. */}
      <Animated.View
        style={[styles.popupBackdrop, { opacity: fade }]}
        onLayout={(e) => setBackdropH(e.nativeEvent.layout.height)}
      >
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} />
        {/* Does NOT wrap the scrim: it sits inside it so only the card is
            lifted, stopping just above the keyboard (same approach as the
            Filename dialog) instead of being pushed to the top of the screen. */}
        <KeyboardAvoidingView
          behavior="position"
          automaticOffset
          keyboardVerticalOffset={backdropH > 0 ? screenHeight - backdropH + spacing.sm : 0}
          pointerEvents="box-none"
          style={styles.popupKeyboardArea}
          contentContainerStyle={styles.popupKeyboardArea}
        >
          <Animated.View style={[styles.popupCard, { transform: [{ scale }] }]}>
            <View style={styles.popupIconWrap}>
              <Ionicons name={noun === 'Set' ? 'albums-outline' : 'location-outline'} size={24} color={colors.accent} />
            </View>
            <Text style={styles.popupTitle}>Select {noun}</Text>

            <ScrollView style={styles.popupList} contentContainerStyle={{ paddingBottom: spacing.sm }} nestedScrollEnabled>
              <Pressable
                onPress={() => setPendingId(null)}
                style={[styles.popupItem, pendingId == null && styles.popupItemSelected]}
                accessibilityRole="button"
              >
                <Text style={styles.popupItemText}>None</Text>
                {pendingId == null && <Ionicons name="checkmark" size={16} color={colors.accent} />}
              </Pressable>
              {locations.map((loc) => {
                const checked = pendingId === loc.id;
                const label = [loc.intExt, loc.name, loc.dayNight].filter(Boolean).join(' · ');
                return (
                  <Pressable
                    key={loc.id}
                    onPress={() => setPendingId(loc.id)}
                    style={[styles.popupItem, checked && styles.popupItemSelected]}
                    accessibilityRole="button"
                  >
                    <Text style={styles.popupItemText} numberOfLines={1}>{label}</Text>
                    {checked && <Ionicons name="checkmark" size={16} color={colors.accent} />}
                  </Pressable>
                );
              })}
            </ScrollView>

            {/* Quick create — first one is free, the rest need a Pro Pass */}
            {canCreate ? (
              <View style={styles.popupCreateRow}>
                <TextInput
                  style={styles.popupCreateInput}
                  value={newName}
                  onChangeText={setNewName}
                  placeholder={`New ${noun.toLowerCase()} name…`}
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
            ) : (
              <Pressable style={styles.popupUnlockBtn} onPress={unlockPass} disabled={flow.busy} accessibilityRole="button" accessibilityHint="Activates Pro Pass">
                <Ionicons name="diamond-outline" size={15} color={colors.proGold} accessible={false} />
                <Text style={styles.popupUnlockText}>{flow.busy ? 'Loading video…' : ACTIVATE_PASS_LABEL}</Text>
              </Pressable>
            )}

            <Pressable style={styles.popupDoneBtn} onPress={() => onSelect(pendingId)} accessibilityRole="button">
              <Text style={styles.popupDoneText}>Done</Text>
            </Pressable>
          </Animated.View>
        </KeyboardAvoidingView>
      </Animated.View>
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
    </Modal>
  );
}

// ---------------------------------------------------------------------------
// Props popup
// ---------------------------------------------------------------------------

function PropsPopup({ visible, allProps, selectedIds, scriptId, db, proActive, onToggle, onSetPropStatus, onCreated, onClose }) {
  const { colors } = useTheme();
  const styles = useStyles();
  const [fade] = useState(() => new Animated.Value(0));
  const [scale] = useState(() => new Animated.Value(0.92));
  const [newName, setNewName] = useState('');
  const [newStatus, setNewStatus] = useState(DEFAULT_PROP_STATUS);
  const [adding, setAdding] = useState(false);
  const [mounted, setMounted] = useState(false);
  const { height: screenHeight } = useWindowDimensions();
  const [backdropH, setBackdropH] = useState(0);
  const flow = useRewardedProPass();
  const [justUnlocked, setJustUnlocked] = useState(false);
  const free = allProps.length === 0;
  const canCreate = free || proActive === true || justUnlocked;
  const unlockPass = async () => {
    const granted = await flow.run();
    if (granted) setJustUnlocked(true);
  };

  useEffect(() => {
    if (!visible) return;
    const raf = requestAnimationFrame(() => {
      setMounted(true);
      setNewName('');
      setNewStatus(DEFAULT_PROP_STATUS);
      fade.setValue(0);
      scale.setValue(0.92);
      Animated.parallel([
        Animated.timing(fade, { toValue: 1, duration: 180, useNativeDriver: true }),
        Animated.timing(scale, { toValue: 1, duration: 220, useNativeDriver: true }),
      ]).start();
    });
    return () => cancelAnimationFrame(raf);
  }, [visible, fade, scale]);

  useEffect(() => {
    if (visible || !mounted) return;
    Animated.parallel([
      Animated.timing(fade, { toValue: 0, duration: 140, useNativeDriver: true }),
      Animated.timing(scale, { toValue: 0.92, duration: 160, useNativeDriver: true }),
    ]).start(({ finished }) => {
      if (finished) setMounted(false);
    });
  }, [visible, mounted, fade, scale]);

  const handleCreate = async () => {
    const n = newName.trim();
    if (!n || adding || !canCreate) return;
    setAdding(true);
    try {
      const created = await createProp(db, scriptId, { name: n, status: newStatus });
      setNewName('');
      onCreated?.(created.id);
    } catch (_e) {
      Alert.alert('Could not add prop', 'Please try again.');
    }
    setAdding(false);
  };

  return (
    <Modal visible={visible || mounted} transparent animationType="none" onRequestClose={onClose} statusBarTranslucent navigationBarTranslucent>
      {/* Full-screen scrim: a direct child of the Modal so it always fills the
          screen. The keyboard only moves the card, never shrinks the scrim. */}
      <Animated.View
        style={[styles.popupBackdrop, { opacity: fade }]}
        onLayout={(e) => setBackdropH(e.nativeEvent.layout.height)}
      >
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} />
        {/* Does NOT wrap the scrim: it sits inside it so only the card is
            lifted, stopping just above the keyboard (same approach as the
            Filename dialog) instead of being pushed to the top of the screen. */}
        <KeyboardAvoidingView
          behavior="position"
          automaticOffset
          keyboardVerticalOffset={backdropH > 0 ? screenHeight - backdropH + spacing.sm : 0}
          pointerEvents="box-none"
          style={styles.popupKeyboardArea}
          contentContainerStyle={styles.popupKeyboardArea}
        >
          <Animated.View style={[styles.popupCard, { transform: [{ scale }] }]}>
            <View style={styles.popupIconWrap}>
              <Ionicons name="cube-outline" size={24} color={colors.accent} />
            </View>
            <Text style={styles.popupTitle}>Props</Text>

            <ScrollView style={styles.popupList} contentContainerStyle={{ paddingBottom: spacing.sm, gap: spacing.sm }} nestedScrollEnabled>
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

            {/* New-prop controls — first one is free, the rest need a Pro Pass */}
            {canCreate ? (
              <>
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
              </>
            ) : (
              <Pressable style={styles.popupUnlockBtn} onPress={unlockPass} disabled={flow.busy} accessibilityRole="button" accessibilityHint="Activates Pro Pass">
                <Ionicons name="diamond-outline" size={15} color={colors.proGold} accessible={false} />
                <Text style={styles.popupUnlockText}>{flow.busy ? 'Loading video…' : ACTIVATE_PASS_LABEL}</Text>
              </Pressable>
            )}

            <Pressable style={styles.popupDoneBtn} onPress={onClose} accessibilityRole="button">
              <Text style={styles.popupDoneText}>Done</Text>
            </Pressable>
          </Animated.View>
        </KeyboardAvoidingView>
      </Animated.View>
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
  const [mounted, setMounted] = useState(false);
  const { height: screenHeight } = useWindowDimensions();
  const [backdropH, setBackdropH] = useState(0);
  // A long note must not push the card past the top of the screen: the field
  // stops growing at the space left above the keyboard (the card's own icon,
  // title and buttons take roughly 300px) and scrolls inside instead.
  const keyboardHeight = useKeyboardState((state) => state.height);
  const notesMaxHeight = Math.max(90, Math.min(screenHeight * 0.5, screenHeight - keyboardHeight - 300));

  useEffect(() => {
    if (!visible) return;
    const raf = requestAnimationFrame(() => {
      setMounted(true);
      setText(initial ?? '');
      fade.setValue(0);
      scale.setValue(0.92);
      Animated.parallel([
        Animated.timing(fade, { toValue: 1, duration: 180, useNativeDriver: true }),
        Animated.timing(scale, { toValue: 1, duration: 220, useNativeDriver: true }),
      ]).start();
    });
    return () => cancelAnimationFrame(raf);
  }, [visible, initial, fade, scale]);

  useEffect(() => {
    if (visible || !mounted) return;
    Animated.parallel([
      Animated.timing(fade, { toValue: 0, duration: 140, useNativeDriver: true }),
      Animated.timing(scale, { toValue: 0.92, duration: 160, useNativeDriver: true }),
    ]).start(({ finished }) => {
      if (finished) setMounted(false);
    });
  }, [visible, mounted, fade, scale]);

  return (
    <Modal visible={visible || mounted} transparent animationType="none" onRequestClose={onClose} statusBarTranslucent navigationBarTranslucent>
      {/* Full-screen scrim: a direct child of the Modal so it always fills the
          screen. The keyboard only moves the card, never shrinks the scrim. */}
      <Animated.View
        style={[styles.popupBackdrop, { opacity: fade }]}
        onLayout={(e) => setBackdropH(e.nativeEvent.layout.height)}
      >
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} />
        {/* Does NOT wrap the scrim: it sits inside it so only the card is
            lifted, stopping just above the keyboard (same approach as the
            Filename dialog) instead of being pushed to the top of the screen. */}
        <KeyboardAvoidingView
          behavior="position"
          automaticOffset
          keyboardVerticalOffset={backdropH > 0 ? screenHeight - backdropH + spacing.sm : 0}
          pointerEvents="box-none"
          style={styles.popupKeyboardArea}
          contentContainerStyle={styles.popupKeyboardArea}
        >
          <Animated.View style={[styles.popupCard, { transform: [{ scale }] }]}>
            <View style={styles.popupIconWrap}>
              <Ionicons name="document-text-outline" size={24} color={colors.accent} />
            </View>
            <Text style={styles.popupTitle}>Scene Notes</Text>
            <TextInput
              style={[styles.notesInput, { maxHeight: notesMaxHeight }]}
              value={text}
              onChangeText={setText}
              placeholder="Director notes, reminders, ideas…"
              placeholderTextColor={colors.inkFaint}
              multiline
              scrollEnabled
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
        </KeyboardAvoidingView>
      </Animated.View>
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
      borderWidth: 1,
      borderColor: c.line,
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
      alignSelf: 'stretch',
      alignItems: 'center',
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
      // No shadow/elevation: it stays visible as a grey block while the popup
      // fades out. The scrim behind the card already gives it contrast.
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: c.line,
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
    popupUnlockBtn: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: spacing.xs,
      marginTop: spacing.md,
      width: '100%',
      borderRadius: radius.pill,
      borderWidth: 1,
      borderColor: c.proGold,
      backgroundColor: c.proTint,
      paddingVertical: 11,
    },
    popupUnlockText: { fontSize: 14, fontWeight: '700', color: c.proGold, flexShrink: 1, textAlign: 'center' },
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
