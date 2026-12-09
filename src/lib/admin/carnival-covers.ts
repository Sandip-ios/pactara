/** One-time cover tool. Never include Rio or infer a crew from a partial name. */
export const CARNIVAL_COVERS = [
  ['aruba', 'Aruba'], ['curacao', 'Curaçao'], ['trinidad', 'Trinidad'],
  ['dominica', 'Dominica'], ['jamaica', 'Jamaica'], ['st-thomas', 'St. Thomas'],
  ['cayman', 'Cayman'], ['bahamas', 'Bahamas'], ['bermuda', 'Bermuda'],
  ['st-vincent', 'St. Vincent'], ['saint-lucia', 'Saint Lucia'], ['toronto', 'Toronto'],
  ['barbados', 'Barbados'], ['antigua', 'Antigua'], ['grenada', 'Grenada'],
  ['miami', 'Miami'], ['tobago', 'Tobago'],
].map(([key, place]) => ({ key: key ?? '', name: `Carnival Ready: ${place} 2027` }));

export type CarnivalCrew = {
  id: string; name: string; owner_id: string; is_public: boolean;
  ended_at: string | null; cover_path: string | null;
};
export type CarnivalCoverResult = {
  name: string;
  status: 'applied' | 'skipped (already has cover)' | 'not found' | 'skipped (multiple matches)' | 'error';
  detail?: string;
};

export function matchCarnivalCrew(name: string, ownerIds: string[], crews: CarnivalCrew[]):
  { crew: CarnivalCrew; status: 'ready' } | { status: 'not found' | 'skipped (already has cover)' | 'skipped (multiple matches)' } {
  // Refuse an ambiguous Pactara account as well as an ambiguous crew.
  if (ownerIds.length !== 1) return { status: 'not found' };
  const matches = crews.filter(c => c.name === name && c.owner_id === ownerIds[0] && c.is_public && c.ended_at === null);
  if (!matches.length) return { status: 'not found' };
  if (matches.length > 1) return { status: 'skipped (multiple matches)' };
  const crew = matches[0];
  if (!crew) return { status: 'not found' };
  return crew.cover_path ? { status: 'skipped (already has cover)' } : { status: 'ready', crew };
}