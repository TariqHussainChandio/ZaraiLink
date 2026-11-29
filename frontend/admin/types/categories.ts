// A marketplace category as the admin edits it (D21): both names raw (AdminCategory), and the create and change bodies,
// which carry `name_ur` (null clears it). The generated contract is the source of truth (AGENTS.md rule 9).
export type { AdminCategory, CategoryInput, CategoryUpdateInput } from '../../services/api/generated/types.gen';
