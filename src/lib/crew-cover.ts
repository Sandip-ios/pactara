import { shownInFindACrew, type VersionProfile } from './crew-discovery-rules';

/** Crew-wide discovery eligibility, independent of the viewer's membership. */
export function crewAccessLabel(crew: { discoverable: boolean; kind: string; ended_at: string | null; is_public?: boolean }, owner: VersionProfile) {
  // Public crews are always findable, so "Public" wins over discoverable.
  if (crew.is_public && crew.kind === 'group' && crew.ended_at === null) return { label: 'Public', icon: 'globe' } as const;
  return crew.kind === 'group' && crew.ended_at === null && shownInFindACrew(crew.discoverable, owner)
    ? { label: 'Ask to join', icon: 'user-plus' } as const
    : { label: 'Invite only', icon: 'lock' } as const;
}

/** Cover paths are always scoped to the current crew, never a supplied arbitrary path. */
export function canManageCrewCover(viewerId: string | null, ownerId: string | null) {
  return Boolean(viewerId && ownerId && viewerId === ownerId);
}
/** Presentation rules only; cover writes are rechecked on the server. `canManageCover` never adds another owner control. */
export function crewHeaderActions(isOwner: boolean, hasCover: boolean, kind: string, canManageCover = isOwner) {
  return {
    addCover: canManageCover && !hasCover,
    changeCover: canManageCover && hasCover,
    removeCover: canManageCover && hasCover,
    reportCrew: !isOwner && kind !== 'solo' && kind !== 'partner',
    invite: kind !== 'solo',
    share: kind !== 'solo',
  };
}
export function isCrewCoverPath(groupId: string, path: string) {
  return path.startsWith(`${groupId}/`) && /^[0-9a-f-]+\/[0-9a-f-]+\.jpg$/.test(path);
}
export function faceTileLayout(count: number): 'single' | 'pair' | 'trio' | 'quad' {
  return count <= 1 ? 'single' : count === 2 ? 'pair' : count === 3 ? 'trio' : 'quad';
}
export function crewCoverDimensions(width: number, height: number) {
  const scale = Math.min(1, 1600 / width);
  return { width: Math.round(width * scale), height: Math.round(height * scale) };
}
export async function resizeCrewCover(file: Blob): Promise<Blob> {
  const url = URL.createObjectURL(file);
  try {
    const image = new Image(); image.src = url;
    await image.decode();
    const size = crewCoverDimensions(image.naturalWidth, image.naturalHeight);
    const canvas = document.createElement('canvas');
    canvas.width = size.width; canvas.height = size.height;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error("Couldn't prepare this photo.");
    ctx.drawImage(image, 0, 0, size.width, size.height);
    return await new Promise<Blob>((resolve, reject) => canvas.toBlob(blob => blob ? resolve(blob) : reject(new Error("Couldn't prepare this photo.")), 'image/jpeg', 0.8));
  } finally { URL.revokeObjectURL(url); }
}
