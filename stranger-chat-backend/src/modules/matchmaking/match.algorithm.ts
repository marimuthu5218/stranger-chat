import { MatchCandidate } from './match.types';

export function normalizeInterests(interests: string[] | undefined): string[] {
  if (!interests || interests.length === 0) return [];
  return Array.from(
    new Set(
      interests.map((tag) => tag.trim().toLowerCase()).filter((tag) => tag.length >= 2 && tag.length <= 24)
    )
  ).slice(0, 10);
}

export function computeSharedInterests(a: string[], b: string[]): string[] {
  if (a.length === 0 || b.length === 0) return [];
  const setB = new Set(b);
  return a.filter((tag) => setB.has(tag));
}

export interface SelectedCandidate {
  candidate: MatchCandidate;
  sharedInterests: string[];
}

export function selectBestCandidate(
  requesterId: string,
  requesterInterests: string[],
  candidates: MatchCandidate[],
  blockedIds: Set<string>
): SelectedCandidate | null {
  let bestInterestMatch: SelectedCandidate | null = null;
  let oldestRandomMatch: MatchCandidate | null = null;

  for (const candidate of candidates) {
    if (candidate.guestId === requesterId || blockedIds.has(candidate.guestId)) continue;
    if (!oldestRandomMatch || candidate.enqueuedAt < oldestRandomMatch.enqueuedAt) {
      oldestRandomMatch = candidate;
    }
    const shared = computeSharedInterests(requesterInterests, candidate.interests);
    if (shared.length > 0) {
      if (
        !bestInterestMatch ||
        shared.length > bestInterestMatch.sharedInterests.length ||
        (shared.length === bestInterestMatch.sharedInterests.length &&
          candidate.enqueuedAt < bestInterestMatch.candidate.enqueuedAt)
      ) {
        bestInterestMatch = { candidate, sharedInterests: shared };
      }
    }
  }

  if (bestInterestMatch) return bestInterestMatch;
  if (oldestRandomMatch) return { candidate: oldestRandomMatch, sharedInterests: [] };
  return null;
}