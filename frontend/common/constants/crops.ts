// A crop's name on screen. Crops are a system option: the server keeps the English name (the market's crop filter
// matches on it), and only the label follows the language (D21), in every module that shows a crop: farms, crops,
// consultations and the admin.
import { commonText } from '../../config/commonText';

/** A stored crop name in the language shown, read when it is called (at render). A crop the table does not know yet,
 * such as one an admin adds later, shows its stored name. Only the label changes: the crop id and name that are saved
 * or sent stay as they are. */
export function cropLabel(name: string): string {
  return commonText(`cropNames.${name}`, { defaultValue: name });
}
