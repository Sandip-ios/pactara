import { describe, expect, it } from 'vitest';
import { CARNIVAL_COVERS, matchCarnivalCrew, type CarnivalCrew } from '../admin/carnival-covers';

const name = 'Carnival Ready: Aruba 2027';
const crew: CarnivalCrew = { id: 'aruba', name, owner_id: 'pactara', is_public: true, ended_at: null, cover_path: null };

describe('one-time Carnival cover matching', () => {
  it('maps all 17 exact crew names and leaves Rio out', () => {
    expect(CARNIVAL_COVERS.map(c => [c.key, c.name])).toEqual([
      ['aruba', 'Carnival Ready: Aruba 2027'], ['curacao', 'Carnival Ready: Curaçao 2027'],
      ['trinidad', 'Carnival Ready: Trinidad 2027'], ['dominica', 'Carnival Ready: Dominica 2027'],
      ['jamaica', 'Carnival Ready: Jamaica 2027'], ['st-thomas', 'Carnival Ready: St. Thomas 2027'],
      ['cayman', 'Carnival Ready: Cayman 2027'], ['bahamas', 'Carnival Ready: Bahamas 2027'],
      ['bermuda', 'Carnival Ready: Bermuda 2027'], ['st-vincent', 'Carnival Ready: St. Vincent 2027'],
      ['saint-lucia', 'Carnival Ready: Saint Lucia 2027'], ['toronto', 'Carnival Ready: Toronto 2027'],
      ['barbados', 'Carnival Ready: Barbados 2027'], ['antigua', 'Carnival Ready: Antigua 2027'],
      ['grenada', 'Carnival Ready: Grenada 2027'], ['miami', 'Carnival Ready: Miami 2027'],
      ['tobago', 'Carnival Ready: Tobago 2027'],
    ]);
  });
  it('accepts exactly one public active crew owned by Pactara', () => {
    expect(matchCarnivalCrew(name, ['pactara'], [crew])).toEqual({ status: 'ready', crew });
  });
  it.each([
    { ...crew, name: 'Carnival Ready: Aruba 2027 ' },
    { ...crew, name: 'Carnival Ready: Aruba 2026' },
    { ...crew, owner_id: 'founder' },
    { ...crew, is_public: false },
    { ...crew, ended_at: '2026-12-09T01:55:00Z' },
  ])('does not match a crew outside the exact eligibility rules: %j', candidate => {
    expect(matchCarnivalCrew(name, ['pactara'], [candidate])).toEqual({ status: 'not found' });
  });
  it('skips missing crews', () => {
    expect(matchCarnivalCrew(name, ['pactara'], [])).toEqual({ status: 'not found' });
  });
  it('skips duplicate eligible crews even when one already has a cover', () => {
    expect(matchCarnivalCrew(name, ['pactara'], [crew, { ...crew, id: 'duplicate', cover_path: 'duplicate/photo.jpg' }]))
      .toEqual({ status: 'skipped (multiple matches)' });
  });
  it('ignores ineligible duplicates', () => {
    expect(matchCarnivalCrew(name, ['pactara'], [crew, { ...crew, id: 'private', is_public: false }]))
      .toEqual({ status: 'ready', crew });
  });
  it('skips a cover already present, including on the second tap', () => {
    expect(matchCarnivalCrew(name, ['pactara'], [{ ...crew, cover_path: 'aruba/random.jpg' }]))
      .toEqual({ status: 'skipped (already has cover)' });
  });
  it.each([{ owners: [] }, { owners: ['pactara', 'another-pactara'] }])('does not guess a missing or ambiguous Pactara owner: %j', ({ owners }) => {
    expect(matchCarnivalCrew(name, owners, [crew])).toEqual({ status: 'not found' });
  });
});