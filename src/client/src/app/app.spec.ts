import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { App } from './app';
import { LiveUpdates } from './live-updates';

describe('App', () => {
  it('shows navigation and the connection state', async () => {
    const connection = signal('Connecting');
    await TestBed.configureTestingModule({
      imports: [App],
      providers: [provideRouter([]), { provide: LiveUpdates, useValue: { connection } }],
    }).compileComponents();
    const fixture = TestBed.createComponent(App);
    await fixture.whenStable();
    const root: HTMLElement = fixture.nativeElement;
    expect([...root.querySelectorAll('nav a')].map((link) => link.textContent?.trim())).toEqual([
      'Jobs',
      'Runs',
      'Logs',
    ]);
    expect(root.querySelector('[role="status"]')?.textContent?.trim()).toBe('Connecting');

    connection.set('Live');
    await fixture.whenStable();
    expect(root.querySelector('[role="status"]')?.textContent?.trim()).toBe('Live updates');
  });
});
