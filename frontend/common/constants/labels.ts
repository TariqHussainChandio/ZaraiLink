// Human-readable labels for database codes (specialisations, payment methods, business types).
import type { ExpertSpecialization } from '../../expert';
import type { BusinessType } from '../auth';
import type { PaymentMethod } from '../payments';
import { lazyText } from '../../config/commonText';

// Display names for values the database stores as codes, shared by every screen that shows them. Each value is read in
// the language shown at that moment (lazyText, D21); the records keep their shape for every caller.

export const SPECIALIZATION_LABELS: Record<ExpertSpecialization, string> = lazyText({
  crop_management: 'specialization.crop_management',
  plant_diseases: 'specialization.plant_diseases',
  pest_management: 'specialization.pest_management',
  fertilizer_management: 'specialization.fertilizer_management',
  irrigation: 'specialization.irrigation',
  soil_management: 'specialization.soil_management',
  crop_nutrition: 'specialization.crop_nutrition',
  general_agriculture: 'specialization.general_agriculture',
});

// Labels for the payment methods a buyer can choose.
export const PAYMENT_METHOD_LABELS: Record<PaymentMethod, string> = lazyText({
  cod: 'paymentMethod.cod',
  jazzcash: 'paymentMethod.jazzcash',
  easypaisa: 'paymentMethod.easypaisa',
  card: 'paymentMethod.card',
});

// The five dealer business types decided on 2026-10-04 (A3b; SRDS §7).
export const BUSINESS_TYPE_LABELS: Record<BusinessType, string> = lazyText({
  agri_input_retailer: 'businessType.agri_input_retailer',
  wholesaler: 'businessType.wholesaler',
  distributor: 'businessType.distributor',
  manufacturer: 'businessType.manufacturer',
  other: 'businessType.other',
});
