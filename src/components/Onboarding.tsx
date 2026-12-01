import { LinearGradient } from 'expo-linear-gradient';
import React, { createContext, useCallback, useContext, useState } from 'react';
import { Image, type ImageSourcePropType, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { useAuth } from '../state/Auth';
import { useWorkspace } from '../state/Workspace';
import { accents, colors, font, headingFont } from '../theme';
import { hv } from './hover';
import { Icon, type IconName } from './Icon';

interface Slide {
  eyebrow: string;
  title: string;
  text: string;
  image: ImageSourcePropType;
  gradient: [string, string, string];
  points?: { icon: IconName; text: string }[];
}

const SLIDES: Slide[] = [
  {
    eyebrow: 'Lo principal',
    title: 'Vacía tu mente',
    text: 'En la Descarga escribes o dictas todo lo que tienes en la cabeza, sin orden. La app lo separa y lo lleva a cada ecosistema.',
    image: require('../../assets/modules/descarga.png'),
    gradient: [accents.lila, accents.violet, accents.magenta],
    points: [
      { icon: 'wallet-outline', text: '«Le debo 20.000 a mi mamá» → Finanzas › Deudas' },
      { icon: 'chef-hat', text: '«Quiero hacer un cheesecake» → Recetas, con la receta' },
      { icon: 'calendar-month-outline', text: '«El viernes a las 3 tengo cita» → Planeador › Agenda' },
    ],
  },
  {
    eyebrow: 'Sin fecha todavía',
    title: 'Lo pendiente espera',
    text: 'Las reuniones o citas sin fecha quedan «Por agendar» en la Descarga. Cuando sepas el día y la hora, agéndalas y pasan al Planeador.',
    image: require('../../assets/modules/planeador.png'),
    gradient: [accents.violet, accents.violet, accents.lila],
  },
  {
    eyebrow: 'Tu espacio',
    title: 'Tus ecosistemas',
    text: 'Cada bloc del menú es un área de tu vida: Finanzas, Hogar, Bienestar… Dentro tiene separadores (las pestañas) y páginas para escribir lo que quieras.',
    image: require('../../assets/modules/hogar.png'),
    gradient: [accents.teal, accents.sage, accents.teal],
  },
  {
    eyebrow: 'A tu manera',
    title: 'Escribe como quieras',
    text: 'En cualquier página puedes:',
    image: require('../../assets/modules/habitos.png'),
    gradient: [accents.orange, '#DF6875', accents.magenta],
    points: [
      { icon: 'keyboard-outline', text: 'Escribir: haz clic en cualquier parte de la página.' },
      { icon: 'microphone-outline', text: 'Dictar: pulsa el micrófono y habla.' },
      { icon: 'draw', text: 'Dibujar con lápiz o dedo: abre «Dibujar».' },
    ],
  },
  {
    eyebrow: '¡Listo!',
    title: 'Empieza por la Descarga',
    text: 'Puedes volver a ver este recorrido cuando quieras desde tu perfil (el círculo con tu inicial, arriba a la derecha).',
    image: require('../../assets/modules/inicio.png'),
    gradient: [accents.lila, accents.violet, accents.magenta],
  },
];

interface TutorialValue {
  open: boolean;
  /** step: -1 muestra la pregunta inicial (ver o saltar); 0 empieza directo el recorrido. */
  show(step?: number): void;
}

const Ctx = createContext<TutorialValue | null>(null);

export function TutorialProvider({ children }: { children: React.ReactNode }) {
  const [step, setStep] = useState<number | null>(null);
  const show = useCallback((s = -1) => setStep(s), []);
  return (
    <Ctx.Provider value={{ open: step !== null, show }}>
      {children}
      {step !== null && <Onboarding step={step} setStep={setStep} />}
    </Ctx.Provider>
  );
}

export function useTutorial() {
  const v = useContext(Ctx);
  if (!v) throw new Error('useTutorial fuera de TutorialProvider');
  return v;
}

/** Recorrido de bienvenida: la primera vez se puede ver o saltar. */
function Onboarding({ step, setStep }: { step: number; setStep(s: number | null): void }) {
  const auth = useAuth();
  const ws = useWorkspace();

  const finish = (goToDescarga: boolean) => {
    setStep(null);
    void auth.markTutorialSeen();
    const descarga = ws.notebookByEcosystem('descarga');
    if (goToDescarga && descarga) void ws.openNotebookHome(descarga.id);
  };

  if (step < 0) {
    return (
      <View style={styles.layer}>
        <View style={styles.card}>
          <LinearGradient colors={[accents.lila, accents.violet, accents.magenta]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.banner}>
            <View style={styles.blob} />
            <Image source={require('../../assets/modules/inicio.png')} style={styles.bannerImage} resizeMode="contain" />
          </LinearGradient>
          <View style={styles.body}>
            <Text style={styles.eyebrow}>TE DAMOS LA BIENVENIDA</Text>
            <Text style={styles.title}>Tu vida, en orden</Text>
            <Text style={styles.text}>¿Quieres un recorrido de un minuto para ver cómo funciona la app?</Text>
            <View style={styles.actions}>
              <Pressable onPress={() => finish(true)} style={hv(({ hovered }) => [styles.ghost, hovered && { backgroundColor: colors.hover }])}>
                <Text style={styles.ghostText}>Saltar</Text>
              </Pressable>
              <Pressable onPress={() => setStep(0)} style={hv(({ hovered }) => [styles.primary, hovered && { backgroundColor: colors.brandHover }])}>
                <Icon name="play-circle-outline" size={18} color="#fff" />
                <Text style={styles.primaryText}>Ver tutorial</Text>
              </Pressable>
            </View>
          </View>
        </View>
      </View>
    );
  }

  const slide = SLIDES[step];
  const last = step === SLIDES.length - 1;

  return (
    <View style={styles.layer}>
      <View style={styles.card}>
        <LinearGradient colors={slide.gradient} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.banner}>
          <View style={styles.blob} />
          <Pressable onPress={() => finish(false)} style={styles.skip} accessibilityLabel="Saltar tutorial">
            <Text style={styles.skipText}>Saltar</Text>
          </Pressable>
          <Image source={slide.image} style={styles.bannerImage} resizeMode="contain" />
        </LinearGradient>
        <ScrollView style={{ maxHeight: 320 }} contentContainerStyle={styles.body}>
          <Text style={styles.eyebrow}>{slide.eyebrow.toUpperCase()}</Text>
          <Text style={styles.title}>{slide.title}</Text>
          <Text style={styles.text}>{slide.text}</Text>
          {slide.points?.map((p) => (
            <View key={p.text} style={styles.point}>
              <View style={styles.pointIcon}>
                <Icon name={p.icon} size={16} color={accents.violet} />
              </View>
              <Text style={styles.pointText}>{p.text}</Text>
            </View>
          ))}
        </ScrollView>
        <View style={styles.footer}>
          <View style={styles.dots}>
            {SLIDES.map((_, i) => (
              <View key={i} style={[styles.dot, i === step && styles.dotActive]} />
            ))}
          </View>
          <View style={{ flex: 1 }} />
          {step > 0 && (
            <Pressable onPress={() => setStep(step - 1)} style={hv(({ hovered }) => [styles.ghost, hovered && { backgroundColor: colors.hover }])}>
              <Text style={styles.ghostText}>Atrás</Text>
            </Pressable>
          )}
          <Pressable
            onPress={() => (last ? finish(true) : setStep(step + 1))}
            style={hv(({ hovered }) => [styles.primary, hovered && { backgroundColor: colors.brandHover }])}
          >
            <Text style={styles.primaryText}>{last ? 'Ir a la Descarga' : 'Siguiente'}</Text>
            <Icon name={last ? 'brain' : 'arrow-right'} size={18} color="#fff" />
          </Pressable>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  layer: {
    position: 'absolute',
    left: 0,
    right: 0,
    top: 0,
    bottom: 0,
    zIndex: 80,
    backgroundColor: 'rgba(50,39,72,0.45)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 16,
  },
  card: {
    width: '100%',
    maxWidth: 520,
    backgroundColor: colors.card,
    borderRadius: 32,
    overflow: 'hidden',
    shadowColor: accents.violet,
    shadowOpacity: 0.25,
    shadowRadius: 30,
    shadowOffset: { width: 0, height: 14 },
    elevation: 12,
  },
  banner: { height: 190, alignItems: 'center', justifyContent: 'flex-end', overflow: 'hidden' },
  blob: { position: 'absolute', width: 220, height: 220, borderRadius: 110, right: -60, top: -80, backgroundColor: 'rgba(255,255,255,0.12)' },
  bannerImage: { width: 200, height: 170, marginBottom: -6 },
  skip: { position: 'absolute', top: 14, right: 16, paddingHorizontal: 12, paddingVertical: 6, borderRadius: 999, backgroundColor: 'rgba(255,255,255,0.22)' },
  skipText: { fontFamily: font, fontSize: 13, fontWeight: '700', color: '#fff' },
  body: { paddingHorizontal: 26, paddingTop: 20, paddingBottom: 8, gap: 6 },
  eyebrow: { fontFamily: font, fontSize: 11, fontWeight: '700', letterSpacing: 1.4, color: accents.violet },
  title: { fontFamily: headingFont, fontSize: 26, fontWeight: '700', color: colors.text },
  text: { fontFamily: font, fontSize: 15, lineHeight: 22, color: colors.textMuted },
  point: { flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 6 },
  pointIcon: { width: 30, height: 30, borderRadius: 10, backgroundColor: '#EDE3F7', alignItems: 'center', justifyContent: 'center' },
  pointText: { fontFamily: font, fontSize: 14, color: colors.text, flex: 1 },
  actions: { flexDirection: 'row', justifyContent: 'flex-end', gap: 10, marginTop: 18, marginBottom: 14 },
  footer: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 22, paddingTop: 12, paddingBottom: 20 },
  dots: { flexDirection: 'row', gap: 6 },
  dot: { width: 8, height: 8, borderRadius: 4, backgroundColor: colors.border },
  dotActive: { width: 22, backgroundColor: accents.violet },
  primary: { flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: accents.violet, paddingHorizontal: 20, paddingVertical: 12, borderRadius: 999 },
  primaryText: { fontFamily: font, fontSize: 14, fontWeight: '700', color: '#fff' },
  ghost: { paddingHorizontal: 18, paddingVertical: 12, borderRadius: 999, borderWidth: 1, borderColor: colors.border },
  ghostText: { fontFamily: font, fontSize: 14, fontWeight: '600', color: colors.textMuted },
});
