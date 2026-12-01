import {
  computeSharedInterests,
  normalizeInterests,
  selectBestCandidate,
} from '../../src/modules/matchmaking/match.algorithm';

describe('Matchmaking Algorithm', () => {
  it('normalizes and deduplicates interests', () => {
    expect(normalizeInterests([' Music ', 'music', 'CODING', 'a'])).toEqual(['music', 'coding']);
  });

  it('prioritizes candidate with highest shared interest overlap', () => {
    const selected = selectBestCandidate(
      'gst_req',
      ['coding', 'music', 'anime'],
      [
        { guestId: 'gst_early_random', interests: ['cooking'], enqueuedAt: 1000 },
        { guestId: 'gst_one_match', interests: ['music'], enqueuedAt: 2000 },
        { guestId: 'gst_two_match', interests: ['coding', 'anime'], enqueuedAt: 3000 },
      ],
      new Set()
    );
    expect(selected?.candidate.guestId).toBe('gst_two_match');
    expect(selected?.sharedInterests).toEqual(['coding', 'anime']);
  });

  it('never matches self or blocked users and falls back to oldest random stranger', () => {
    const selected = selectBestCandidate(
      'gst_req',
      ['coding'],
      [
        { guestId: 'gst_req', interests: ['coding'], enqueuedAt: 500 },
        { guestId: 'gst_blocked', interests: ['coding'], enqueuedAt: 900 },
        { guestId: 'gst_random_oldest', interests: ['travel'], enqueuedAt: 1200 },
      ],
      new Set(['gst_blocked'])
    );
    expect(selected?.candidate.guestId).toBe('gst_random_oldest');
    expect(computeSharedInterests(['music', 'tech'], ['tech', 'books'])).toEqual(['tech']);
  });
});