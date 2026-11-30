/** Reduce imágenes grandes antes de guardarlas (máx. 1600 px por lado). */
export async function prepareImage(file: Blob, maxSide = 1600): Promise<{ blob: Blob; mime: string; width: number; height: number }> {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('No se pudo leer la imagen.'));
      el.src = url;
    });
    const { naturalWidth: w, naturalHeight: h } = img;
    const scale = Math.min(1, maxSide / Math.max(w, h));
    if (file.type === 'image/gif' || (scale === 1 && file.size < 700_000)) {
      return { blob: file, mime: file.type || 'image/png', width: w, height: h };
    }
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(w * scale);
    canvas.height = Math.round(h * scale);
    const ctx = canvas.getContext('2d');
    if (!ctx) return { blob: file, mime: file.type, width: w, height: h };
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    const keepAlpha = file.type === 'image/png' || file.type === 'image/webp';
    const mime = keepAlpha ? 'image/png' : 'image/jpeg';
    const blob = await new Promise<Blob>((resolve, reject) =>
      canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('No se pudo comprimir la imagen.'))), mime, 0.86),
    );
    return { blob, mime, width: canvas.width, height: canvas.height };
  } finally {
    URL.revokeObjectURL(url);
  }
}
