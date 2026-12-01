import { Component, DestroyRef, effect, ElementRef, inject, OnDestroy, OnInit, signal, viewChild } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ActivatedRoute, Router } from '@angular/router';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { LucideAngularModule, Mic, MicOff, Video, VideoOff, PhoneOff, SkipForward, Ban, ShieldAlert, RefreshCw } from 'lucide-angular';
import { ApiService } from '../../core/services/api.service';
import { AuthService } from '../../core/services/auth.service';
import { SocketService } from '../../core/services/socket.service';
import { MatchmakingService } from '../../core/services/matchmaking.service';
import { WebRtcService } from '../../core/services/webrtc.service';
import { ConversationDetails } from '../../core/models/chat.model';
import { NavbarComponent } from '../../shared/components/navbar/navbar.component';

@Component({
  selector: 'app-video-chat',
  standalone: true,
  imports: [CommonModule, LucideAngularModule, NavbarComponent],
  template: `
    <div class="h-screen bg-canvas text-text-primary flex flex-col overflow-hidden">
      <sc-navbar />

      <div class="bg-danger/10 border-b border-danger/25 px-4 py-1.5 text-center text-xs text-red-200 flex items-center justify-center gap-2">
        <lucide-icon [img]="ShieldAlert" class="w-3.5 h-3.5 text-red-400 shrink-0"></lucide-icon>
        <span>18+ Only &middot; Your camera must show you, live &middot; No nudity or virtual cameras &middot; Violators will be banned.</span>
      </div>

      <main class="flex-1 relative min-h-0 p-3 sm:p-6 flex flex-col items-center justify-center">
        <div class="relative w-full max-w-5xl flex-1 min-h-0 rounded-3xl overflow-hidden bg-surface border border-white/10 shadow-2xl">
          <video #remoteVideo autoplay playsinline class="w-full h-full object-cover bg-canvas"></video>

          <div class="absolute top-4 left-4 right-4 flex items-center justify-between gap-2 pointer-events-none">
            <div class="sc-glass rounded-full px-4 py-2 text-xs flex items-center gap-2 pointer-events-auto">
              <span class="h-2 w-2 rounded-full" [class.bg-emerald-400]="webrtc.connectionState() === 'connected'" [class.bg-amber-400]="webrtc.connectionState() !== 'connected'"></span>
              <span class="font-semibold">{{ conversation()?.peer?.nickname || 'Stranger' }}</span>
              <span class="text-text-muted">&middot; {{ webrtc.statusMessage() }}</span>
            </div>

            <button type="button" (click)="onBlockPeer()" class="sc-glass hover:bg-danger/30 rounded-full px-3.5 py-2 text-xs font-medium text-red-300 inline-flex items-center gap-1.5 pointer-events-auto cursor-pointer">
              <lucide-icon [img]="Ban" class="w-3.5 h-3.5"></lucide-icon>
              <span>Block</span>
            </button>
          </div>

          <div class="absolute bottom-24 right-4 w-36 sm:w-52 aspect-video rounded-2xl overflow-hidden border-2 border-white/20 bg-canvas shadow-xl">
            <video #localVideo autoplay muted playsinline class="w-full h-full object-cover -scale-x-100"></video>
          </div>

          @if (callError()) {
            <div class="absolute inset-0 bg-canvas/90 backdrop-blur-md flex items-center justify-center p-6">
              <div class="max-w-md w-full rounded-2xl bg-surface border border-danger/40 p-6 text-center space-y-4">
                <h2 class="text-lg font-bold text-red-400">Live Camera Verification Failed</h2>
                <p class="text-sm text-text-muted">{{ callError() }}</p>
                <div class="flex justify-center gap-3">
                  <button type="button" (click)="startVideo()" class="inline-flex items-center gap-2 rounded-xl bg-accent-primary hover:bg-violet-500 px-4 py-2.5 text-sm font-semibold text-white cursor-pointer">
                    <lucide-icon [img]="RefreshCw" class="w-4 h-4"></lucide-icon>
                    <span>Retry Camera</span>
                  </button>
                  <button type="button" (click)="onEndCall()" class="rounded-xl bg-canvas border border-white/15 px-4 py-2.5 text-sm text-text-muted cursor-pointer">Exit</button>
                </div>
              </div>
            </div>
          }

          <div class="absolute bottom-5 left-1/2 -translate-x-1/2 sc-glass rounded-2xl px-4 py-2.5 flex items-center gap-3 shadow-2xl">
            <button type="button" (click)="webrtc.toggleMic()" [class]="webrtc.micEnabled() ? 'bg-white/10 text-white' : 'bg-danger text-white'" class="h-11 w-11 rounded-xl flex items-center justify-center transition cursor-pointer" title="Toggle Microphone">
              <lucide-icon [img]="webrtc.micEnabled() ? Mic : MicOff" class="w-5 h-5"></lucide-icon>
            </button>
            <button type="button" (click)="webrtc.toggleCamera()" [class]="webrtc.cameraEnabled() ? 'bg-white/10 text-white' : 'bg-danger text-white'" class="h-11 w-11 rounded-xl flex items-center justify-center transition cursor-pointer" title="Toggle Camera">
              <lucide-icon [img]="webrtc.cameraEnabled() ? Video : VideoOff" class="w-5 h-5"></lucide-icon>
            </button>
            <button type="button" (click)="onNextStranger()" class="h-11 px-4 rounded-xl bg-accent-primary hover:bg-violet-500 text-white text-sm font-semibold inline-flex items-center gap-2 transition cursor-pointer">
              <lucide-icon [img]="SkipForward" class="w-4 h-4"></lucide-icon>
              <span>Next</span>
            </button>
            <button type="button" (click)="onEndCall()" class="h-11 px-4 rounded-xl bg-danger hover:bg-red-600 text-white text-sm font-semibold inline-flex items-center gap-2 transition cursor-pointer">
              <lucide-icon [img]="PhoneOff" class="w-4 h-4"></lucide-icon>
              <span>End</span>
            </button>
          </div>
        </div>
      </main>
    </div>
  `,
})
export class VideoChatComponent implements OnInit, OnDestroy {
  private readonly localVideoRef = viewChild<ElementRef<HTMLVideoElement>>('localVideo');
  private readonly remoteVideoRef = viewChild<ElementRef<HTMLVideoElement>>('remoteVideo');

  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly api = inject(ApiService);
  private readonly auth = inject(AuthService);
  private readonly socket = inject(SocketService);
  private readonly matchmaking = inject(MatchmakingService);
  readonly webrtc = inject(WebRtcService);
  private readonly destroyRef = inject(DestroyRef);

