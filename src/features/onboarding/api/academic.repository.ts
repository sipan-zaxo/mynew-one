import { toAppError } from '@/lib/errors';
import { pickLocalized } from '@/lib/i18n';
import { supabase } from '@/lib/supabase/client';

import type { College, Department, Interest, University } from '../types/onboarding.types';

export const academicRepository = {
  async getUniversities(): Promise<University[]> {
    const { data, error } = await supabase
      .from('universities')
      .select('id, name, city, logo_url')
      .order('slug');
    if (error) throw toAppError(error);
    return data.map((row) => ({
      id: row.id,
      name: pickLocalized(row.name),
      city: row.city,
      logoUrl: row.logo_url,
    }));
  },

  async getColleges(universityId: string): Promise<College[]> {
    const { data, error } = await supabase
      .from('colleges')
      .select('id, name')
      .eq('university_id', universityId);
    if (error) throw toAppError(error);
    return data.map((row) => ({ id: row.id, name: pickLocalized(row.name) }));
  },

  async getDepartments(collegeId: string): Promise<Department[]> {
    const { data, error } = await supabase
      .from('departments')
      .select('id, name, stages')
      .eq('college_id', collegeId);
    if (error) throw toAppError(error);
    return data.map((row) => ({
      id: row.id,
      name: pickLocalized(row.name),
      stages: row.stages,
    }));
  },

  async getInterests(): Promise<Interest[]> {
    const { data, error } = await supabase.from('interests').select('id, slug, name, icon');
    if (error) throw toAppError(error);
    return data.map((row) => ({
      id: row.id,
      slug: row.slug,
      name: pickLocalized(row.name),
      icon: row.icon,
    }));
  },
};
