import { Component, computed, input, linkedSignal, model } from '@angular/core';
import type { FormValueControl } from '@angular/forms/signals';
import { HlmButtonImports } from '@ui/button';
import { HlmInputImports } from '@ui/input';
import { Cron } from 'croner';
import { describeCron } from './cron-description';

export const DEFAULT_CRON = '0 2 * * *';

const CRON_FIELDS = [
  { label: 'Minute', placeholder: '0' },
  { label: 'Hour', placeholder: '2' },
  { label: 'Day of month', placeholder: '*' },
  { label: 'Month', placeholder: '*' },
  { label: 'Day of week', placeholder: '*' },
];

type ScheduleMode = 'daily' | 'masked' | 'raw';

function splitFields(expression: string) {
  const slots = expression.split(' ');
  return slots.length === 5 ? slots : expression.trim().split(/\s+/);
}

function dailyTime(expression: string) {
  const match = /^(\d{1,2})\s+(\d{1,2})\s+\*\s+\*\s+\*$/.exec(expression.trim());
  if (!match) return '';
  const [, minutes, hours] = match;
  if (+minutes > 59 || +hours > 23) return '';
  return `${hours.padStart(2, '0')}:${minutes.padStart(2, '0')}`;
}

function scheduleMode(expression: string): ScheduleMode {
  if (dailyTime(expression)) return 'daily';
  return splitFields(expression).length === 5 ? 'masked' : 'raw';
}

@Component({
  selector: 'app-cron-schedule',
  imports: [HlmButtonImports, HlmInputImports],
  template: `
    <fieldset class="min-w-0 space-y-4" [disabled]="disabled()">
      <legend class="mb-3 text-sm font-semibold">Schedule</legend>
      <div class="schedule-tabs" aria-label="Schedule editor">
        <button
          hlmBtn
          variant="ghost"
          size="sm"
          type="button"
          class="schedule-tab"
          [attr.aria-pressed]="mode() === 'daily'"
          (click)="showDaily()"
        >
          Daily
        </button>
        <button
          hlmBtn
          variant="ghost"
          size="sm"
          type="button"
          class="schedule-tab"
          [attr.aria-pressed]="mode() !== 'daily'"
          (click)="showCustom()"
        >
          Custom cron
        </button>
      </div>
      @switch (mode()) {
        @case ('daily') {
          <label class="editor-label">
            Run time
            <input
              hlmInput
              class="schedule-time"
              type="time"
              [value]="time()"
              (input)="setTime($event)"
            />
          </label>
        }
        @case ('masked') {
          <div class="cron-mask">
            @for (field of cronFields; track field.label; let index = $index) {
              <label class="editor-label">
                {{ field.label }}
                <input
                  hlmInput
                  class="font-mono"
                  type="text"
                  spellcheck="false"
                  autocapitalize="off"
                  [value]="slots()[index]"
                  [placeholder]="field.placeholder"
                  (input)="setSlot(index, $event)"
                  (paste)="pasteExpression($event)"
                />
              </label>
            }
          </div>
          <button type="button" class="text-link" (click)="changeMode('raw')">
            Edit full expression
          </button>
        }
        @case ('raw') {
          <label class="editor-label">
            Cron expression
            <input
              hlmInput
              class="font-mono"
              type="text"
              spellcheck="false"
              autocapitalize="off"
              [value]="value()"
              placeholder="0 2 * * *"
              (input)="setRaw($event)"
            />
          </label>
          @if (slots().length === 5) {
            <button type="button" class="text-link" (click)="changeMode('masked')">
              Use five-field editor
            </button>
          }
        }
      }

      <div class="schedule-summary">
        <div>
          <span>Schedule in words</span>
          <strong>{{ description() || 'No description available' }}</strong>
          @if (value().trim()) {
            <code class="mt-1 block text-xs text-muted-foreground">{{ value().trim() }}</code>
          }
        </div>
        <div aria-live="polite">
          <span>Next scheduled run</span>
          <strong>{{ nextRun() }}</strong>
        </div>
      </div>
    </fieldset>
  `,
})
export class CronSchedule implements FormValueControl<string> {
  readonly value = model('');
  readonly timeZone = input('UTC');
  readonly disabled = input(false);
  readonly cronFields = CRON_FIELDS;
  readonly mode = linkedSignal(() => scheduleMode(this.value()));
  readonly slots = computed(() => splitFields(this.value()));
  readonly time = computed(() => dailyTime(this.value()));
  readonly description = computed(() => describeCron(this.value()));
  readonly nextRun = computed(() => {
    const expression = this.value().trim();
    const timeZone = this.timeZone().trim();
    if (!expression || !Cron.validate(expression).valid) return 'Enter a valid schedule';
    if (!timeZone) return 'Choose a time zone';
    try {
      const date = new Cron(expression, { timezone: timeZone }).nextRun();
      if (!date) return 'No upcoming run';
      return new Intl.DateTimeFormat(undefined, {
        dateStyle: 'medium',
        timeStyle: 'short',
        timeZone,
      }).format(date);
    } catch {
      return 'Check the schedule and time zone';
    }
  });

  showDaily() {
    if (!this.time()) this.value.set(DEFAULT_CRON);
    this.mode.set('daily');
  }

  showCustom() {
    this.mode.set(this.slots().length === 5 ? 'masked' : 'raw');
  }

  changeMode(mode: ScheduleMode) {
    this.mode.set(mode);
  }

  setTime(event: Event) {
    const value = (event.target as HTMLInputElement).value;
    if (!value) {
      this.value.set('');
    } else {
      const [hours, minutes] = value.split(':');
      this.value.set(`${Number(minutes)} ${Number(hours)} * * *`);
    }
    this.mode.set('daily');
  }

  setSlot(index: number, event: Event) {
    const input = event.target as HTMLInputElement;
    const slots = [...this.slots()];
    slots[index] = input.value.replace(/\s/g, '');
    input.value = slots[index];
    this.value.set(slots.join(' '));
    this.mode.set('masked');
  }

  setRaw(event: Event) {
    this.value.set((event.target as HTMLInputElement).value);
    this.mode.set('raw');
  }

  pasteExpression(event: ClipboardEvent) {
    const text = event.clipboardData?.getData('text').trim();
    if (!text || (!/\s/.test(text) && !text.startsWith('@'))) return;
    event.preventDefault();
    this.value.set(text.replace(/\s+/g, ' '));
    this.showCustom();
  }
}
