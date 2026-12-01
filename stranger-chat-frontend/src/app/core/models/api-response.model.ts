export interface ApiMeta { requestId: string; timestamp: string; }
export interface ApiSuccessResponse<T> { success: true; data: T; meta: ApiMeta; }
export interface ApiErrorResponse {
  success: false;
  error: { code: string; message: string; details: Array<{ field?: string; message: string }> };
  meta: ApiMeta;
}
export interface SystemHealthData {
  status: 'ok' | 'degraded';
  uptimeSeconds: number;
  services: { mongodb: 'up' | 'down'; redis: 'up' | 'down' };
  guidelinesVersion: string;
}