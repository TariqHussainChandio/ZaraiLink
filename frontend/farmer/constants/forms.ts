// Farm and crop form helpers: area and date checks, growth stages and display formatting.
import type { FarmerText } from '../i18n/translations';
import type { FarmCropWithCrop } from '../types/farmer';

// What the farm and crop forms accept (FA-22). Shared by both forms and by the lists that show the saved values.

/** The stages a farmer picks from. The column is free text, so a stage saved before this list existed still shows (see
 * `growthStageOptions`). */
const GROWTH_STAGES = ['Planned', 'Sown', 'Growing', 'Flowering', 'Ready to harvest', 'Harvested'] as const;

/** The text key of each listed stage. The saved value stays the English word (the column is shared free text), so only
 * the label is translated (D21). */
const GROWTH_STAGE_KEYS: Record<(typeof GROWTH_STAGES)[number], string> = {
  Planned: 'growthStage.planned',
  Sown: 'growthStage.sown',
  Growing: 'growthStage.growing',
  Flowering: 'growthStage.flowering',
  'Ready to harvest': 'growthStage.readyToHarvest',
  Harvested: 'growthStage.harvested',
};

/** A stage in the reader's language; a stage that is not on the list is shown as it was saved. */
function stageLabel(stage: string, t: FarmerText): string {
  const key = GROWTH_STAGE_KEYS[stage as keyof typeof GROWTH_STAGE_KEYS];
  return key ? t(key) : stage;
}

/** Digits with an optional decimal point: "2", "2.5". A comma is refused rather than guessed at: "2,5" and "1,200" read
 * differently in different places, and the old form saved neither (audit FA-22). */
const AREA_PATTERN = /^\d+(\.\d+)?$/;

// True when the area box is empty or holds a positive number like "2.5".
export function isValidArea(text: string): boolean {
  const trimmed = text.trim();
  return trimmed === '' || (AREA_PATTERN.test(trimmed) && Number(trimmed) > 0);
}

/** The number to send, or `null` for an empty box. Call after `isValidArea` has passed. */
export function parseArea(text: string): number | null {
  const trimmed = text.trim();
  return trimmed === '' ? null : Number(trimmed);
}

/** "2026-03-14" and a real calendar day: "2026-02-30" is refused, not rolled into March. */
export function isValidDate(text: string): boolean {
  const trimmed = text.trim();
  if (trimmed === '') return true;
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(trimmed);
  if (!match) return false;
  const [year, month, day] = [Number(match[1]), Number(match[2]), Number(match[3])];
  const date = new Date(Date.UTC(year, month - 1, day));
  return date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day;
}

/** The stage chips, plus the saved stage when it is not one of them, so editing an old record never drops it. */
export function growthStageOptions(current: string, t: FarmerText): { value: string; label: string }[] {
  const listed = GROWTH_STAGES.map(stage => ({ value: stage as string, label: stageLabel(stage, t) }));
  return current && !GROWTH_STAGES.some(stage => stage === current) ? [{ value: current, label: current }, ...listed] : listed;
}

// A crop's name for display comes from the shared `cropLabel` (common/constants/crops.ts), so a consultation shows the
// same Urdu name as the farm screens (D21).
export { cropLabel } from '../../common/constants/crops';

/** A unit of area by its code: acre, kanal and marla in the reader's language (ایکڑ، کنال، مرلہ), any other unit by the
 * label the reference data gives it. */
export function areaUnitLabel(code: string, label: string, t: FarmerText): string {
  return t(`units.${code}`, { defaultValue: label });
}

/** "10 Acre", or just "10" when the unit is not known; `null` when no area is recorded. The figure keeps Western digits
 * (plan-localization §4). */
export function formatArea(
  area: number | null,
  unitCode: string | null,
  units: { code: string; label: string }[],
  t: FarmerText,
): string | null {
  if (area === null) return null;
  const known = units.find(u => u.code === unitCode);
  const unit = known ? areaUnitLabel(known.code, known.label, t) : unitCode;
  return [area.toLocaleString('en-PK'), unit].filter(Boolean).join(' ');
}

/** What a crop row says under its name: "Basmati · Flowering", or nothing yet. */
export function cropMeta(crop: Pick<FarmCropWithCrop, 'variety' | 'growth_stage'>, t: FarmerText): string | undefined {
  return [crop.variety, crop.growth_stage ? stageLabel(crop.growth_stage, t) : null].filter(Boolean).join(' · ') || undefined;
}
