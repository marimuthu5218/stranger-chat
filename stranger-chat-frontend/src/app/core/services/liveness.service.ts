import { Injectable } from '@angular/core';

export interface CameraCheckResult {
  passed: boolean;
  reason?: string;
  telemetry: {
    hasLiveVideoTrack: boolean;
    virtualCameraDetected: boolean;
    frameMotionDetected: boolean;
    width: number;
    height: number;
  };
}

const VIRTUAL_CAMERA_PATTERNS = [
  /obs\s*virtual/i, /manycam/i, /snap\s*camera/i, /virtual\s*cam/i,
  /xsplit/i, /camtwist/i, /youcam/i, /mmhmm/i, /splitcam/i, /fake\s*video/i,
];

@Injectable({ providedIn: 'root' })
export class LivenessService {
  async inspectLiveStream(stream: MediaStream): Promise<CameraCheckResult> {
    const videoTrack = stream.getVideoTracks()[0];
    if (!videoTrack || videoTrack.readyState !== 'live') {
      return {
        passed: false,
        reason: 'No active camera track detected. Please grant camera permission.',
        telemetry: { hasLiveVideoTrack: false, virtualCameraDetected: false, frameMotionDetected: false, width: 0, height: 0 },
      };
    }

    const label = videoTrack.label || '';
    const virtualCameraDetected = VIRTUAL_CAMERA_PATTERNS.some((p) => p.test(label));
    const settings = videoTrack.getSettings();
    const width = settings.width || 0;
    const height = settings.height || 0;

    if (virtualCameraDetected) {
      return {
        passed: false,
        reason: `Virtual camera "${label}" is blocked. Please switch to a physical live camera.`,
        telemetry: { hasLiveVideoTrack: true, virtualCameraDetected: true, frameMotionDetected: false, width, height },
      };
    }

    const frameStats = await this.sampleFrameVariance(stream);
    const frameMotionDetected = frameStats.spatialVariance > 25 && frameStats.temporalDelta > 0.35;

    if (!frameMotionDetected) {
      return {
        passed: false,
        reason: 'Camera feed appears static, dark, or obscured. Ensure your lens is uncovered.',
        telemetry: { hasLiveVideoTrack: true, virtualCameraDetected: false, frameMotionDetected: false, width: width || frameStats.width, height: height || frameStats.height },
      };
    }

    return {
      passed: true,
      telemetry: { hasLiveVideoTrack: true, virtualCameraDetected: false, frameMotionDetected: true, width: width || frameStats.width, height: height || frameStats.height },
    };
  }

  private async sampleFrameVariance(stream: MediaStream) {
    const video = document.createElement('video');
    video.muted = true;
    video.playsInline = true;
    video.srcObject = stream;
    await video.play();

    const sampleW = 64, sampleH = 48;
    const canvas = document.createElement('canvas');
    canvas.width = sampleW;
    canvas.height = sampleH;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) { video.pause(); video.srcObject = null; return { width: video.videoWidth, height: video.videoHeight, spatialVariance: 0, temporalDelta: 0 }; }

    const samples: Uint8ClampedArray[] = [];
    for (let i = 0; i < 4; i++) {
      ctx.drawImage(video, 0, 0, sampleW, sampleH);
      samples.push(ctx.getImageData(0, 0, sampleW, sampleH).data);
      if (i < 3) await new Promise((r) => setTimeout(r, 320));
    }

    const actualW = video.videoWidth, actualH = video.videoHeight;
    video.pause();
    video.srcObject = null;

    const last = samples[samples.length - 1];
    const pixelCount = sampleW * sampleH;
    let sum = 0, sumSq = 0;
    for (let i = 0; i < last.length; i += 4) {
      const lum = 0.299 * last[i] + 0.587 * last[i + 1] + 0.114 * last[i + 2];
      sum += lum;
      sumSq += lum * lum;
    }
    const mean = sum / pixelCount;
    const spatialVariance = sumSq / pixelCount - mean * mean;

    let totalDelta = 0, comparisons = 0;
    for (let s = 1; s < samples.length; s++) {
      const prev = samples[s - 1], curr = samples[s];
      let frameDiff = 0;
      for (let i = 0; i < curr.length; i += 4) {
        frameDiff += Math.abs(curr[i] - prev[i]) + Math.abs(curr[i + 1] - prev[i + 1]) + Math.abs(curr[i + 2] - prev[i + 2]);
      }
      totalDelta += frameDiff / (pixelCount * 3);
      comparisons++;
    }

    return { width: actualW, height: actualH, spatialVariance, temporalDelta: comparisons > 0 ? totalDelta / comparisons : 0 };
  }
}