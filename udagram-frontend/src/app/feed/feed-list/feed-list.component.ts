import { Component, OnInit, Input, OnDestroy } from '@angular/core';
import { IonicModule } from '@ionic/angular';
import { CommonModule } from '@angular/common';
import { FeedItem } from '../models/feed-item.model';
import { FeedProviderService } from '../services/feed.provider.service';
import { FeedItemComponent } from '../feed-item/feed-item.component';
import { Subscription } from 'rxjs';

@Component({
  selector: 'app-feed-list',
  templateUrl: './feed-list.component.html',
  styleUrls: ['./feed-list.component.scss'],
  standalone: true,
  imports: [
    IonicModule,
    CommonModule,
    FeedItemComponent
  ]
})
export class FeedListComponent implements OnInit, OnDestroy {
  @Input() feedItems: FeedItem[] = [];
  loading = true;
  failed = false;
  subscriptions: Subscription[] = [];

  constructor(private feed: FeedProviderService) { }

  async ngOnInit() {
    this.subscriptions.push(
      this.feed.currentFeed$.subscribe((items) => {
        this.feedItems = items;
      })
    );

    await this.refresh();
  }

  async refresh() {
    this.loading = true;
    this.failed = false;
    try {
      await this.feed.getFeed();
    } catch {
      this.failed = true;
    } finally {
      this.loading = false;
    }
  }

  ngOnDestroy(): void {
    for (const subscription of this.subscriptions) {
      subscription.unsubscribe();
    }
  }
}
