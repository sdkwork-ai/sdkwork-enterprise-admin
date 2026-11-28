import type { FieldError } from './field-error';

export interface ProblemDetail {
  type: string;
  title: string;
  status: number;
  detail?: string;
  instance?: string;
  code: number;
  traceId: string;
  i18nKey?: string;
  locale?: string;
  errors?: FieldError[];
}
