import { supabase } from '@/lib/supabase/client';
import { toAppError } from '@/lib/errors';

export interface SignUpInput {
  fullName: string;
  email: string;
  password: string;
}

export const authRepository = {
  async signUp({ fullName, email, password }: SignUpInput): Promise<void> {
    const { error } = await supabase.auth.signUp({
      email,
      password,
      options: { data: { full_name: fullName } },
    });
    if (error) throw toAppError(error);
  },

  async signIn(email: string, password: string): Promise<void> {
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    if (error) throw toAppError(error);
  },

  async signInAnonymously(): Promise<void> {
    const { error } = await supabase.auth.signInAnonymously();
    if (error) throw toAppError(error);
  },

  /** Verifies the 6-digit signup code (email template must include {{ .Token }}). */
  async verifySignupOtp(email: string, token: string): Promise<void> {
    const { error } = await supabase.auth.verifyOtp({ email, token, type: 'signup' });
    if (error) throw toAppError(error);
  },

  async resendSignupOtp(email: string): Promise<void> {
    const { error } = await supabase.auth.resend({ type: 'signup', email });
    if (error) throw toAppError(error);
  },

  async requestPasswordReset(email: string): Promise<void> {
    const { error } = await supabase.auth.resetPasswordForEmail(email, {
      redirectTo: 'unihub://reset-password',
    });
    if (error) throw toAppError(error);
  },

  async signOut(): Promise<void> {
    const { error } = await supabase.auth.signOut();
    if (error) throw toAppError(error);
  },
};
