import React from 'react';
import { Image, Pressable, StyleSheet, Text, View } from 'react-native';

import { ecosystemByKey } from '../state/ecosystems';
import { useWorkspace } from '../state/Workspace';
import { accents, colors, font, headingFont } from '../theme';
import { hv } from './hover';
import { Icon } from './Icon';

/** Estado vacío cálido: ilustración, frase y una acción clara. */
export function EmptyPage() {
  const ws = useWorkspace();
  const notebook = ws.notebooks.find((n) => n.id === ws.selection.notebookId);
  const section = ws.sections.find((s) => s.id === ws.selection.sectionId);
  const image = ecosystemByKey(notebook?.ecosystem)?.header.image;

  const { title, text, action, run } = !notebook
    ? { title: 'Aún no tienes blocs', text: 'Crea tu primer bloc de notas para empezar.', action: 'Crear bloc', run: () => ws.createNotebook() }
    : !section
      ? { title: 'Este bloc no tiene separadores', text: 'Los separadores ordenan tus páginas por tema.', action: 'Nuevo separador', run: () => ws.createSection(notebook.id) }
      : { title: `«${section.name}» está vacío`, text: 'Escribe, dicta o dibuja: todo empieza con una página.', action: 'Nueva página', run: () => ws.createPage({ sectionId: section.id }) };

  return (
    <View style={styles.wrap}>
      {image ? (
        <Image source={image} style={styles.image} resizeMode="contain" />
      ) : (
        <View style={styles.bubble}>
          <Icon name="notebook-heart-outline" size={40} color={accents.violet} />
        </View>
      )}
      <Text style={styles.title}>{title}</Text>
      <Text style={styles.text}>{text}</Text>
      <Pressable onPress={() => void run()} style={hv(({ hovered }) => [styles.btn, hovered && { backgroundColor: colors.brandHover }])}>
        <Icon name="plus" size={18} color="#fff" />
        <Text style={styles.btnText}>{action}</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24, gap: 8 },
  image: { width: 170, height: 150, opacity: 0.95, marginBottom: 8 },
  bubble: { width: 88, height: 88, borderRadius: 44, backgroundColor: '#EDE3F7', alignItems: 'center', justifyContent: 'center', marginBottom: 8 },
  title: { fontFamily: headingFont, fontSize: 20, fontWeight: '700', color: colors.text, textAlign: 'center' },
  text: { fontFamily: font, fontSize: 14, color: colors.textMuted, textAlign: 'center', maxWidth: 360, lineHeight: 20 },
  btn: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 10, backgroundColor: accents.violet, paddingHorizontal: 20, paddingVertical: 12, borderRadius: 999 },
  btnText: { fontFamily: font, fontSize: 14, fontWeight: '700', color: '#fff' },
});
