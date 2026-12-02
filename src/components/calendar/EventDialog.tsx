import React, { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Modal, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';

import type { CalendarEvent } from '../../data/types';
import { isISODate, isTime, longDate, minutesOf, plusOneHour } from '../../lib/dates';
import { errorMessage, nowIso, uid } from '../../lib/util';
import { ecosystemByKey } from '../../state/ecosystems';
import { useWorkspace } from '../../state/Workspace';
import { accents, colors, font, headingFont, tint } from '../../theme';
import { DateTimeInput } from '../DateTimeInput';
import { hv } from '../hover';
import { Icon } from '../Icon';
import { EVENT_COLORS, eventColor } from './shared';

export interface EventDialogTarget {
  /** Evento a editar; null para crear uno nuevo. */
  event: CalendarEvent | null;
  date: string;
  /** Hora de inicio sugerida (null = todo el día). */
  start: string | null;
}

/** Crear, editar o eliminar un evento del calendario. */
export function EventDialog({ target, onClose, onChanged }: { target: EventDialogTarget; onClose(): void; onChanged(): void }) {
  const ws = useWorkspace();
  const ev = target.event;
  const [title, setTitle] = useState(ev?.title ?? '');
  const [date, setDate] = useState(ev?.date ?? target.date);
  const [allDay, setAllDay] = useState(ev ? !ev.start_time : !target.start);
  const [start, setStart] = useState(ev?.start_time ?? target.start ?? '09:00');
  const [end, setEnd] = useState(ev?.end_time ?? plusOneHour(ev?.start_time ?? target.start ?? '09:00'));
  const [notes, setNotes] = useState(ev?.notes ?? '');
  const [color, setColor] = useState<string | null>(ev?.color ?? null);
  const [busy, setBusy] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const titleRef = useRef<React.ComponentRef<typeof TextInput>>(null);

  const source = ev?.ecosystem && ev.ecosystem !== 'planeador' ? ecosystemByKey(ev.ecosystem) : null;
  const shownColor = color ?? eventColor({ color: null, ecosystem: ev?.ecosystem ?? null });

  useEffect(() => {
    const t = setTimeout(() => titleRef.current?.focus(), 60);
    return () => clearTimeout(t);
  }, []);

  /** Al mover el inicio, el fin conserva la duración. */
  const changeStart = (v: string) => {
    if (isTime(v) && isTime(start) && isTime(end)) {
      const duration = Math.max(minutesOf(end) - minutesOf(start), 15);
      const m = Math.min(minutesOf(v) + duration, 23 * 60 + 59);
      setEnd(`${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`);
    }
    setStart(v);
  };

  const save = async () => {
    const t = title.trim();
    if (!t) return setError('Escribe un título.');
    if (!isISODate(date)) return setError('Elige una fecha.');
    if (!allDay && !isTime(start)) return setError('Elige la hora de inicio.');
    const startTime = allDay ? null : start;
    const endTime = allDay ? null : isTime(end) && minutesOf(end) > minutesOf(start) ? end : plusOneHour(start);
    setBusy(true);
    setError(null);
    try {
      const patch = { title: t.slice(0, 300), notes: notes.trim(), date, start_time: startTime, end_time: endTime, color };
      if (ev) {
        await ws.repo.updateEvent(ev.id, patch);
      } else {
        const now = nowIso();
        await ws.repo.insertEvent({
          id: uid(),
          ...patch,
          ecosystem: 'planeador',
          descarga_item_id: null,
          created_at: now,
          updated_at: now,
        });
      }
      onChanged();
      onClose();
    } catch (e) {
      setError(errorMessage(e));
      setBusy(false);
    }
  };

  const remove = async () => {
    if (!ev) return;
    setBusy(true);
    try {
      await ws.repo.deleteEvent(ev.id);
      ws.notify('Evento eliminado');
      onChanged();
      onClose();
    } catch (e) {
      setError(errorMessage(e));
      setBusy(false);
    }
  };

  return (
    <Modal transparent animationType="fade" visible onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} accessibilityLabel="Cerrar" />
        <View style={styles.dialog}>
          <ScrollView contentContainerStyle={styles.body} keyboardShouldPersistTaps="handled">
            <View style={styles.header}>
              <View style={[styles.colorDot, { backgroundColor: shownColor }]} />
              <Text style={styles.heading}>{ev ? 'Editar evento' : 'Nuevo evento'}</Text>
              <Pressable accessibilityLabel="Cerrar" onPress={onClose} style={hv(({ hovered }) => [styles.iconBtn, hovered && styles.iconBtnHover])}>
                <Icon name="close" size={20} color={colors.textMuted} />
              </Pressable>
            </View>

            <TextInput
              ref={titleRef}
              value={title}
              onChangeText={setTitle}
              placeholder="Agrega un título"
              placeholderTextColor={colors.textSubtle}
              style={styles.titleInput}
              maxLength={300}
              onSubmitEditing={() => void save()}
            />

            {source ? (
              <View style={styles.source}>
                <Icon name={source.icon} size={15} color={source.accent} />
                <Text style={styles.sourceText}>{ev?.descarga_item_id ? `Desde tu Descarga · ${source.name}` : source.name}</Text>
              </View>
            ) : null}

            <View style={styles.row}>
              <Icon name="calendar-blank-outline" size={18} color={colors.textMuted} />
              <DateTimeInput kind="date" value={date} onChange={setDate} label="Fecha" grow />
            </View>
            {isISODate(date) ? <Text style={styles.hint}>{longDate(date)}</Text> : null}

            <View style={styles.row}>
              <Icon name="clock-outline" size={18} color={colors.textMuted} />
              <Pressable
                accessibilityRole="switch"
                accessibilityState={{ checked: allDay }}
                onPress={() => setAllDay((v) => !v)}
                style={[styles.toggle, allDay && styles.toggleOn]}
              >
                <View style={[styles.knob, allDay && styles.knobOn]} />
              </Pressable>
              <Text style={styles.label}>Todo el día</Text>
            </View>
            {!allDay ? (
              <View style={[styles.row, styles.times]}>
                <DateTimeInput kind="time" value={start} onChange={changeStart} label="Hora de inicio" grow />
                <Text style={styles.label}>a</Text>
                <DateTimeInput kind="time" value={end} onChange={setEnd} label="Hora de fin" grow />
              </View>
            ) : null}

            <View style={styles.row}>
              <Icon name="palette-outline" size={18} color={colors.textMuted} />
              <View style={styles.swatches}>
                {EVENT_COLORS.map((c) => (
                  <Pressable
                    key={c}
                    accessibilityLabel={`Color ${c}`}
                    onPress={() => setColor(c)}
                    style={[styles.swatch, { backgroundColor: c }, shownColor === c && styles.swatchOn]}
                  />
                ))}
              </View>
            </View>

            <View style={[styles.row, { alignItems: 'flex-start' }]}>
              <Icon name="text" size={18} color={colors.textMuted} style={{ marginTop: 10 }} />
              <TextInput
                value={notes}
                onChangeText={setNotes}
                multiline
                placeholder="Notas, lugar, enlace…"
                placeholderTextColor={colors.textSubtle}
                style={styles.notes}
                textAlignVertical="top"
              />
            </View>

            {error ? <Text style={styles.error}>{error}</Text> : null}

            <View style={styles.buttons}>
              {ev ? (
                confirmDelete ? (
                  <Pressable onPress={() => void remove()} disabled={busy} style={[styles.btn, styles.btnDanger]}>
                    <Text style={styles.btnText}>Sí, eliminar</Text>
                  </Pressable>
                ) : (
                  <Pressable
                    accessibilityLabel="Eliminar evento"
                    onPress={() => setConfirmDelete(true)}
                    style={hv(({ hovered }) => [styles.iconBtn, hovered && styles.iconBtnHover])}
                  >
                    <Icon name="delete-outline" size={20} color={colors.danger} />
                  </Pressable>
                )
              ) : null}
              <View style={{ flex: 1 }} />
              <Pressable onPress={onClose} style={[styles.btn, styles.btnGhost]}>
                <Text style={styles.btnGhostText}>Cancelar</Text>
              </Pressable>
              <Pressable
                onPress={() => void save()}
                disabled={busy}
                style={hv(({ hovered }) => [styles.btn, { backgroundColor: hovered ? colors.brandHover : colors.brand }, busy && { opacity: 0.6 }])}
              >
                {busy ? <ActivityIndicator color="#fff" size="small" /> : <Text style={styles.btnText}>Guardar</Text>}
              </Pressable>
            </View>
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(50,39,72,0.38)', alignItems: 'center', justifyContent: 'center', padding: 16 },
  dialog: {
    backgroundColor: colors.card,
    borderRadius: 28,
    width: '100%',
    maxWidth: 480,
    maxHeight: '92%',
    shadowColor: accents.violet,
    shadowOpacity: 0.18,
    shadowRadius: 30,
    shadowOffset: { width: 0, height: 12 },
  },
  body: { padding: 24, gap: 12 },
  header: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  colorDot: { width: 14, height: 14, borderRadius: 7 },
  heading: { flex: 1, fontFamily: headingFont, fontSize: 22, fontWeight: '700', color: colors.text },
  iconBtn: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
  iconBtnHover: { backgroundColor: colors.navHover },
  titleInput: {
    fontFamily: font,
    fontSize: 18,
    fontWeight: '600',
    color: colors.text,
    borderBottomWidth: 2,
    borderBottomColor: tint(accents.violet, 0.35),
    paddingVertical: 8,
    outlineStyle: 'none',
  } as object,
  source: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  sourceText: { fontFamily: font, fontSize: 12, color: colors.textMuted },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  times: { paddingLeft: 28 },
  hint: { fontFamily: font, fontSize: 12, color: colors.textSubtle, marginTop: -6, paddingLeft: 28 },
  label: { fontFamily: font, fontSize: 14, color: colors.text },
  toggle: { width: 40, height: 24, borderRadius: 12, backgroundColor: colors.borderStrong, padding: 3 },
  toggleOn: { backgroundColor: accents.violet },
  knob: { width: 18, height: 18, borderRadius: 9, backgroundColor: '#fff' },
  knobOn: { transform: [{ translateX: 16 }] },
  swatches: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, flex: 1 },
  swatch: { width: 26, height: 26, borderRadius: 13 },
  swatchOn: { borderWidth: 3, borderColor: '#fff', outlineWidth: 2, outlineStyle: 'solid', outlineColor: colors.text } as object,
  notes: {
    flex: 1,
    minHeight: 80,
    fontFamily: font,
    fontSize: 14,
    lineHeight: 20,
    color: colors.text,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 16,
    padding: 12,
    backgroundColor: '#fff',
    outlineStyle: 'none',
  } as object,
  error: { fontFamily: font, fontSize: 13, color: colors.danger },
  buttons: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 8 },
  btn: { paddingHorizontal: 20, paddingVertical: 11, borderRadius: 999, minWidth: 96, alignItems: 'center' },
  btnDanger: { backgroundColor: colors.danger },
  btnText: { fontFamily: font, color: '#fff', fontSize: 14, fontWeight: '700' },
  btnGhost: { borderWidth: 1, borderColor: colors.border, backgroundColor: '#fff' },
  btnGhostText: { fontFamily: font, color: colors.text, fontSize: 14 },
});
