import { isAuthError } from '@supabase/supabase-js';

export type AppErrorCode =
  | 'NETWORK'
  | 'AUTH_INVALID_CREDENTIALS'
  | 'AUTH_EMAIL_TAKEN'
  | 'AUTH_WEAK_PASSWORD'
  | 'AUTH_OTP_INVALID'
  | 'AUTH_RATE_LIMITED'
  | 'NOT_FOUND'
  | 'VALIDATION'
  | 'SERVER';

export class AppError extends Error {
  constructor(
    public readonly code: AppErrorCode,
    /** i18n key rendered to the user. */
    public readonly messageKey: string,
    cause?: unknown,
  ) {
    super(code, { cause });
    this.name = 'AppError';
  }
}

/** Normalizes Supabase/fetch failures into the AppError taxonomy (docs/02 §1). */
export function toAppError(error: unknown): AppError {
  if (error instanceof AppError) return error;

  if (isAuthError(error)) {
    switch (error.code) {
      case 'invalid_credentials':
        return new AppError('AUTH_INVALID_CREDENTIALS', 'errors.invalidCredentials', error);
      case 'email_exists':
      case 'user_already_exists':
        return new AppError('AUTH_EMAIL_TAKEN', 'errors.emailTaken', error);
      case 'weak_password':
        return new AppError('AUTH_WEAK_PASSWORD', 'errors.weakPassword', error);
      case 'otp_expired':
      case 'otp_disabled':
        return new AppError('AUTH_OTP_INVALID', 'errors.otpInvalid', error);
      case 'over_request_rate_limit':
      case 'over_email_send_rate_limit':
        return new AppError('AUTH_RATE_LIMITED', 'errors.rateLimited', error);
      default:
        return new AppError('SERVER', 'errors.generic', error);
    }
  }

  if (error instanceof TypeError && /network|fetch/i.test(error.message)) {
    return new AppError('NETWORK', 'errors.network', error);
  }

  return new AppError('SERVER', 'errors.generic', error);
}
