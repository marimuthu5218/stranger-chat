import crypto from 'crypto';
import { env } from '../../config/env.config';
import { HTTP_STATUS } from '../../shared/constants/http-status';
import { AppError } from '../../shared/errors/app-error';
import { chatService } from '../chat/chat.service';

export interface IceServerConfig {
  urls: string[];
  username?: string;
  credential?: string;
}

export interface CameraAuthenticityReport {
  hasLiveVideoTrack: boolean;
  virtualCameraDetected: boolean;
  frameMotionDetected: boolean;
  width: number;
  height: number;
}

export interface VideoSessionResponse {
  conversationId: string;
  iceServers: IceServerConfig[];
  ttlSeconds: number;
  expiresAt: string;
}

export function buildEphemeralTurnCredentials(
  guestId: string,
  sharedSecret: string,
  ttlSeconds: number,
  nowMs: number = Date.now()
): { username: string; credential: string; expiresAt: Date } {
  const expiryUnix = Math.floor(nowMs / 1000) + ttlSeconds;
  const username = `${expiryUnix}:${guestId}`;
  const credential = crypto.createHmac('sha1', sharedSecret).update(username).digest('base64');
  return { username, credential, expiresAt: new Date(expiryUnix * 1000) };
}

export class VideoService {
  async createVideoSession(
    conversationId: string,
    guestId: string,
    cameraCheck: CameraAuthenticityReport
  ): Promise<VideoSessionResponse> {
    await chatService.assertParticipant(conversationId, guestId, true);

    if (!cameraCheck.hasLiveVideoTrack || cameraCheck.width < 160 || cameraCheck.height < 120) {
      throw new AppError(
        'An active live camera feed is required for video chat.',
        HTTP_STATUS.FORBIDDEN,
        'LIVE_CAMERA_REQUIRED'
      );
    }

    if (cameraCheck.virtualCameraDetected) {
      throw new AppError(
        'Virtual cameras are not permitted. Your camera must show you live.',
        HTTP_STATUS.FORBIDDEN,
        'VIRTUAL_CAMERA_BLOCKED'
      );
    }

    if (!cameraCheck.frameMotionDetected) {
      throw new AppError(
        'Camera feed appears static or obscured. Please use a live unobstructed camera.',
        HTTP_STATUS.FORBIDDEN,
        'STATIC_FEED_DETECTED'
      );
    }

    const iceServers: IceServerConfig[] = [];
    const stunUrls = env.STUN_URLS.split(',').map((u) => u.trim()).filter(Boolean);
    if (stunUrls.length > 0) iceServers.push({ urls: stunUrls });

    const turnUrls = env.TURN_URLS.split(',').map((u) => u.trim()).filter(Boolean);
    let expiresAt = new Date(Date.now() + env.TURN_CREDENTIAL_TTL_SECONDS * 1000);

    if (turnUrls.length > 0 && env.TURN_SHARED_SECRET) {
      const creds = buildEphemeralTurnCredentials(
        guestId,
        env.TURN_SHARED_SECRET,
        env.TURN_CREDENTIAL_TTL_SECONDS
      );
      expiresAt = creds.expiresAt;
      iceServers.push({ urls: turnUrls, username: creds.username, credential: creds.credential });
    }

    return {
      conversationId,
      iceServers,
      ttlSeconds: env.TURN_CREDENTIAL_TTL_SECONDS,
      expiresAt: expiresAt.toISOString(),
    };
  }
}

export const videoService = new VideoService();