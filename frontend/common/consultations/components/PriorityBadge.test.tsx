import React from 'react';
import { render, screen } from '@testing-library/react-native';
import { i18n } from '../../../config/i18n';
import type { ConsultationsText } from '../i18n/translations';
import { PriorityBadge, priorityLabel } from './PriorityBadge';

describe('PriorityBadge', () => {
  it.each([
    ['high', 'High priority'],
    ['medium', 'Medium priority'],
    ['low', 'Low priority'],
  ] as const)('says %s in words', async (priority, label) => {
    await render(<PriorityBadge priority={priority} />);
    expect(screen.getByText(label)).toBeTruthy();
    expect(priorityLabel(i18n.getFixedT('en', 'consultations') as ConsultationsText, priority)).toBe(label);
  });
});
