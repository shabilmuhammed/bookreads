/** Sharp enough for the largest cover on a phone or a large screen, and quick to send. */
const MAX_WIDTH = 800;
const MAX_HEIGHT = 1200;

/**
 * Turns a photo or picture file into a cover: turned the right way up, shrunk, and saved as
 * a JPEG. Drawing it afresh also leaves out what a camera hides in the file, such as where
 * the photo was taken.
 */
export async function coverFromFile(file: File): Promise<Blob> {
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    const { naturalWidth: w, naturalHeight: h } = img;
    if (!w || !h) throw new Error('no size');
    const scale = Math.min(1, MAX_WIDTH / w, MAX_HEIGHT / h);
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(w * scale));
    canvas.height = Math.max(1, Math.round(h * scale));
    const ctx = canvas.getContext('2d')!;
    // A JPEG has no see-through parts; without this they would turn black.
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    const jpeg = await new Promise<Blob | null>((done) => canvas.toBlob(done, 'image/jpeg', 0.86));
    if (!jpeg) throw new Error('no picture');
    return jpeg;
  } catch {
    throw new Error('That file could not be opened as a picture. Try a JPEG or PNG.');
  } finally {
    URL.revokeObjectURL(url);
  }
}
