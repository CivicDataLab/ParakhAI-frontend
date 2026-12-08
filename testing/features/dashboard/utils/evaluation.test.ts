import { describe, expect, it } from 'vitest';
import { getEvaluatorLabel } from '@/features/dashboard/utils/evaluation';
import { AUDIT_TYPE } from '@/constants';

describe('getEvaluatorLabel', () => {
  it('maps each backend audit type to its evaluator label', () => {
    expect(getEvaluatorLabel(AUDIT_TYPE.TECHNICAL_AUDIT)).toBe('Technical Evaluator');
    expect(getEvaluatorLabel(AUDIT_TYPE.DOMAIN_AUDIT)).toBe('Domain Expert');
    expect(getEvaluatorLabel(AUDIT_TYPE.CULTURAL_AUDIT)).toBe('Cultural Expert');
  });

  it('accepts display labels as well as backend enums', () => {
    expect(getEvaluatorLabel('Domain')).toBe('Domain Expert');
  });

  it('falls back to the raw value or a dash when the type is unknown or missing', () => {
    expect(getEvaluatorLabel('SOMETHING_ELSE')).toBe('SOMETHING_ELSE');
    expect(getEvaluatorLabel(null)).toBe('--');
  });
});
