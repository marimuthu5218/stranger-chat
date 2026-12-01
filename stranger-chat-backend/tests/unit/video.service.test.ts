import crypto from 'crypto';
import { buildEphemeralTurnCredentials, videoService } from '../../src/modules/video/video.service';
import { chatService } from '../../src/modules/chat/chat.service';

describe('Video Service & Ephemeral TURN Credentials', () => {
  it('generates valid Coturn HMAC-SHA1 credentials', () => {
    const fixedNow = 1_700_000_000_000;
    const creds = buildEphemeralTurnCredentials('gst_alice', 'super_secret_key', 600, fixedNow);
    expect(creds.username).toBe('1700000600:gst_alice');
    const expected = crypto.createHmac('sha1', 'super_secret_key').update('1700000600:gst_alice').digest('base64');
    expect(creds.credential).toBe(expected);
  });

  it('rejects virtual cameras with 403 VIRTUAL_CAMERA_BLOCKED', async () => {
    jest.spyOn(chatService, 'assertParticipant').mockResolvedValue({} as never);
    await expect(
      videoService.createVideoSession('507f1f77bcf86cd799439011', 'gst_alice', {
        hasLiveVideoTrack: true,
        virtualCameraDetected: true,
        frameMotionDetected: true,
        width: 1280,
        height: 720,
      })
    ).rejects.toMatchObject({ statusCode: 403, code: 'VIRTUAL_CAMERA_BLOCKED' });
  });
});