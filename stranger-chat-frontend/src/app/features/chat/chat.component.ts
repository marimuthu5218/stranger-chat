import {
  Component,
  computed,
  DestroyRef,
  ElementRef,
  inject,
  OnDestroy,
  OnInit,
  signal,
  viewChild,
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import {
  LucideAngularModule,
  Send,
  SkipForward,
  PhoneOff,
  Ban,
  Flag,
  ShieldAlert,
  Check,
  CheckCheck,
  AlertCircle,
} from 'lucide-angular';
import { ApiService } from '../../core/services/api.service';
import { AuthService } from '../../core/services/auth.service';
import { SocketService } from '../../core/services/socket.service';
import { MatchmakingService } from '../../core/services/matchmaking.service';
import { ChatMessage, ConversationDetails } from '../../core/models/chat.model';
import { NavbarComponent } from '../../shared/components/navbar/navbar.component';
import { AvatarComponent } from '../../shared/components/avatar/avatar.component';

@Component({
  selector: 'app-chat',
  standalone: true,
  imports: [CommonModule, FormsModule, LucideAngularModule, NavbarComponent, AvatarComponent],
  templateUrl: './chat.component.html',
  styleUrl: './chat.component.scss',
})
export class ChatComponent implements OnInit, OnDestroy {
  private readonly messageViewport = viewChild<ElementRef<HTMLDivElement>>('messageViewport');

  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly api = inject(ApiService);
  readonly auth = inject(AuthService);
  readonly socket = inject(SocketService);
  private readonly matchmaking = inject(MatchmakingService);
  private readonly destroyRef = inject(DestroyRef);

  readonly Send = Send; readonly SkipForward = SkipForward; readonly PhoneOff = PhoneOff;
  readonly Ban = Ban; readonly Flag = Flag; readonly ShieldAlert = ShieldAlert;
  readonly Check = Check; readonly CheckCheck = CheckCheck; readonly AlertCircle = AlertCircle;

  readonly conversationId = signal<string>('');
  readonly conversation = signal<ConversationDetails | null>(null);
  readonly messages = signal<ChatMessage[]>([]);
  readonly draft = signal<string>('');
  readonly peerTyping = signal<boolean>(false);
  readonly chatEnded = signal<boolean>(false);
  readonly endNotice = signal<string | null>(null);
  readonly errorNotice = signal<string | null>(null);
  readonly loading = signal<boolean>(true);
  readonly showReportModal = signal<boolean>(false);
  readonly reportReason = signal<string>('harassment');
  readonly reportDetails = signal<string>('');
  readonly safetyFeedback = signal<string | null>(null);

  readonly myGuestId = computed(() => this.auth.currentUser()?.guestId || '');
  readonly canSend = computed(
    () => !this.chatEnded() && this.draft().trim().length > 0 && this.draft().trim().length <= 2000
  );

  private typingTimeout: ReturnType<typeof setTimeout> | null = null;
  private isTypingSent = false;

  ngOnInit(): void {
    const id = this.route.snapshot.paramMap.get('id') || '';
    this.conversationId.set(id);
    this.matchmaking.ensureListeners();
    this.hydrateConversation(id);
    this.bindSocketStreams(id);
  }

  ngOnDestroy(): void { this.stopTypingNow(); }

  onDraftChange(value: string): void {
    this.draft.set(value);
    if (this.chatEnded()) return;
    if (!(this.auth.currentUser()?.privacySettings.showTypingIndicator ?? true)) return;

    if (value.trim().length > 0 && !this.isTypingSent) {
      this.isTypingSent = true;
      this.socket.emit('chat:typing', { conversationId: this.conversationId() });
    }
    if (this.typingTimeout) clearTimeout(this.typingTimeout);
    this.typingTimeout = setTimeout(() => this.stopTypingNow(), 2000);
  }

  onKeydown(event: KeyboardEvent): void {
    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault();
      void this.sendMessage();
    }
  }

  async sendMessage(): Promise<void> {
    const content = this.draft().trim();
    if (!content || this.chatEnded()) return;

    const clientMessageId = crypto.randomUUID();
    const optimistic: ChatMessage = {
      id: clientMessageId,
      conversationId: this.conversationId(),
      clientMessageId,
      senderId: this.myGuestId(),
      content,
      messageType: 'text',
      createdAt: new Date().toISOString(),
      deliveryState: 'sending',
    };

    this.messages.update((list) => [...list, optimistic]);
    this.draft.set('');
    this.errorNotice.set(null);
    this.stopTypingNow();
    this.scrollToBottom();

    try {
      const ack = await this.socket.emitWithAck<
        { conversationId: string; clientMessageId: string; content: string },
        { ok: boolean; data?: ChatMessage; error?: { message: string } }
      >('chat:send', { conversationId: this.conversationId(), clientMessageId, content });

      if (ack.ok && ack.data) {
        this.upsertMessage({ ...ack.data, deliveryState: 'delivered' });
      } else {
        this.markFailed(clientMessageId, ack.error?.message || 'Message rejected');
      }
    } catch {
      this.markFailed(clientMessageId, 'Delivery timed out. Check your connection.');
    }
  }

  onNextStranger(): void {
    this.stopTypingNow();
    if (!this.chatEnded()) this.socket.emit('chat:leave', { conversationId: this.conversationId(), findNext: false });
    this.matchmaking.clearMatch();
    this.matchmaking.startSearch('text', this.auth.currentUser()?.interests);
    void this.router.navigate(['/match']);
  }

  onEndChat(): void {
    this.stopTypingNow();
    if (!this.chatEnded()) this.socket.emit('chat:leave', { conversationId: this.conversationId(), findNext: false });
    this.chatEnded.set(true);
    this.endNotice.set('You ended the conversation.');
    this.matchmaking.clearMatch();
  }

  onBlockPeer(): void {
    const peerId = this.conversation()?.peer.guestId;
    if (!peerId) return;
    this.socket.emit('user:block', { blockedUserId: peerId, conversationId: this.conversationId() });
    this.chatEnded.set(true);
    this.endNotice.set('User blocked. You will never be matched with them again.');
    this.safetyFeedback.set('Block applied successfully.');
  }

  onSubmitReport(): void {
    const peerId = this.conversation()?.peer.guestId;
    if (!peerId) return;
    this.socket.emit('user:report', {
      reportedUserId: peerId,
      conversationId: this.conversationId(),
      reason: this.reportReason(),
      details: this.reportDetails().trim() || undefined,
    });
    this.showReportModal.set(false);
    this.reportDetails.set('');
    this.safetyFeedback.set('Report submitted to our moderation team.');
  }

  private hydrateConversation(id: string): void {
    this.api.get<{ conversation: ConversationDetails }>(`/conversations/${id}`).subscribe({
      next: ({ conversation }) => {
        this.conversation.set(conversation);
        if (conversation.status !== 'active') {
          this.chatEnded.set(true);
          this.endNotice.set('This conversation has ended.');
        }
        this.api.get<{ messages: ChatMessage[] }>(`/conversations/${id}/messages`).subscribe({
          next: ({ messages }) => {
            this.messages.set(messages.map((m) => ({ ...m, deliveryState: 'delivered' })));
            this.loading.set(false);
            this.scrollToBottom();
          },
          error: () => this.loading.set(false),
        });
      },
      error: () => { this.loading.set(false); void this.router.navigate(['/match']); },
    });
  }

  private bindSocketStreams(id: string): void {
    this.socket.on<ChatMessage>('chat:message').pipe(takeUntilDestroyed(this.destroyRef)).subscribe((msg) => {
      if (msg.conversationId !== id) return;
      this.upsertMessage({ ...msg, deliveryState: 'delivered' });
      if (msg.senderId !== this.myGuestId()) this.peerTyping.set(false);
      this.scrollToBottom();
    });

    this.socket.on<{ conversationId: string; guestId: string }>('chat:typing').pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((e) => { if (e.conversationId === id && e.guestId !== this.myGuestId()) this.peerTyping.set(true); });

    this.socket.on<{ conversationId: string; guestId: string }>('chat:stop-typing').pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((e) => { if (e.conversationId === id && e.guestId !== this.myGuestId()) this.peerTyping.set(false); });

    this.socket.on<{ conversationId: string; reason: string; endedBySelf?: boolean }>('match:ended')
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((e) => {
        if (e.conversationId !== id) return;
        this.chatEnded.set(true);
        this.peerTyping.set(false);
        if (!e.endedBySelf) {
          this.endNotice.set(
            e.reason === 'partner_disconnected' ? 'Stranger disconnected.'
              : e.reason === 'moderation' ? 'Conversation closed by automated safety moderation.'
              : 'Stranger has left the chat.'
          );
        }
      });

    this.socket.on<{ code: string; message: string }>('error').pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((err) => this.errorNotice.set(err.message));
  }

  private upsertMessage(incoming: ChatMessage): void {
    this.messages.update((list) => {
      const idx = list.findIndex((m) => m.clientMessageId === incoming.clientMessageId);
      if (idx === -1) return [...list, incoming];
      const next = [...list];
      next[idx] = incoming;
      return next;
    });
  }

  private markFailed(clientMessageId: string, reason: string): void {
    this.errorNotice.set(reason);
    this.messages.update((list) =>
      list.map((m) => (m.clientMessageId === clientMessageId ? { ...m, deliveryState: 'failed' } : m))
    );
  }

  private stopTypingNow(): void {
    if (this.typingTimeout) { clearTimeout(this.typingTimeout); this.typingTimeout = null; }
    if (this.isTypingSent) {
      this.isTypingSent = false;
      this.socket.emit('chat:stop-typing', { conversationId: this.conversationId() });
    }
  }

  private scrollToBottom(): void {
    setTimeout(() => {
      const el = this.messageViewport()?.nativeElement;
      if (el) el.scrollTop = el.scrollHeight;
    }, 20);
  }
}