  readonly Mic = Mic; readonly MicOff = MicOff; readonly Video = Video; readonly VideoOff = VideoOff;
  readonly PhoneOff = PhoneOff; readonly SkipForward = SkipForward; readonly Ban = Ban;
  readonly ShieldAlert = ShieldAlert; readonly RefreshCw = RefreshCw;

  readonly conversationId = signal<string>('');
  readonly conversation = signal<ConversationDetails | null>(null);
  readonly callError = signal<string | null>(null);

  constructor() {
    effect(() => {
      const el = this.localVideoRef()?.nativeElement;
      const stream = this.webrtc.localStream();
      if (el) el.srcObject = stream;
    });
    effect(() => {
      const el = this.remoteVideoRef()?.nativeElement;
      const stream = this.webrtc.remoteStream();
      if (el) el.srcObject = stream;
    });
  }

  ngOnInit(): void {
    const id = this.route.snapshot.paramMap.get('id') || '';
    this.conversationId.set(id);

    this.api.get<{ conversation: ConversationDetails }>(`/conversations/${id}`).subscribe({
      next: ({ conversation }) => { this.conversation.set(conversation); void this.startVideo(); },
      error: () => void this.router.navigate(['/match']),
    });

    this.socket.on<{ conversationId: string }>('match:ended').pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((e) => { if (e.conversationId === id) { this.webrtc.cleanup(false); this.callError.set('The stranger ended the video call.'); } });

    this.socket.on<{ conversationId: string }>('video:end').pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((e) => { if (e.conversationId === id) { this.webrtc.cleanup(false); this.callError.set('Remote video stream ended.'); } });
  }

  ngOnDestroy(): void { this.webrtc.cleanup(true); }

  async startVideo(): Promise<void> {
    this.callError.set(null);
    const isInitiator = this.matchmaking.currentMatch()?.isInitiator ?? true;
    try {
      const result = await this.webrtc.initializeCall(this.conversationId(), isInitiator);
      if (!result.passed) this.callError.set(result.reason || 'Live camera check failed.');
    } catch (err) {
      this.callError.set(err instanceof Error ? err.message : 'Unable to access camera or microphone.');
    }
  }

  onNextStranger(): void {
    this.webrtc.cleanup(true);
    this.socket.emit('chat:leave', { conversationId: this.conversationId(), findNext: false });
    this.matchmaking.clearMatch();
    this.matchmaking.startSearch('video', this.auth.currentUser()?.interests);
    void this.router.navigate(['/match']);
  }

  onEndCall(): void {
    this.webrtc.cleanup(true);
    this.socket.emit('chat:leave', { conversationId: this.conversationId(), findNext: false });
    this.matchmaking.clearMatch();
    void this.router.navigate(['/match']);
  }

  onBlockPeer(): void {
    const peerId = this.conversation()?.peer.guestId;
    if (!peerId) return;
    this.webrtc.cleanup(true);
    this.socket.emit('user:block', { blockedUserId: peerId, conversationId: this.conversationId() });
    this.matchmaking.clearMatch();
    void this.router.navigate(['/match']);
  }
}