import { describe, expect, it } from 'vitest';
import { dragOffset, dragOpacity, dragOutcome, openFrom, viewPhotoLabel } from '../photo-viewer';

describe('expanded profile photo', () => {
  it('labels the avatar button for you and for someone else', () => {
    expect(viewPhotoLabel(null)).toBe('View your photo');
    expect(viewPhotoLabel('  ')).toBe('View your photo');
    expect(viewPhotoLabel('Maya')).toBe("View Maya's photo");
  });

  it('closes on a tap or a long swipe down, and snaps back otherwise', () => {
    expect(dragOutcome(0, 0)).toBe('close');
    expect(dragOutcome(4, 5)).toBe('close');
    expect(dragOutcome(0, 80)).toBe('close');
    expect(dragOutcome(30, 140)).toBe('close');
    expect(dragOutcome(0, 79)).toBe('stay');
    expect(dragOutcome(0, -120)).toBe('stay');
    expect(dragOutcome(60, 0)).toBe('stay');
  });

  it('follows the finger downward only and keeps the backdrop visible', () => {
    expect(dragOffset(-50)).toBe(0);
    expect(dragOffset(50)).toBe(50);
    expect(dragOpacity(0)).toBe(1);
    expect(dragOpacity(-200)).toBe(1);
    expect(dragOpacity(200)).toBe(0.5);
    expect(dragOpacity(2000)).toBe(0.4);
  });

  it('starts the animation from the page avatar', () => {
    // 84px avatar at (20, 66) on a 390x844 screen: circle is 300px, centered at (195, 422).
    expect(openFrom({ left: 20, top: 66, width: 84, height: 84 }, { width: 390, height: 844 }))
      .toEqual({ x: 62 - 195, y: 108 - 422, scale: 84 / 300, size: 300 });
    // Narrow screens cap the circle at 80% of the width.
    expect(openFrom(null, { width: 320, height: 568 }).size).toBe(256);
    expect(openFrom(null, { width: 390, height: 844 })).toMatchObject({ x: 0, y: 0 });
  });
});
