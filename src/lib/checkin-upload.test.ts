import { describe, expect, it } from 'vitest';
import { checkInUploadError, checkInUploadPath } from './checkin-upload';

describe('check-in uploads', () => {
  it('puts crewless uploads under the member, without a crew', () => {
    expect(checkInUploadPath(null, 'member-id', 'clip.webm')).toBe('member-id/solo/clip.webm');
  });
  it('preserves the exact existing crew path', () => {
    expect(checkInUploadPath('crew-id', 'member-id', 'member-id-checkin-123.webm')).toBe('crew-id/member-id-checkin-123.webm');
  });
  it('does not blame permission failures on the network', () => {
    expect(checkInUploadError(new Error('new row violates row-level security policy'), true)).toContain("don't have permission");
    expect(checkInUploadError(new Error('new row violates row-level security policy'), true)).not.toContain('connection');
  });
  it('explains size errors instead of blaming the network', () => {
    expect(checkInUploadError({ message: 'Payload too large' }, true)).toContain('too large');
  });
  it('keeps unknown failure details instead of blaming the network', () => {
    expect(checkInUploadError(new Error('Storage is temporarily unavailable.'), true)).toContain('Storage is temporarily unavailable.');
  });
  it('explains real network errors', () => {
    expect(checkInUploadError(new TypeError('Failed to fetch'), true)).toContain('connection failed');
  });
});