import { OG_H, OG_W, drawCover, drawWordmark, fillPurple, fitText, genericCard, decodeImage, loadFonts, loadImage, newCard, setFont, toPng } from './og-card.server';
import { MEAL_PLAN_GRADIENT_COLORS, type MealPlanTone } from './meal-plan-art';

/** Profile link card: avatar left, name and @username right, wordmark. No counts. */
export async function profileCard(p: { name: string; username: string | null; avatarUrl: string | null }): Promise<Uint8Array> {
  // Only the ~400px storage transform is decoded; never the full-size original.
  const [, avatar] = await Promise.all([loadFonts(), loadImage(p.avatarUrl, 'profile')]);
  if (!avatar && p.avatarUrl) console.warn('[og/profile] initial fallback: transformed avatar unavailable or undecodable');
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
  const [, image] = await Promise.all([loadFonts(), loadImage(w.imageUrl, 'workout')]);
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

/** Name lines for the meal plan card: largest size (100 down to 64) that fits in 2 lines, then truncate. */
function fitName(ctx: Parameters<typeof fitText>[0], name: string, maxW: number): { size: number; lines: string[] } {
  const words = name.trim().split(/\s+/);
  for (let size = 100; size >= 64; size -= 4) {
    setFont(ctx, 800, size);
    const lines: string[] = [];
    let cur = '';
    for (const w of words) {
      const next = cur ? `${cur} ${w}` : w;
      if (ctx.measureText(next).width <= maxW || !cur) cur = next;
      else { lines.push(cur); cur = w; }
    }
    if (cur) lines.push(cur);
    if (lines.length <= 2 && lines.every((l) => ctx.measureText(l).width <= maxW)) return { size, lines };
  }
  setFont(ctx, 800, 64);
  const first: string[] = [];
  let i = 0;
  while (i < words.length && ctx.measureText([...first, words[i]].join(' ')).width <= maxW) first.push(words[i++]!);
  return { size: 64, lines: [first.join(' ') || fitText(ctx, words[0]!, maxW), fitText(ctx, words.slice(i || 1).join(' '), maxW)].filter(Boolean) };
}

/** Meal plan link card: Discover tone and emoji. */
export const mealPlanCard = (p: { name: string; weeks: number; kcal: number; emoji: string; tone: MealPlanTone }) =>
  foodCard({ label: 'MEAL PLAN', labelColor: '#7C3AED', name: p.name, line: `${p.weeks} weeks · ${p.kcal.toLocaleString('en-US')} cal a day`, emoji: p.emoji, tone: p.tone });

/** Single meal link card (a saved meal or an imported one): the meal page's peach, never the creator's photo. */
export const mealCard = (m: { name: string; line: string; emoji: string }) =>
  foodCard({ label: 'MEAL', labelColor: '#C2410C', name: m.name, line: m.line, emoji: m.emoji, tone: 'peach-rose' });

async function foodCard(p: { label: string; labelColor: string; name: string; line: string; emoji: string; tone: MealPlanTone }): Promise<Uint8Array> {
  await loadFonts();
  const { OG_EMOJI_PNG } = await import('./meal-plans/og-emoji.server');
  const { bmp, ctx } = newCard();
  const a = (160 * Math.PI) / 180;
  const vx = Math.sin(a), vy = -Math.cos(a);
  const half = (Math.abs(OG_W * vx) + Math.abs(OG_H * vy)) / 2;
  const g = ctx.createLinearGradient(OG_W / 2 - vx * half, OG_H / 2 - vy * half, OG_W / 2 + vx * half, OG_H / 2 + vy * half);
  const colors = MEAL_PLAN_GRADIENT_COLORS[p.tone];
  g.addColorStop(0, colors[0]);
  g.addColorStop(1, colors[1]);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, OG_W, OG_H);

  const size = 330, ex = OG_W - 64 - size, ey = (OG_H - size) / 2;
  const b64 = OG_EMOJI_PNG[p.emoji] ?? OG_EMOJI_PNG['🥗'];
  const img = b64 ? decodeImage(Uint8Array.from(atob(b64), (c) => c.charCodeAt(0))) : null;
  if (img) ctx.drawImage(img, ex, ey, size, size);

  const x = 64, maxW = ex - x - 40;
  setFont(ctx, 800, 40);
  ctx.fillStyle = p.labelColor;
  let cx = x;
  for (const ch of p.label) { ctx.fillText(ch, cx, 140); cx += ctx.measureText(ch).width + 3; }
  const { size: fs, lines } = fitName(ctx, p.name, maxW);
  setFont(ctx, 800, fs);
  ctx.fillStyle = '#1C1917';
  let y = 140 + 20 + fs;
  lines.forEach((l, i) => { ctx.fillText(l, x, y); if (i < lines.length - 1) y += fs * 1.05; });
  setFont(ctx, 600, 50);
  ctx.fillStyle = '#44403C';
  ctx.fillText(fitText(ctx, p.line, maxW), x, y + 80);

  setFont(ctx, 900, 56);
  const pw = ctx.measureText('P').width;
  ctx.fillStyle = '#7C3AED'; ctx.fillText('P', x, OG_H - 52);
  ctx.fillStyle = '#1C1917'; ctx.fillText('actara', x + pw, OG_H - 52);
  return toPng(bmp);
}
