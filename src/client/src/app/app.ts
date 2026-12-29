import { Component, ElementRef, inject, signal, viewChild } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router, RouterLink, RouterOutlet } from '@angular/router';
import { NgIcon, provideIcons } from '@ng-icons/core';
import { lucideFileText, lucideHistory, lucideListChecks, lucideSparkles } from '@ng-icons/lucide';
import { LiveUpdates } from './live-updates';

@Component({
  imports: [NgIcon, RouterOutlet, RouterLink],
  providers: [provideIcons({ lucideFileText, lucideHistory, lucideListChecks, lucideSparkles })],
  selector: 'app-root',
  templateUrl: './app.html',
})
export class App {
  private readonly main = viewChild<ElementRef<HTMLElement>>('main');
  protected readonly live = inject(LiveUpdates);
  protected readonly activeMenu = signal('jobs');
  protected readonly menu = [
    { path: '/jobs', key: 'jobs', label: 'Jobs', icon: 'lucideListChecks' },
    { path: '/runs', key: 'runs', label: 'Runs', icon: 'lucideHistory' },
    { path: '/logs', key: 'logs', label: 'Logs', icon: 'lucideFileText' },
  ];

  constructor() {
    inject(Router)
      .events.pipe(takeUntilDestroyed())
      .subscribe((event) => {
        if (!(event instanceof NavigationEnd)) return;
        const section = event.urlAfterRedirects.split(/[/?#]/)[1];
        this.activeMenu.set(section === 'executions' ? 'runs' : (section ?? 'jobs'));
        const main = this.main();
        if (main) main.nativeElement.scrollTop = 0;
      });
  }
}
