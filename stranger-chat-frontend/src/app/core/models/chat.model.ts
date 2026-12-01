export interface ChatMessage {
  id: string;
  conversationId: string;
  clientMessageId: string;
  senderId: string;
  content: string;
  messageType: 'text' | 'system';
  createdAt: string;
  deliveryState?: 'sending' | 'delivered' | 'failed';
}
export interface ConversationDetails {
  id: string;
  mode: 'text' | 'video';
  status: 'active' | 'ended' | 'terminated_by_moderation';
  matchedInterests: string[];
  startedAt: string;
  endedAt: string | null;
  peer: { guestId: string; nickname: string; avatarSeed: string; online: boolean };
}