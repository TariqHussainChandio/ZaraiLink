// Inventory: hook for the business name shown in the inventory app bar.
import { useDealerApplication } from '../../common/auth';
import { useAuthStore } from '../../state/authStore';
import { useInventoryText } from '../i18n/translations';

/** The name the inventory system's app bar shows: the dealer's registered business (SRDS §7), else their own name. */
export function useBusinessName(): string {
  const t = useInventoryText();
  const { data } = useDealerApplication();
  const fullName = useAuthStore(state => state.profile?.full_name);
  return data?.business_name || fullName || t('business.fallback');
}
