import { StatusBar } from 'expo-status-bar';
import { LinearGradient } from 'expo-linear-gradient';
import React, { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Platform, SafeAreaView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';

import { AuthScreen } from './src/components/AuthScreen';
import { BottomNav, MoreSheet } from './src/components/BottomNav';
import { CalendarView } from './src/components/calendar/CalendarView';
import { DescargaView } from './src/components/DescargaView';
import { EmptyPage } from './src/components/EmptyPage';
import { Icon } from './src/components/Icon';
import { InicioView } from './src/components/InicioView';
import { ModuleHeader } from './src/components/ModuleHeader';
import { TutorialProvider, useTutorial } from './src/components/Onboarding';
import { OverlayProvider } from './src/components/Overlay';
import { PageCanvas } from './src/components/PageCanvas';
import { PagesPanel } from './src/components/PagesPanel';
import { Ribbon } from './src/components/Ribbon';
import { HOME_TABS, SectionChips } from './src/components/SectionChips';
import { Sidebar } from './src/components/Sidebar';
import { TopBar } from './src/components/TopBar';
import { AuthProvider, useAuth } from './src/state/Auth';
import { EditorProvider, useEditor } from './src/state/Editor';
import { ecosystemByKey } from './src/state/ecosystems';
import { PlannerProvider } from './src/state/Planner';
import { useWorkspace, WorkspaceProvider } from './src/state/Workspace';
import { accents, cardShadow, colors, font } from './src/theme';
import { injectGlobalStyles } from './src/web/globalStyles';

injectGlobalStyles();

const WIDE = 900;

export default function App() {
  return (
    <AuthProvider>
      <StatusBar style="dark" />
      <Gate />
    </AuthProvider>
  );
}

function Gate() {
  const auth = useAuth();
  const { width } = useWindowDimensions();
  if (!auth.ready) return <Splash />;
  if (!auth.repo) return <AuthScreen />;
  return (
    <WorkspaceProvider repo={auth.repo}>
      <EditorProvider wide={width >= WIDE}>
        <OverlayProvider>
          <PlannerProvider>
            <TutorialProvider>
              <Shell />
            </TutorialProvider>
          </PlannerProvider>
        </OverlayProvider>
      </EditorProvider>
    </WorkspaceProvider>
  );
}

function Shell() {
  const ws = useWorkspace();
  const ed = useEditor();
  const auth = useAuth();
  const tutorial = useTutorial();
  const offered = useRef(false);

  // La primera vez que la persona entra, se le ofrece el tutorial (verlo o saltarlo).
  const { show } = tutorial;
  useEffect(() => {
    if (ws.loading || offered.current || auth.tutorialSeen !== false) return;
    offered.current = true;
    show(-1);
  }, [ws.loading, auth.tutorialSeen, show]);
  const { width } = useWindowDimensions();
  const wide = width >= WIDE;
  const [more, setMore] = useState(false);

  const notebook = ws.notebooks.find((n) => n.id === ws.selection.notebookId);
  const section = ws.sections.find((s) => s.id === ws.selection.sectionId);
  const accent = ecosystemByKey(notebook?.ecosystem)?.accent ?? notebook?.color ?? accents.violet;
  // Inicio, Descarga y Planeador tienen una vista propia cuando no hay separador elegido.
  const home = !!notebook?.ecosystem && !!HOME_TABS[notebook.ecosystem] && !ws.selection.sectionId;
  // El calendario necesita el alto de la pantalla: encabezado reducido.
  const calendar = home && notebook?.ecosystem === 'planeador';

  // Pantalla completa: solo tiene sentido con una hoja abierta.
  const focus = ed.focusMode && !home && !!section && !!ws.page && !ws.loading;
  const { focusMode, setFocusMode } = ed;
  useEffect(() => {
    if (Platform.OS !== 'web' || !focusMode) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setFocusMode(false);
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [focusMode, setFocusMode]);

  let content: React.ReactNode;
  if (ws.loading) content = <Splash light />;
  else if (!notebook) content = <EmptyPage />;
  else if (home)
    content = notebook.ecosystem === 'descarga' ? <DescargaView /> : calendar ? <CalendarView /> : <InicioView />;
  else if (!section) content = <EmptyPage />;
  else
    content = (
      <View style={[styles.work, !wide && styles.workCompact]}>
        <PagesPanel section={section} accent={accent} horizontal={!wide} />
        <View style={styles.editor}>
          <Ribbon />
          {ws.page ? <PageCanvas /> : <EmptyPage />}
        </View>
      </View>
    );

  const overlays = (
    <>
      {ed.dictating && (
        <View style={styles.dictation} pointerEvents="none">
          <View style={styles.dictationDot} />
          <Icon name="microphone" size={18} color="#fff" />
          <Text style={styles.dictationText} numberOfLines={1}>{ed.interim || 'Escuchando… habla con calma'}</Text>
        </View>
      )}
      {ws.toast && (
        <View style={[styles.toast, !wide && !focus && { bottom: 104 }]} pointerEvents="none">
          <Text style={styles.toastText}>{ws.toast}</Text>
        </View>
      )}
    </>
  );

  if (focus) {
    return (
      <SafeAreaView style={styles.app}>
        <View style={[styles.focus, wide && styles.focusWide]}>
          <View style={[styles.editor, !wide && styles.editorFull]}>
            <Ribbon />
            <PageCanvas />
          </View>
        </View>
        {overlays}
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.app}>
      <View style={styles.row}>
        {wide && ed.navOpen && <Sidebar />}
        <View style={styles.column}>
          <TopBar compact={!wide} />
          <View style={[styles.main, !wide && styles.mainCompact]}>
            <View style={styles.inner}>
              {notebook && !ws.loading ? <ModuleHeader notebook={notebook} compact={!wide || !home} slim={(!wide && !home) || calendar} /> : null}
              {notebook && !ws.loading ? <SectionChips notebook={notebook} /> : null}
              {content}
            </View>
          </View>
          {!wide && <BottomNav more={more} setMore={setMore} />}
        </View>
      </View>

      {!wide && more && <MoreSheet onClose={() => setMore(false)} />}
      {overlays}
    </SafeAreaView>
  );
}

function Splash({ light }: { light?: boolean }) {
  if (light) {
    return (
      <View style={styles.splashLight}>
        <ActivityIndicator color={accents.violet} size="large" />
      </View>
    );
  }
  return (
    <LinearGradient colors={[accents.lila, accents.violet, accents.magenta]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.splash}>
      <ActivityIndicator color="#fff" size="large" />
    </LinearGradient>
  );
}

const styles = StyleSheet.create({
  app: { flex: 1, backgroundColor: colors.background },
  row: { flex: 1, flexDirection: 'row', minHeight: 0 },
  column: { flex: 1, minWidth: 0 },
  main: { flex: 1, minHeight: 0, paddingHorizontal: 28, paddingTop: 20, paddingBottom: 20 },
  mainCompact: { paddingHorizontal: 12, paddingTop: 12, paddingBottom: 4 },
  inner: { flex: 1, minHeight: 0, width: '100%', maxWidth: 1440, alignSelf: 'center', gap: 14 },
  work: { flex: 1, minHeight: 0, flexDirection: 'row', gap: 16 },
  workCompact: { flexDirection: 'column', gap: 8 },
  editor: {
    flex: 1,
    minWidth: 0,
    minHeight: 0,
    backgroundColor: colors.page,
    borderRadius: 24,
    borderWidth: 1,
    borderColor: colors.border,
    overflow: 'hidden',
    ...cardShadow,
  },
  focus: { flex: 1 },
  focusWide: { padding: 16 },
  editorFull: { borderRadius: 0, borderWidth: 0 },
  splash: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  splashLight: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  dictation: {
    position: 'absolute',
    bottom: 32,
    alignSelf: 'center',
    maxWidth: '80%',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: accents.magenta,
    paddingHorizontal: 20,
    paddingVertical: 12,
    borderRadius: 999,
    zIndex: 50,
    shadowColor: accents.magenta,
    shadowOpacity: 0.35,
    shadowRadius: 14,
    shadowOffset: { width: 0, height: 6 },
  },
  dictationDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: '#fff' },
  dictationText: { fontFamily: font, color: '#fff', fontSize: 14, fontWeight: '600' },
  toast: {
    position: 'absolute',
    bottom: 36,
    alignSelf: 'center',
    maxWidth: '90%',
    backgroundColor: colors.text,
    paddingHorizontal: 18,
    paddingVertical: 11,
    borderRadius: 999,
    zIndex: 60,
  },
  toastText: { fontFamily: font, color: '#fff', fontSize: 13, fontWeight: '500' },
});
