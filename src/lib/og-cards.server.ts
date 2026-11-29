import { OG_H, OG_W, drawCover, drawWordmark, fillPurple, fitText, genericCard, loadFonts, loadImage, newCard, setFont, toPng } from './og-card.server';

/** Profile link card: avatar left, name and @username right, wordmark. No counts. */
export async function profileCard(p: { name: string; username: string | null; avatarUrl: string | null }): Promise<Uint8Array> {
  const [, avatar] = await Promise.all([loadFonts(), loadImage(p.avatarUrl)]);
  const { bmp, ctx } = newCard();
  fillPurple(ctx);
  const size = 366, x = 82, y = 132, ring = 14;
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  ctx.beginPath(); ctx.arc(x + size / 2, y + size / 2, size / 2 + ring, 0, Math.PI * 2); ctx.closePath(); ctx.fill();
  if (avatar) drawCover(ctx, avatar, x, y, size, size, true);
  else {
    ctx.fillStyle = '#6D28D9';
    ctx.beginPath(); ctx.arc(x + size / 2, y + size / 2, size / 2, 0, Math.PI * 2); ctx.closePath(); ctx.fill();
    setFont(ctx, 800, 170);
    const letter = p.name.trim().charAt(0).toUpperCase() || 'P';
    const w = ctx.measureText(letter).width;
    ctx.fillStyle = '#FFFFFF';
    ctx.fillText(letter, x + size / 2 - w / 2, y + size / 2 + 62);
  }
  const textX = x + size + ring + 60;
  const maxW = OG_W - textX - 60;
  ctx.fillStyle = '#FFFFFF';
  setFont(ctx, 800, 88);
  ctx.fillText(fitText(ctx, p.name, maxW), textX, p.username ? 300 : 340);
  if (p.username) {
    setFont(ctx, 500, 56);
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    ctx.fillText(fitText(ctx, `@${p.username}`, maxW), textX, 380);
  }
  drawWordmark(ctx, OG_W - 55, OG_H - 46, 64);
  return toPng(bmp);
}

/** Workout link card: dark, WORKOUT label, name, three exercise lines, first exercise image right. */
export async function workoutCard(w: { name: string; lines: string[]; imageUrl: string | null }): Promise<Uint8Array> {
  const [, image] = await Promise.all([loadFonts(), loadImage(w.imageUrl)]);
  const { bmp, ctx } = newCard();
  ctx.fillStyle = '#141218';
  ctx.fillRect(0, 0, OG_W, OG_H);
  const imgW = image ? 435 : 0;
  if (image) {
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(OG_W - imgW, 0, imgW, OG_H);
    drawCover(ctx, image, OG_W - imgW, 0, imgW, OG_H);
    ctx.fillStyle = 'rgba(20,18,24,0.10)';
    ctx.fillRect(OG_W - imgW, 0, imgW, OG_H);
    // Soft scrims drawn as 1px strips (eased) so there are no visible box edges.
    const ease = (t: number) => t * t * (3 - 2 * t);
    const top = Math.round(OG_H * 0.55);
    for (let y = top; y < OG_H; y++) {
      ctx.fillStyle = `rgba(20,18,24,${(0.75 * ease((y - top) / (OG_H - top))).toFixed(3)})`;
      ctx.fillRect(OG_W - imgW, y, imgW, 1);
    }
    const fade = 110;
    for (let i = 0; i < fade; i++) {
      ctx.fillStyle = `rgba(20,18,24,${(1 - ease(i / fade)).toFixed(3)})`;
      ctx.fillRect(OG_W - imgW + i, 0, 1, OG_H);
    }
  }
  const x = 74, maxW = OG_W - imgW - x - 50;
  setFont(ctx, 800, 50);
  ctx.fillStyle = '#A78BFA';
  let cx = x;
  for (const ch of 'WORKOUT') { ctx.fillText(ch, cx, 124); cx += ctx.measureText(ch).width + 3; }
  setFont(ctx, 800, 96);
  ctx.fillStyle = '#FFFFFF';
  ctx.fillText(fitText(ctx, w.name, maxW), x, 236);
  setFont(ctx, 500, 48);
  ctx.fillStyle = '#D6D3D1';
  w.lines.slice(0, 3).forEach((line, i) => ctx.fillText(fitText(ctx, line, maxW), x, 350 + i * 85));
  drawWordmark(ctx, OG_W - 46, OG_H - 41, 64);
  return toPng(bmp);
}

export { genericCard };
