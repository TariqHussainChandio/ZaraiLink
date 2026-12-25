// Turns Supabase auth errors into plain messages the user can act on.
import { AuthError } from '@supabase/supabase-js';
import { ERROR_CODE_MESSAGES, errorMessage } from '../../../utils/errorMessage';
import { authText } from '../i18n/translations';

// Each message is read when the error is mapped, so it comes in the language the app shows then (D21).

/** A request that never reached Supabase has no error code, so every mapper below would fall back to "Failed to sign in".
 * That says nothing about the cause or the fix; a lost connection is named instead. */
function connectionMessage(error: unknown): string | null {
  const message = errorMessage(error);
  return message === ERROR_CODE_MESSAGES.network || message === ERROR_CODE_MESSAGES.timeout ? message : null;
}

/** True when a send was refused only because one went out a moment ago. The code in the inbox is still good. */
export function isSendRateLimited(error: unknown): boolean {
  return error instanceof AuthError && (error.code === 'over_email_send_rate_limit' || error.code === 'over_request_rate_limit');
}

/** True when sign-in was refused because the email code was never entered. */
export function isEmailNotConfirmed(error: unknown): boolean {
  return error instanceof AuthError && error.code === 'email_not_confirmed';
}

/**
 * The same idea for the password flows (sign in, sign up, forgot and reset password). `invalid_credentials` means a
 * wrong password here, where in the one-time-code flow below it means a wrong code, so the two have separate mappers.
 */
export function mapPasswordFlowErrorMessage(error: unknown, fallbackMessage: string): string {
  const code = error instanceof AuthError ? error.code : undefined;
  const offline = connectionMessage(error);
  if (offline) return offline;

  switch (code) {
    case 'invalid_credentials':
      return authText('errors.wrongPassword');
    case 'email_not_confirmed':
    case 'phone_not_confirmed':
      return authText('errors.confirmEmailFirst');
    case 'user_already_exists':
    case 'email_exists':
    case 'phone_exists':
      return authText('errors.accountExists');
    case 'weak_password':
      return authText('errors.weakPassword');
    case 'same_password':
      return authText('errors.samePassword');
    // A3a: a password change confirmed with the emailed code (secure_password_change).
    case 'reauthentication_not_valid':
      return authText('errors.reauthCodeWrong');
    case 'reauthentication_needed':
      return authText('errors.reauthNeeded');
    case 'over_email_send_rate_limit':
    case 'over_sms_send_rate_limit':
    case 'over_request_rate_limit':
      return authText('errors.rateLimited');
    default:
      return fallbackMessage;
  }
}

/** Two-factor enrolment and verification: a wrong or expired code says so; everything else shows the screen's own text. */
export function mapMfaErrorMessage(error: unknown, fallbackMessage: string): string {
  const code = error instanceof AuthError ? error.code : undefined;
  const offline = connectionMessage(error);
  if (offline) return offline;

  switch (code) {
    case 'mfa_verification_failed':
    case 'mfa_challenge_expired':
    case 'mfa_verification_rejected':
      return authText('errors.mfaCodeWrong');
    case 'over_request_rate_limit':
      return authText('errors.rateLimited');
    default:
      return fallbackMessage;
  }
}

// P4 (4B.3): maps known GoTrue error codes to readable copy — a raw `error.message` off the SDK is inconsistent in
// tone and occasionally exposes implementation detail (e.g. Postgres error text). Falls back to `fallbackMessage`
// for anything not explicitly mapped, so an unrecognized error still shows something sensible rather than the raw
// string. This one is for the one-time-code flows (`invalid_credentials` there means a wrong code).
export function mapAuthErrorMessage(error: unknown, fallbackMessage: string): string {
  const code = error instanceof AuthError ? error.code : undefined;
  const offline = connectionMessage(error);
  if (offline) return offline;

  switch (code) {
    case 'otp_expired':
      return authText('errors.otpExpired');
    case 'invalid_credentials':
      return authText('errors.otpWrong');
    case 'over_email_send_rate_limit':
    case 'over_sms_send_rate_limit':
    case 'over_request_rate_limit':
      return authText('errors.rateLimited');
    default:
      return fallbackMessage;
  }
}
