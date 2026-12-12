import { Injectable } from '@angular/core';
import { HttpClient, HttpHeaders } from '@angular/common/http';
import { environment } from '../../environments/environment';
import { firstValueFrom } from 'rxjs';
import { FeedItem } from '../feed/models/feed-item.model';

const API_HOST = environment.apiHost;

@Injectable({providedIn: 'root'})
export class ApiService {
  private headers = new HttpHeaders();

  constructor(private http: HttpClient) {}

  setAuthToken(token: string | null) {
    this.headers = token ? new HttpHeaders({Authorization: 'Bearer ' + token}) : new HttpHeaders();
  }

  get<T>(endpoint: string): Promise<T> {
    return firstValueFrom(this.http.get<T>(API_HOST + endpoint, {headers: this.headers}));
  }

  post<T>(endpoint: string, data: object): Promise<T> {
    return firstValueFrom(this.http.post<T>(API_HOST + endpoint, data, {headers: this.headers}));
  }

  async upload(file: File, caption: string): Promise<FeedItem> {
    // The feed service assigns the storage key. Avoid putting local filenames in logs.
    const extension = file.type === 'image/png' ? 'png' : 'jpg';
    const {url, key} = await this.get<{url: string; key: string}>('/feed/signed-url/photo.' + extension);
    // Only send the content type to S3. The application token stays on our origin.
    await firstValueFrom(this.http.put(url, file, {
      headers: {'Content-Type': file.type}, responseType: 'text'
    }));
    return this.post<FeedItem>('/feed', {caption: caption.trim(), url: key});
  }
}
