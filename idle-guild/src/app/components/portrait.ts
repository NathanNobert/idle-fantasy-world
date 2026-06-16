import { Component, input } from '@angular/core';

/**
 * Renders a champion/enemy "portrait": an <img> when an image path is provided,
 * otherwise the emoji fallback. Sizing is inherited from the parent's font-size
 * (the image is 1em square), so existing `text-[2rem]`-style wrappers keep
 * working unchanged whether a unit has art or just an emoji.
 *
 * Image paths are relative to /public, e.g. image="champions/mage.png".
 */
@Component({
  selector: 'app-portrait',
  standalone: true,
  template: `
    @if (image()) {
      <img
        [src]="image()"
        [alt]="alt()"
        class="inline-block h-[1em] w-[1em] rounded-[0.18em] object-cover align-middle"
        loading="lazy"
      />
    } @else {
      {{ emoji() }}
    }
  `,
})
export class Portrait {
  emoji = input<string>('');
  image = input<string | undefined>(undefined);
  alt = input<string>('');
}
