/**
 * Shrinks a camera photo to a small JPEG. Everything is kept in the browser's storage,
 * which holds about 5 MB in total, so a full-size photo must never be stored.
 */
export async function compressImageFile(
  file: File,
  maxDim = 960,
  quality = 0.8,
): Promise<{dataUrl: string; base64: string; mimeType: string}> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        let {width, height} = img;
        if (width > maxDim || height > maxDim) {
          const ratio = Math.min(maxDim / width, maxDim / height);
          width = Math.round(width * ratio);
          height = Math.round(height * ratio);
        }
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Canvas context unavailable'));
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        const dataUrl = canvas.toDataURL('image/jpeg', quality);
        const base64 = dataUrl.split(',')[1] ?? '';
        resolve({dataUrl, base64, mimeType: 'image/jpeg'});
      };
      img.onerror = () => reject(new Error('This photo could not be opened. Try a JPEG or PNG.'));
      img.src = String(reader.result);
    };
    reader.onerror = () => reject(new Error('This photo could not be read. Please try again.'));
    reader.readAsDataURL(file);
  });
}
