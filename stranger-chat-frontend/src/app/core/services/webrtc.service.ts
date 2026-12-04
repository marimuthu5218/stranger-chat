import { inject, Injectable, signal } from '@angular/core';
import { firstValueFrom, Subscription } from 'rxjs';
import { ApiService } from './api.service';
import { SocketService } from './socket.service';
import { CameraCheckResult, LivenessService } from './liveness.service';

interface VideoSessionApiResponse {
  conversationId: string;
  iceServers: RTCIceServer[];
  ttlSeconds: number;
  expiresAt: string;
}

@Injectable({ providedIn: 'root' })
export class WebRtcService {
  private readonly api = inject(ApiService);
  private readonly socket = inject(SocketService);
  private readonly liveness = inject(LivenessService);

  private pc: RTCPeerConnection | null = null;
  private conversationId: string | null = null;
  private pendingRemoteCandidates: RTCIceCandidateInit[] = [];
  private signalSubs: Subscription[] = [];

  readonly localStream = signal<MediaStream | null>(null);
  readonly remoteStream = signal<MediaStream | null>(null);
  readonly connectionState = signal<RTCPeerConnectionState>('new');
  readonly micEnabled = signal<boolean>(true);
  readonly cameraEnabled = signal<boolean>(true);
  readonly statusMessage = signal<string>('Requesting camera & microphone...');

  async initializeCall(conversationId: string, isInitiator: boolean): Promise<CameraCheckResult> {
    this.cleanup(false);
    this.conversationId = conversationId;
    this.statusMessage.set('Requesting camera & microphone permissions...');

    const stream = await navigator.mediaDevices.getUserMedia({
      video: { width: { ideal: 1280 }, height: { ideal: 720 }, facingMode: 'user' },
      audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
    });
    this.localStream.set(stream);
    this.micEnabled.set(true);
    this.cameraEnabled.set(true);

    this.statusMessage.set('Running live camera authenticity check...');
    const check = await this.liveness.inspectLiveStream(stream);
    if (!check.passed) { this.cleanup(false); return check; }

    this.statusMessage.set('Fetching ephemeral STUN/TURN session...');
    const session = await firstValueFrom(
      this.api.post<VideoSessionApiResponse>('/video/session', { conversationId, cameraCheck: check.telemetry })
    );

    this.setupPeerConnection(conversationId, stream, session.iceServers);
    this.bindSignalingListeners(conversationId);

    if (isInitiator) {
      this.statusMessage.set('Creating peer-to-peer offer...');
      const offer = await this.pc!.createOffer();
      await this.pc!.setLocalDescription(offer);
      this.socket.emit('video:offer', { conversationId, sdp: offer });
    } else {
      this.statusMessage.set('Waiting for peer offer...');
    }
    return check;
  }

  toggleMic(): void {
    const stream = this.localStream();
    if (!stream) return;
    const next = !this.micEnabled();
    for (const track of stream.getAudioTracks()) track.enabled = next;
    this.micEnabled.set(next);
  }

  toggleCamera(): void {
    const stream = this.localStream();
    if (!stream) return;
    const next = !this.cameraEnabled();
    for (const track of stream.getVideoTracks()) track.enabled = next;
    this.cameraEnabled.set(next);
  }

  cleanup(notifyPeer: boolean = true): void {
    if (notifyPeer && this.conversationId) {
      this.socket.emit('video:end', { conversationId: this.conversationId, reason: 'ended' });
    }
    for (const sub of this.signalSubs) sub.unsubscribe();
    this.signalSubs = [];
    this.pendingRemoteCandidates = [];

    if (this.pc) {
      this.pc.ontrack = null;
      this.pc.onicecandidate = null;
      this.pc.onconnectionstatechange = null;
      this.pc.close();
      this.pc = null;
    }

    const local = this.localStream();
    if (local) { for (const track of local.getTracks()) track.stop(); this.localStream.set(null); }
    const remote = this.remoteStream();
    if (remote) { for (const track of remote.getTracks()) track.stop(); this.remoteStream.set(null); }

    this.conversationId = null;
    this.connectionState.set('closed');
  }

  private setupPeerConnection(conversationId: string, local: MediaStream, iceServers: RTCIceServer[]): void {
    const pc = new RTCPeerConnection({ iceServers, iceCandidatePoolSize: 4 });
    const remote = new MediaStream();
    this.remoteStream.set(remote);
    for (const track of local.getTracks()) pc.addTrack(track, local);

    pc.ontrack = (event) => {
      for (const track of event.streams[0]?.getTracks() || [event.track]) {
        if (!remote.getTracks().some((t) => t.id === track.id)) remote.addTrack(track);
      }
      this.remoteStream.set(new MediaStream(remote.getTracks()));
      this.remoteStream.set(new MediaStream(remote.getTracks()));
    };
    pc.onicecandidate = (event) => {
      if (event.candidate) this.socket.emit('video:ice-candidate', { conversationId, candidate: event.candidate.toJSON() });
    };
    pc.onconnectionstatechange = () => {
      this.connectionState.set(pc.connectionState);
      if (pc.connectionState === 'connected') this.statusMessage.set('Peer-to-peer encrypted video connected');
      else if (pc.connectionState === 'failed' || pc.connectionState === 'disconnected') this.statusMessage.set('Connection interrupted');
    };
    this.pc = pc;
  }

  private bindSignalingListeners(conversationId: string): void {
    this.signalSubs.push(
      this.socket.on<{ conversationId: string; sdp: RTCSessionDescriptionInit }>('video:offer')
        .subscribe(async ({ conversationId: id, sdp }) => {
          if (id !== conversationId || !this.pc) return;
          await this.pc.setRemoteDescription(new RTCSessionDescription(sdp));
          await this.flushCandidates();
          const answer = await this.pc.createAnswer();
          await this.pc.setLocalDescription(answer);
          this.socket.emit('video:answer', { conversationId, sdp: answer });
        }),
      this.socket.on<{ conversationId: string; sdp: RTCSessionDescriptionInit }>('video:answer')
        .subscribe(async ({ conversationId: id, sdp }) => {
          if (id !== conversationId || !this.pc) return;
          await this.pc.setRemoteDescription(new RTCSessionDescription(sdp));
          await this.flushCandidates();
        }),
      this.socket.on<{ conversationId: string; candidate: RTCIceCandidateInit }>('video:ice-candidate')
        .subscribe(async ({ conversationId: id, candidate }) => {
          if (id !== conversationId || !this.pc) return;
          if (!this.pc.remoteDescription) { this.pendingRemoteCandidates.push(candidate); return; }
          await this.pc.addIceCandidate(new RTCIceCandidate(candidate));
        })
    );
  }

  private async flushCandidates(): Promise<void> {
    if (!this.pc) return;
    while (this.pendingRemoteCandidates.length > 0) {
      await this.pc.addIceCandidate(new RTCIceCandidate(this.pendingRemoteCandidates.shift()!));
    }
  }
}