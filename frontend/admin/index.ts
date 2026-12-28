// Public entry point of frontend/admin (docs/plan.md §1 rule 4): other modules import only what is listed here.
export type { ReportStatus } from './types/reports';
export { AdminDrawerContent, AdminMenuButton } from './components/AdminMenu';
// The admin text, for the admin shell's screen titles (frontend/navigation/stacks/AdminNavigator.tsx).
export { useAdminText } from './i18n/translations';
