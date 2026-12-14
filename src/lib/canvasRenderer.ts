import type { DesignElement, DesignScene, ProductSnapshot } from '../types/wds';
import { formatRupiah } from './seedData';

function loadImage(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

function wrapTextLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number
): string[] {
  const words = text.split(/\s+/);
  const lines: string[] = [];
  let current = '';

  for (const word of words) {
    const test = current ? `${current} ${word}` : word;
    if (ctx.measureText(test).width > maxWidth && current) {
      lines.push(current);
      current = word;
    } else {
      current = test;
    }
  }
  if (current) lines.push(current);
  return lines;
}

export async function renderSceneToPngDataUrl(
  scene: DesignScene,
  width: number,
  height: number,
  snapshots: ProductSnapshot[]
): Promise<string> {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';

  // Base background
  ctx.fillStyle = scene.backgroundColor || '#143B2B';
  ctx.fillRect(0, 0, width, height);

  if (scene.backgroundImageUrl) {
    const bgImg = await loadImage(scene.backgroundImageUrl);
    if (bgImg) {
      const scale = Math.max(width / bgImg.width, height / bgImg.height);
      const dw = bgImg.width * scale;
      const dh = bgImg.height * scale;
      ctx.drawImage(bgImg, (width - dw) / 2, (height - dh) / 2, dw, dh);

      // Contrast scrim for text legibility
      const grad = ctx.createLinearGradient(0, 0, width, 0);
      grad.addColorStop(0, 'rgba(14, 38, 28, 0.86)');
      grad.addColorStop(0.65, 'rgba(14, 38, 28, 0.55)');
      grad.addColorStop(1, 'rgba(14, 38, 28, 0.35)');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, width, height);
    }
  }

  const ordered = [...scene.elements].sort((a, b) => a.zIndex - b.zIndex);

  for (const el of ordered) {
    await drawElement(ctx, el, snapshots);
  }

  return canvas.toDataURL('image/png');
}

async function drawElement(
  ctx: CanvasRenderingContext2D,
  el: DesignElement,
  snapshots: ProductSnapshot[]
): Promise<void> {
  ctx.save();
  ctx.globalAlpha = Math.max(0, Math.min(1, el.opacity ?? 1));

  const cx = el.x + el.width / 2;
  const cy = el.y + el.height / 2;
  if (el.rotation) {
    ctx.translate(cx, cy);
    ctx.rotate((el.rotation * Math.PI) / 180);
    ctx.translate(-cx, -cy);
  }

  if (el.type === 'shape') {
    ctx.fillStyle = el.backgroundColor || '#C9A45C';
    drawRoundedRect(ctx, el.x, el.y, el.width, el.height, el.borderRadius ?? 0);
    ctx.fill();
  } else if (el.type === 'image' && el.imageUrl) {
    const img = await loadImage(el.imageUrl);
    drawRoundedRect(ctx, el.x, el.y, el.width, el.height, el.borderRadius ?? 16);
    ctx.clip();
    if (img) {
      const scale = Math.max(el.width / img.width, el.height / img.height);
      const dw = img.width * scale;
      const dh = img.height * scale;
      ctx.drawImage(img, el.x + (el.width - dw) / 2, el.y + (el.height - dh) / 2, dw, dh);
    } else {
      ctx.fillStyle = '#1D4A36';
      ctx.fillRect(el.x, el.y, el.width, el.height);
    }
  } else if (el.type === 'price_badge') {
    const snap = el.productId
      ? snapshots.find((s) => s.productId === el.productId)
      : undefined;
    const priceLabel = snap
      ? `${formatRupiah(snap.promoPrice ?? snap.price)} / ${snap.unit}`
      : el.text || 'Rp5.000';

    ctx.fillStyle = el.backgroundColor || '#C9A45C';
    drawRoundedRect(ctx, el.x, el.y, el.width, el.height, el.borderRadius ?? 16);
    ctx.fill();

    ctx.fillStyle = el.color || '#143B2B';
    const fontSize = el.fontSize || 40;
    ctx.font = `${el.fontWeight || '800'} ${fontSize}px "Plus Jakarta Sans", sans-serif`;
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'center';

    if (snap && snap.promoPrice != null) {
      ctx.font = `600 22px "DM Sans", sans-serif`;
      const oldText = formatRupiah(snap.price);
      ctx.globalAlpha = 0.72;
      ctx.fillText(oldText, el.x + el.width / 2, el.y + el.height * 0.28);
      ctx.globalAlpha = el.opacity ?? 1;
      ctx.font = `${el.fontWeight || '800'} ${fontSize}px "Plus Jakarta Sans", sans-serif`;
      ctx.fillText(priceLabel, el.x + el.width / 2, el.y + el.height * 0.65);
    } else {
      ctx.fillText(priceLabel, el.x + el.width / 2, el.y + el.height / 2);
    }
  } else if (el.type === 'text') {
    const fontSize = el.fontSize || 32;
    const weight = el.fontWeight || '700';
    ctx.fillStyle = el.color || '#FCF9F2';
    ctx.font = `${weight} ${fontSize}px "Plus Jakarta Sans", sans-serif`;
    ctx.textBaseline = 'top';
    const align = el.align || 'left';
    ctx.textAlign = align;

    const lines = wrapTextLines(ctx, el.text || '', el.width);
    const lineHeight = fontSize * 1.2;
    const drawX =
      align === 'center' ? el.x + el.width / 2 : align === 'right' ? el.x + el.width : el.x;
    lines.forEach((line, idx) => {
      ctx.fillText(line, drawX, el.y + idx * lineHeight);
    });
  }

  ctx.restore();
}
