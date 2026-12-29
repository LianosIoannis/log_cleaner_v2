import { HlmButtonImports } from '@ui/button';
import { HlmInputImports } from '@ui/input';
import { Component, inject, input, linkedSignal, output, signal } from '@angular/core';
import { FormField, form, min, pattern, required, validate } from '@angular/forms/signals';
import { firstValueFrom } from 'rxjs';
import { CleanerApi, DirectoryAction, Rule, RuleFields, errorMessage } from './api';

@Component({
  selector: 'app-rule-form',
  imports: [HlmButtonImports, HlmInputImports, FormField],
  template: `
    <form class="editor" (submit)="save($event)" novalidate>
      <h2>{{ rule() ? 'Edit cleanup rule' : 'New cleanup rule' }}</h2>
      <div class="field-grid">
        <label>Rule name <input hlmInput [formField]="fields.name" placeholder="Old logs" /></label>
        <label
          >Target type
          <select [formField]="fields.type">
            <option value="FILE">Files</option>
            <option value="DIRECTORY">Directories</option>
          </select>
        </label>
        <label class="wide"
          >Absolute glob
          <input
            hlmInput
            class="mono"
            [formField]="fields.pattern"
            placeholder="D:/logs/**/*.log"
          />
          <small>Enter an absolute path or a glob that matches your cleanup targets.</small>
        </label>
        <label
          >Size limit (MiB) <input hlmInput type="number" step="any" [formField]="fields.maxSizeMb"
        /></label>
        @if (model().type === 'FILE') {
          <label
            >Maximum age <input hlmInput [formField]="fields.maxAgeExpression" placeholder="7d"
          /></label>
        } @else {
          <label
            >Action
            <select [formField]="fields.directoryAction">
              <option value="EMPTY">Empty directory</option>
              <option value="DELETE_OLDEST">Delete oldest entries</option>
            </select>
          </label>
        }
        <label class="checkbox"
          ><input type="checkbox" [formField]="fields.enabled" /> Enabled</label
        >
      </div>
      @if (attempted() && fields().invalid()) {
        <div class="notice error" role="alert">
          @for (issue of fields().errorSummary(); track $index) {
            <div>{{ issue.message || 'Check the highlighted field.' }}</div>
          }
        </div>
      }
      @if (error()) {
        <p class="notice error" role="alert">{{ error() }}</p>
      }
      <div class="actions">
        <button hlmBtn type="submit" [disabled]="saving()">
          {{ saving() ? 'Saving…' : 'Save rule' }}
        </button>
        <button
          type="button"
          hlmBtn
          variant="outline"
          (click)="cancelled.emit()"
          [disabled]="saving()"
        >
          Cancel
        </button>
      </div>
    </form>
  `,
})
export class RuleForm {
  private readonly api = inject(CleanerApi);
  readonly jobId = input.required<number>();
  readonly rule = input<Rule | null>(null);
  readonly saved = output<void>();
  readonly cancelled = output<void>();
  readonly attempted = signal(false);
  readonly saving = signal(false);
  readonly error = signal('');

  readonly model = linkedSignal(() => {
    const rule = this.rule();
    return {
      name: rule?.name ?? '',
      type: rule?.type ?? 'FILE',
      pattern: rule?.pattern ?? '',
      enabled: rule?.enabled ?? true,
      maxSizeMb: rule?.maxSizeMb ?? null,
      maxAgeExpression: rule?.maxAgeExpression ?? '',
      directoryAction: rule?.directoryAction ?? ('EMPTY' as DirectoryAction),
    };
  });

  readonly fields = form(this.model, (path) => {
    required(path.name, { message: 'Enter a rule name.' });
    pattern(path.name, /\S/, { message: 'Enter a rule name.' });
    required(path.pattern, { message: 'Enter an absolute glob.' });
    pattern(path.pattern, /^(?:[A-Za-z]:[\\/]|[\\/])/, {
      message: 'The glob must start with an absolute path.',
    });
    min(path.maxSizeMb, Number.MIN_VALUE, { message: 'The size limit must be greater than zero.' });
    required(path.maxSizeMb, {
      when: ({ valueOf }) => valueOf(path.type) === 'DIRECTORY',
      message: 'Directory rules require a size limit.',
    });
    validate(path.maxAgeExpression, ({ value, valueOf }) => {
      if (valueOf(path.type) === 'FILE' && valueOf(path.maxSizeMb) === null && !value().trim()) {
        return { kind: 'fileLimit', message: 'File rules require a size limit or maximum age.' };
      }
      return null;
    });
  });

  async save(event: Event) {
    event.preventDefault();
    this.attempted.set(true);
    this.error.set('');
    if (this.fields().invalid() || this.saving()) return;

    this.saving.set(true);
    const rule = this.rule();
    const model = this.model();
    const fields: RuleFields = {
      ...model,
      name: model.name.trim(),
      pattern: model.pattern.trim(),
      maxAgeExpression: model.type === 'FILE' ? model.maxAgeExpression.trim() || null : null,
      directoryAction: model.type === 'DIRECTORY' ? model.directoryAction : null,
    };
    try {
      await firstValueFrom(
        rule ? this.api.updateRule(rule.id, fields) : this.api.createRule(this.jobId(), fields),
      );
      this.saved.emit();
    } catch (error) {
      this.error.set(errorMessage(error));
    } finally {
      this.saving.set(false);
    }
  }
}
