import { ConversationMode } from '../chat/conversation.model';

export interface MatchFindRequest {
  mode: ConversationMode;
  interests?: string[];
}

export interface MatchCandidate {
  guestId: string;
  interests: string[];
  enqueuedAt: number;
}

export interface MatchFoundPeer {
  guestId: string;
  nickname: string;
  avatarSeed: string;
}

export interface MatchFoundPayload {
  conversationId: string;
  mode: ConversationMode;
  peer: MatchFoundPeer;
  sharedInterests: string[];
  isInitiator: boolean;
}

export interface MatchResult {
  status: 'waiting' | 'matched';
  conversationId?: string;
  queueSize?: number;
  mode: ConversationMode;
  timeoutMs: number;
  sharedInterests?: string[];
  partnerGuestId?: string;
}