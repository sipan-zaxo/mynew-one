import { toAppError, AppError } from '@/lib/errors';
import { supabase } from '@/lib/supabase/client';

import type { CompleteOnboardingInput, Profile } from '../types/auth.types';
import { mapProfileRow } from './mappers';

export interface UpdateProfileInput {
  fullName?: string;
  username?: string;
  bio?: string | null;
  avatarUrl?: string | null;
  skills?: string[];
  portfolioUrl?: string | null;
}

export const profileRepository = {
  async getMe(): Promise<Profile | null> {
    const { data: auth } = await supabase.auth.getUser();
    if (!auth.user) return null;

    const { data, error } = await supabase
      .from('profiles')
      .select('*')
      .eq('id', auth.user.id)
      .maybeSingle();
    if (error) throw toAppError(error);
    return data ? mapProfileRow(data) : null;
  },

  async update(input: UpdateProfileInput): Promise<Profile> {
    const { data: auth } = await supabase.auth.getUser();
    if (!auth.user) throw new AppError('AUTH_INVALID_CREDENTIALS', 'errors.generic');

    const patch: Record<string, unknown> = {};
    if (input.fullName !== undefined) patch.full_name = input.fullName;
    if (input.username !== undefined) patch.username = input.username;
    if (input.bio !== undefined) patch.bio = input.bio;
    if (input.avatarUrl !== undefined) patch.avatar_url = input.avatarUrl;
    if (input.skills !== undefined) patch.skills = input.skills;
    if (input.portfolioUrl !== undefined) patch.portfolio_url = input.portfolioUrl;

    const { data, error } = await supabase
      .from('profiles')
      .update(patch)
      .eq('id', auth.user.id)
      .select()
      .single();
    if (error) throw toAppError(error);
    return mapProfileRow(data);
  },

  async completeOnboarding(input: CompleteOnboardingInput): Promise<Profile> {
    const { data: auth } = await supabase.auth.getUser();
    if (!auth.user) throw new AppError('AUTH_INVALID_CREDENTIALS', 'errors.generic');

    const { data, error } = await supabase
      .from('profiles')
      .update({
        university_id: input.universityId,
        department_id: input.departmentId,
        stage: input.stage,
        ...(input.avatarUrl ? { avatar_url: input.avatarUrl } : null),
        onboarded_at: new Date().toISOString(),
      })
      .eq('id', auth.user.id)
      .select()
      .single();
    if (error) throw toAppError(error);

    if (input.interestIds.length > 0) {
      const { error: interestsError } = await supabase.from('user_interests').upsert(
        input.interestIds.map((interestId) => ({
          user_id: auth.user.id,
          interest_id: interestId,
        })),
      );
      if (interestsError) throw toAppError(interestsError);
    }

    return mapProfileRow(data);
  },

  /** Uploads the avatar to storage and returns its public URL. */
  async uploadAvatar(localUri: string): Promise<string> {
    const { data: auth } = await supabase.auth.getUser();
    if (!auth.user) throw new AppError('AUTH_INVALID_CREDENTIALS', 'errors.generic');

    const response = await fetch(localUri);
    const arrayBuffer = await response.arrayBuffer();

    const path = `${auth.user.id}/avatar.jpg`;
    const { error } = await supabase.storage.from('avatars').upload(path, arrayBuffer, {
      contentType: 'image/jpeg',
      upsert: true,
    });
    if (error) throw toAppError(error);

    const { data } = supabase.storage.from('avatars').getPublicUrl(path);
    // Cache-bust: the path is stable across re-uploads.
    return `${data.publicUrl}?v=${Date.now()}`;
  },
};
