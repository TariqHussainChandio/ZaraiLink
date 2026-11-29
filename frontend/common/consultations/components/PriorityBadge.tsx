// Badge showing a consultation's priority with a flag icon.
import { Flag } from 'lucide-react-native';
import React from 'react';
import { Badge } from '../../components';
import type { ToneKey } from '../../../theme';
import type { ConsultationPriority } from '../../../expert';
import { useConsultationsText, type ConsultationsText } from '../i18n/translations';

// Words, never the raw value ("Priority: medium", FA-16). High is a warning, not the solid danger block, because a
// farmer marking a request urgent is not a failure.
const PRIORITY_TONE: Record<ConsultationPriority, ToneKey> = {
  high: 'warning',
  medium: 'info',
  low: 'neutral',
};

// Returns the readable label of a priority.
export function priorityLabel(t: ConsultationsText, priority: ConsultationPriority): string {
  return t(`priority.${priority}`);
}

/** How urgent the farmer or buyer said the request is. */
export function PriorityBadge({ priority }: { priority: ConsultationPriority }) {
  const t = useConsultationsText();
  return <Badge label={priorityLabel(t, priority)} tone={PRIORITY_TONE[priority]} icon={Flag} />;
}
