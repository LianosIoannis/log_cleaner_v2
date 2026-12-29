import { TestBed } from '@angular/core/testing';
import { CronSchedule } from './cron-schedule';

describe('CronSchedule', () => {
  it('updates the expression from a daily time and keeps it editable as five fields', async () => {
    const fixture = TestBed.createComponent(CronSchedule);
    fixture.componentRef.setInput('value', '0 2 * * *');
    await fixture.whenStable();
    const root: HTMLElement = fixture.nativeElement;
    const time = root.querySelector<HTMLInputElement>('input[type="time"]');
    expect(time?.value).toBe('02:00');
    if (!time) throw new Error('Daily time input is missing.');
    time.value = '18:45';
    time.dispatchEvent(new Event('input'));
    await fixture.whenStable();
    expect(fixture.componentInstance.value()).toBe('45 18 * * *');
    expect(fixture.componentInstance.description()).toContain('18:45');
    expect(fixture.componentInstance.nextRun()).not.toBe('Enter a valid schedule');

    fixture.componentInstance.showCustom();
    await fixture.whenStable();
    const slots = root.querySelectorAll('input');
    expect([...slots].map((slot) => slot.value)).toEqual(['45', '18', '*', '*', '*']);
    slots[4].value = 'MON-FRI';
    slots[4].dispatchEvent(new Event('input'));
    await fixture.whenStable();
    expect(fixture.componentInstance.value()).toBe('45 18 * * MON-FRI');
    expect(fixture.componentInstance.description()).toMatch(/Monday through Friday/i);
  });

  it('opens advanced expressions in full and flags invalid changes', async () => {
    const fixture = TestBed.createComponent(CronSchedule);
    fixture.componentRef.setInput('value', '0 30 2 * * *');
    await fixture.whenStable();
    const root: HTMLElement = fixture.nativeElement;
    const expression = root.querySelector<HTMLInputElement>('input[type="text"]');
    expect(expression?.value).toBe('0 30 2 * * *');
    if (!expression) throw new Error('Full cron input is missing.');
    expression.value = '0 80 * * *';
    expression.dispatchEvent(new Event('input'));
    await fixture.whenStable();
    expect(fixture.componentInstance.nextRun()).toBe('Enter a valid schedule');
    expect(fixture.componentInstance.description()).toBe('');
  });
});
