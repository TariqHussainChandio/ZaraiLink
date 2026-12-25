// The five user roles and their display labels.
import { lazyText } from '../../config/commonText';

export const ROLES = ['farmer', 'buyer', 'dealer', 'expert', 'admin'] as const;

export type Role = (typeof ROLES)[number];

/** The roles a person can sign up as (SRDS §4); admin is never public (§50). */
export type RegistrableRole = Exclude<Role, 'admin'>;

// The name shown on screen for each role, in the language shown when it is read (D21).
export const ROLE_LABELS: Record<Role, string> = lazyText({
  farmer: 'role.farmer',
  buyer: 'role.buyer',
  dealer: 'role.dealer',
  expert: 'role.expert',
  admin: 'role.admin',
});
