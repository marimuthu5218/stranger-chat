import { inject, Injectable } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { map, Observable } from 'rxjs';
import { environment } from '../../../environments/environment';
import { ApiSuccessResponse } from '../models/api-response.model';

@Injectable({ providedIn: 'root' })
export class ApiService {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = environment.apiBaseUrl;

  get<T>(path: string, params?: Record<string, string | number | boolean>): Observable<T> {
    let httpParams = new HttpParams();
    if (params) {
      for (const [key, value] of Object.entries(params)) httpParams = httpParams.set(key, String(value));
    }
    return this.http
      .get<ApiSuccessResponse<T>>(`${this.baseUrl}${path}`, { params: httpParams, withCredentials: true })
      .pipe(map((res) => res.data));
  }

  post<T, B = unknown>(path: string, body: B): Observable<T> {
    return this.http
      .post<ApiSuccessResponse<T>>(`${this.baseUrl}${path}`, body, { withCredentials: true })
      .pipe(map((res) => res.data));
  }

  patch<T, B = unknown>(path: string, body: B): Observable<T> {
    return this.http
      .patch<ApiSuccessResponse<T>>(`${this.baseUrl}${path}`, body, { withCredentials: true })
      .pipe(map((res) => res.data));
  }

  delete<T>(path: string): Observable<T> {
    return this.http
      .delete<ApiSuccessResponse<T>>(`${this.baseUrl}${path}`, { withCredentials: true })
      .pipe(map((res) => res.data));
  }
}