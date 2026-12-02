import { LinearGradient } from 'expo-linear-gradient';
import React, { useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';

import type { Notebook, Section } from '../../data/types';
import { dictationSupported, dictationUnsupportedMessage } from '../../editor/dictation';
import { useEditor, type RibbonTab } from '../../state/Editor';
import { ecosystemByKey } from '../../state/ecosystems';
import { useWorkspace } from '../../state/Workspace';
import { accents, cardShadow, colors, font, headingFont } from '../../theme';
import { Icon, type IconName } from '../Icon';
import { usePageMenu } from '../menus';
import { anchorOf, useOverlay } from '../Overlay';
import { PageCanvas } from '../PageCanvas';
import { Ribbon } from '../Ribbon';

/** Página en el celular: solo la hoja, con una cápsula de herramientas que abre una hoja inferior. */
export function PageScreen({ notebook, section }: { notebook: Notebook; section: Section }) {
  const ws = useWorkspace();
  const ed = useEditor();
  const overlay = useOverlay();
  const pageMenu = usePageMenu();
  const [tools, setTools] = useState(false);
  const accent = ecosystemByKey(notebook.ecosystem)?.accent ?? notebook.color;
  const meta = ws.pagesBySection[section.id]?.find((p) => p.id === ws.selection.pageId);

  const openTools = (tab: RibbonTab, tool?: 'type' | 'pen') => {
    ed.setRibbonTab(tab);
    if (tool) ed.set('tool', tool);
    setTools(true);
  };

  const drawing = ed.tool === 'pen' || ed.tool === 'highlighter' || ed.tool === 'eraser';
  const saving = ws.saveState === 'saving';
  const failed = ws.saveState === 'error';

  const capsuleBtn = (label: string, icon: IconName | null, onPress: () => void, active?: boolean) => (
    <Pressable accessibilityLabel={label} onPress={onPress} style={[styles.capsuleBtn, active && styles.capsuleBtnOn]}>
      {icon ? <Icon name={icon} size={23} color="#fff" /> : <Text style={styles.aa}>Aa</Text>}
    </Pressable>
  );

  return (
    <View style={styles.root}>
      <View style={styles.header}>
        <Pressable accessibilityLabel={`Volver a ${notebook.name}`} onPress={() => void ws.openNotebookHome(notebook.id)} style={styles.round}>
          <Icon name="chevron-left" size={24} color={colors.text} />
        </Pressable>
        <View style={styles.crumb}>
          <View style={[styles.dot, { backgroundColor: accent }]} />
          <Text style={styles.crumbText} numberOfLines={1}>
            {notebook.name} › {section.name}
          </Text>
          {ws.saveState !== 'idle' ? (
            <Icon
              name={failed ? 'cloud-alert' : saving ? 'cloud-sync-outline' : 'cloud-check-outline'}
              size={16}
              color={failed ? colors.danger : saving ? accents.violet : accents.teal}
            />
          ) : null}
        </View>
        <Pressable
          accessibilityLabel="Opciones de la página"
          disabled={!meta}
          onPress={(e) => meta && overlay.showMenu(anchorOf(e), pageMenu(meta, anchorOf(e)))}
          style={styles.round}
        >
          <Icon name="dots-horizontal" size={22} color={colors.text} />
        </Pressable>
      </View>

      <View style={styles.sheet}>{ws.page ? <PageCanvas /> : <ActivityIndicator color={accents.violet} style={{ marginTop: 40 }} />}</View>

      {tools ? (
        <View style={styles.tools}>
          <View style={styles.toolsHead}>
            <Text style={styles.toolsTitle}>Herramientas</Text>
            <Pressable onPress={() => setTools(false)} style={styles.done}>
              <Text style={styles.doneText}>Listo</Text>
            </Pressable>
          </View>
          <Ribbon embedded />
        </View>
      ) : (
        <View style={styles.capsuleWrap} pointerEvents="box-none">
          <View style={styles.capsule} accessibilityRole="toolbar">
            {capsuleBtn('Formato de texto', null, () => openTools('inicio', 'type'))}
            {capsuleBtn(
              ed.dictating ? 'Detener dictado' : 'Dictar',
              ed.dictating ? 'stop' : 'microphone',
              () => (dictationSupported() ? ed.toggleDictation(ws.notify) : ws.notify(dictationUnsupportedMessage)),
              ed.dictating,
            )}
            {capsuleBtn('Dibujar', 'draw', () => openTools('dibujar', drawing ? undefined : 'pen'), drawing)}
            <Pressable accessibilityLabel="Insertar" onPress={() => openTools('insertar')}>
              <LinearGradient colors={[accents.lila, accents.violet, accents.magenta]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.capsuleBtn}>
                <Icon name="plus" size={24} color="#fff" />
              </LinearGradient>
            </Pressable>
          </View>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, minHeight: 0, gap: 10 },
  header: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  round: { width: 44, height: 44, borderRadius: 22, backgroundColor: colors.card, borderWidth: 1, borderColor: colors.border, alignItems: 'center', justifyContent: 'center' },
  crumb: { flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6 },
  dot: { width: 8, height: 8, borderRadius: 4 },
  crumbText: { flexShrink: 1, fontFamily: font, fontSize: 13, fontWeight: '600', color: colors.textMuted },
  sheet: {
    flex: 1,
    minHeight: 0,
    backgroundColor: colors.page,
    borderRadius: 24,
    borderWidth: 1,
    borderColor: colors.border,
    overflow: 'hidden',
    ...cardShadow,
  },
  capsuleWrap: { position: 'absolute', left: 0, right: 0, bottom: 18, alignItems: 'center' },
  capsule: {
    flexDirection: 'row',
    gap: 4,
    padding: 6,
    borderRadius: 34,
    backgroundColor: accents.navy,
    shadowColor: accents.navy,
    shadowOpacity: 0.35,
    shadowRadius: 18,
    shadowOffset: { width: 0, height: 10 },
    elevation: 10,
  },
  capsuleBtn: { width: 52, height: 52, borderRadius: 26, alignItems: 'center', justifyContent: 'center' },
  capsuleBtnOn: { backgroundColor: 'rgba(255,255,255,0.22)' },
  aa: { fontFamily: headingFont, fontSize: 19, fontWeight: '700', color: '#fff' },
  tools: {
    borderRadius: 24,
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.border,
    overflow: 'visible',
    shadowColor: accents.violet,
    shadowOpacity: 0.16,
    shadowRadius: 24,
    shadowOffset: { width: 0, height: -8 },
    marginBottom: 6,
    paddingBottom: 6,
  },
  toolsHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingLeft: 16, paddingRight: 8, paddingTop: 6 },
  toolsTitle: { fontFamily: headingFont, fontSize: 17, fontWeight: '700', color: colors.text },
  done: { height: 40, paddingHorizontal: 16, borderRadius: 999, backgroundColor: accents.violet, justifyContent: 'center' },
  doneText: { fontFamily: font, fontSize: 14, fontWeight: '700', color: '#fff' },
});
