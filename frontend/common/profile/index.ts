// Public entry point of frontend/common/profile (A1, docs/plan.md §1 rule 4): other modules import only what is
// listed here: what the other modules use, nothing more.
export { ProfilePhoto } from './components/ProfilePhoto';
export { useUpdatePassword } from './hooks/profile';
export { registerProfileLanguageSaver } from './services/languageSaver';
