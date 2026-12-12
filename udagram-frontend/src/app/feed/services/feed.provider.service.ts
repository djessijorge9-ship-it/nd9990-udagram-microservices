import { Injectable } from '@angular/core';
import { FeedItem } from '../models/feed-item.model';
import { BehaviorSubject } from 'rxjs';
import { ApiService } from '../../api/api.service';

@Injectable({providedIn: 'root'})
export class FeedProviderService {
  readonly currentFeed$ = new BehaviorSubject<FeedItem[]>([]);
  constructor(private api: ApiService) {}

  async getFeed() {
    const {rows} = await this.api.get<{rows: FeedItem[]}>('/feed');
    this.currentFeed$.next(rows);
  }

  async uploadFeedItem(caption: string, file: File) {
    const item = await this.api.upload(file, caption);
    this.currentFeed$.next([item, ...this.currentFeed$.value]);
  }
}
