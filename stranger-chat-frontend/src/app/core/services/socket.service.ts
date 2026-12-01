import { Injectable, signal } from '@angular/core';
import { io, Socket } from 'socket.io-client';
import { BehaviorSubject, Observable, switchMap } from 'rxjs';
import { environment } from '../../../environments/environment';

export type SocketConnectionState = 'disconnected' | 'connecting' | 'connected';

@Injectable({ providedIn: 'root' })
export class SocketService {
  private readonly socketSubject = new BehaviorSubject<Socket | null>(null);
  readonly connectionState = signal<SocketConnectionState>('disconnected');

  connect(accessToken: string): void {
    const existing = this.socketSubject.value;
    if (existing?.connected) return;
    if (existing) { existing.removeAllListeners(); existing.disconnect(); }

    this.connectionState.set('connecting');
    const socket = io(environment.socketUrl || window.location.origin, {
      auth: { token: accessToken },
      transports: ['websocket', 'polling'],
      withCredentials: true,
      reconnection: true,
      reconnectionAttempts: 10,
      reconnectionDelay: 1000,
      reconnectionDelayMax: 10000,
    });

    socket.on('connect', () => this.connectionState.set('connected'));
    socket.on('disconnect', () => this.connectionState.set('disconnected'));
    socket.on('connect_error', () => this.connectionState.set('disconnected'));
    this.socketSubject.next(socket);
  }

  disconnect(): void {
    const socket = this.socketSubject.value;
    if (!socket) return;
    socket.removeAllListeners();
    socket.disconnect();
    this.socketSubject.next(null);
    this.connectionState.set('disconnected');
  }

  emit<T>(event: string, payload?: T): void {
    this.socketSubject.value?.emit(event, payload);
  }

  emitWithAck<TReq, TRes = { ok: boolean }>(event: string, payload: TReq, timeoutMs: number = 8000): Promise<TRes> {
    return new Promise<TRes>((resolve, reject) => {
      const socket = this.socketSubject.value;
      if (!socket || !socket.connected) { reject(new Error('Socket is not connected')); return; }
      socket.timeout(timeoutMs).emit(event, payload, (err: Error | null, response: TRes) => {
        if (err) { reject(err); return; }
        resolve(response);
      });
    });
  }

  on<T>(event: string): Observable<T> {
    return this.socketSubject.pipe(
      switchMap((socket) => new Observable<T>((subscriber) => {
        if (!socket) return;
        const listener = (data: T) => subscriber.next(data);
        socket.on(event, listener);
        return () => { socket.off(event, listener); };
      }))
    );
  }
}