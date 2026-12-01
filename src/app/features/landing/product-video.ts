import { Component, input } from '@angular/core';

export interface ProductVideoAsset {
  source: string;
  poster: string;
  captions: string;
}

@Component({
  selector: 'pq-product-video',
  standalone: true,
  template: `@if (asset(); as video) {
    <section aria-labelledby="product-video-title">
      <div>
        <p>TAKE A CLOSER LOOK</p>
        <h2 id="product-video-title">See PhD Quest in action</h2>
      </div>
      <video
        controls
        playsinline
        preload="metadata"
        [poster]="video.poster"
        aria-label="PhD Quest product overview"
      >
        <source [src]="video.source" type="video/mp4" />
        <track kind="captions" srclang="en" label="English" [src]="video.captions" default />
      </video>
    </section>
  }`,
  styles: [
    `
      :host {
        display: contents;
      }
      section {
        max-width: 1120px;
        margin: 0 auto 80px;
        padding: 28px;
        border: 1px solid var(--border);
        border-radius: 24px;
        background: var(--surface);
      }
      p {
        color: var(--primary-text);
        font-size: 11px;
        letter-spacing: 0.14em;
        margin-bottom: 8px;
      }
      h2 {
        margin-bottom: 24px;
      }
      video {
        display: block;
        width: 100%;
        border-radius: 14px;
      }
    `,
  ],
})
export class ProductVideo {
  readonly asset = input<ProductVideoAsset | null>(null);
}
