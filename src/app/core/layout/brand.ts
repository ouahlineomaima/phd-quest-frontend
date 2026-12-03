import { Component, input } from '@angular/core';

@Component({
  selector: 'pq-brand',
  standalone: true,
  template: `<img src="/icon.svg" width="42" height="42" alt="" />
    @if (!compact()) {
      <span
        ><strong>PhD <em>Quest</em></strong
        ><small>Research. Progress. Achieve.</small></span
      >
    }`,
  styles: [
    ':host{display:flex;align-items:center;gap:10px;white-space:nowrap}img{width:36px;height:36px}strong{font-family:"Space Grotesk",sans-serif;font-size:20px;letter-spacing:-.05em}em{font-style:normal;color:var(--brand-accent,var(--primary))}small{display:block;color:var(--muted);font-size:var(--brand-caption-size,9px);letter-spacing:.025em;max-width:var(--brand-caption-width,none);overflow:hidden;text-overflow:ellipsis}@media(max-width:1100px){small{display:none}strong{font-size:18px}img{width:32px;height:32px}}',
  ],
})
export class Brand {
  readonly compact = input(false);
}
