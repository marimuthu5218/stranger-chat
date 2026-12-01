import { Component, computed, input } from '@angular/core';

const GRADIENTS = [
  'from-violet-500 to-cyan-500', 'from-indigo-500 to-purple-500',
  'from-cyan-500 to-emerald-500', 'from-fuchsia-500 to-violet-500', 'from-blue-500 to-cyan-400',
];

@Component({
  selector: 'sc-avatar',
  standalone: true,
  template: `
    <div [class]="containerClass()" class="rounded-full bg-gradient-to-br flex items-center justify-center font-bold text-white select-none shrink-0 ring-2 ring-white/10" [attr.aria-label]="nickname()">
      {{ initials() }}
    </div>
  `,
})
export class AvatarComponent {
  readonly seed = input<string>('default');
  readonly nickname = input<string>('Guest');
  readonly size = input<'sm' | 'md' | 'lg'>('md');

  readonly initials = computed(() => {
    const clean = this.nickname().trim();
    if (!clean) return 'SC';
    const parts = clean.split(/\s+/);
    return parts.length >= 2 ? `${parts[0][0]}${parts[1][0]}`.toUpperCase() : clean.slice(0, 2).toUpperCase();
  });

  readonly containerClass = computed(() => {
    const hash = Array.from(this.seed()).reduce((acc, ch) => acc + ch.charCodeAt(0), 0);
    const dims = this.size() === 'sm' ? 'h-8 w-8 text-xs' : this.size() === 'lg' ? 'h-14 w-14 text-lg' : 'h-10 w-10 text-sm';
    return `${dims} ${GRADIENTS[hash % GRADIENTS.length]}`;
  });
}