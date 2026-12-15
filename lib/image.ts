export const MAX_PROOF_DATA_URL_LENGTH = 350_000;

function loadImage(file: File): Promise<{
  source: CanvasImageSource;
  width: number;
  height: number;
  cleanup: () => void;
}> {
  if (typeof createImageBitmap === "function") {
    return createImageBitmap(file).then((bmp) => ({
      source: bmp,
      width: bmp.width,
      height: bmp.height,
      cleanup: () => bmp.close(),
    }));
  }
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () =>
      resolve({
        source: img,
        width: img.naturalWidth,
        height: img.naturalHeight,
        cleanup: () => URL.revokeObjectURL(url),
      });
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error("Could not read that image file."));
    };
    img.src = url;
  });
}

function encodeCanvas(
  canvas: HTMLCanvasElement,
  mime: "image/webp" | "image/jpeg",
  quality: number,
) {
  const url = canvas.toDataURL(mime, quality);
  // Browsers without WebP encoding fall back to image/png; treat non-matching prefix as unsupported.
  return url.startsWith(`data:${mime};base64,`) ? url : null;
}

export async function compressProofPhoto(file: File): Promise<string> {
  if (!file.type.startsWith("image/")) {
    throw new Error("Choose an image file (PNG, JPG, or WebP).");
  }
  if (file.size > 20 * 1024 * 1024) {
    throw new Error("Image is too large. Choose one under 20 MB.");
  }
  const { source, width, height, cleanup } = await loadImage(file);
  try {
    if (!width || !height) throw new Error("Image has invalid dimensions.");
    const canvas = document.createElement("canvas");
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("Browser canvas is unavailable.");

    for (const maxSide of [1200, 900, 640]) {
      const scale = Math.min(1, maxSide / Math.max(width, height));
      canvas.width = Math.max(1, Math.round(width * scale));
      canvas.height = Math.max(1, Math.round(height * scale));
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(source, 0, 0, canvas.width, canvas.height);

      for (const quality of [0.8, 0.65, 0.5, 0.35]) {
        const webp = encodeCanvas(canvas, "image/webp", quality);
        const jpeg = encodeCanvas(canvas, "image/jpeg", quality);
        const best =
          webp && jpeg
            ? webp.length <= jpeg.length
              ? webp
              : jpeg
            : webp ?? jpeg;
        if (best && best.length <= MAX_PROOF_DATA_URL_LENGTH) {
          return best;
        }
      }
    }
    throw new Error("Could not compress that photo small enough. Try cropping it.");
  } finally {
    cleanup();
  }
}
