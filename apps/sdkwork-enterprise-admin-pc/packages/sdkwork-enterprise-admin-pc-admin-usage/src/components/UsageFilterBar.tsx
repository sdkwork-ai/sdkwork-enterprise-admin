import type { FormEvent, ReactNode } from 'react';
import type { UsageMessages } from '../i18n/manifest.ts';
import type { UsageFilterField, UsageFilterValues } from '../usageView.ts';

export interface UsageFilterBarProps {
  readonly fields: readonly UsageFilterField[];
  readonly value: UsageFilterValues;
  readonly messages: UsageMessages;
  readonly loading: boolean;
  readonly onChange: (value: UsageFilterValues) => void;
  readonly onApply: () => void;
  readonly onReset: () => void;
  readonly leading?: ReactNode;
  readonly trailing?: ReactNode;
}

interface TextFieldConfig {
  readonly value: string;
  readonly label: string;
  readonly placeholder: string;
  readonly withValue: (next: string) => UsageFilterValues;
}

/** Accessible filter toolbar shared by the usage pages. Date range inputs are always present. */
export function UsageFilterBar({ fields, value, messages, loading, onChange, onApply, onReset, leading, trailing }: UsageFilterBarProps) {
  const textFields: Readonly<Record<UsageFilterField, TextFieldConfig>> = {
    agent: {
      value: value.agentId,
      label: messages.agentId,
      placeholder: messages.agentIdPlaceholder,
      withValue: (next) => ({ ...value, agentId: next }),
    },
    model: {
      value: value.modelId,
      label: messages.modelId,
      placeholder: messages.modelIdPlaceholder,
      withValue: (next) => ({ ...value, modelId: next }),
    },
    user: {
      value: value.userId,
      label: messages.userId,
      placeholder: messages.userIdPlaceholder,
      withValue: (next) => ({ ...value, userId: next }),
    },
    department: {
      value: value.departmentId,
      label: messages.departmentId,
      placeholder: messages.departmentIdPlaceholder,
      withValue: (next) => ({ ...value, departmentId: next }),
    },
    application: {
      value: value.applicationId,
      label: messages.applicationId,
      placeholder: messages.applicationIdPlaceholder,
      withValue: (next) => ({ ...value, applicationId: next }),
    },
  };

  const submit = (event: FormEvent<HTMLFormElement>): void => {
    event.preventDefault();
    onApply();
  };

  return (
    <form className="ea-table-toolbar" aria-label={messages.filtersAriaLabel} onSubmit={submit}>
      {leading}
      <label className="ea-select-field">
        <span>{messages.fromDate}</span>
        <input
          type="date"
          aria-label={messages.fromDate}
          value={value.from}
          onChange={(event) => onChange({ ...value, from: event.target.value })}
        />
      </label>
      <label className="ea-select-field">
        <span>{messages.toDate}</span>
        <input
          type="date"
          aria-label={messages.toDate}
          value={value.to}
          onChange={(event) => onChange({ ...value, to: event.target.value })}
        />
      </label>
      {fields.map((field) => {
        const config = textFields[field];
        return (
          <label className="ea-select-field" key={field}>
            <span>{config.label}</span>
            <input
              type="text"
              aria-label={config.label}
              placeholder={config.placeholder}
              value={config.value}
              onChange={(event) => onChange(config.withValue(event.target.value))}
            />
          </label>
        );
      })}
      <span className="ea-toolbar-spacer" />
      <button className="ea-button is-primary" type="submit" disabled={loading}>{messages.applyFilters}</button>
      <button className="ea-button" type="button" disabled={loading} onClick={onReset}>{messages.resetFilters}</button>
      {trailing}
    </form>
  );
}
