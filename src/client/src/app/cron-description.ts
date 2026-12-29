import { Pipe, PipeTransform } from '@angular/core';
import { Cron } from 'croner';
import cronstrue from 'cronstrue';

export function describeCron(expression: string): string {
  const cron = expression.trim();
  if (!Cron.validate(cron).valid) return '';

  // Croner prefixes day fields with + when both day conditions must match.
  const logicalAndDayFields = /\s\+/.test(cron);
  try {
    return cronstrue.toString(cron.replace(/\s\+/g, ' '), {
      logicalAndDayFields,
      use24HourTimeFormat: true,
      verbose: true,
    });
  } catch {
    return '';
  }
}

@Pipe({ name: 'cronDescription' })
export class CronDescription implements PipeTransform {
  transform(expression: string) {
    return describeCron(expression);
  }
}
