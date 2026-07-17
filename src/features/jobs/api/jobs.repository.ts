import { AppError, toAppError } from '@/lib/errors';
import { supabase } from '@/lib/supabase/client';

const PAGE_SIZE = 15;

export const JOB_TYPES = ['full_time', 'part_time', 'internship', 'remote', 'freelance'] as const;
export type JobType = (typeof JOB_TYPES)[number];

export type ApplicationStatus = 'applied' | 'viewed' | 'shortlisted' | 'rejected' | 'hired';

export interface Job {
  id: string;
  companyId: string;
  companyName: string;
  companyCity: string | null;
  companyVerified: boolean;
  createdBy: string | null;
  title: string;
  description: string;
  type: JobType;
  city: string | null;
  salaryMin: number | null;
  salaryMax: number | null;
  salaryCurrency: string;
  applyUrl: string | null;
  status: 'open' | 'closed' | 'draft';
  applicationsCount: number;
  createdAt: string;
}

export interface JobApplication {
  id: string;
  jobId: string;
  jobTitle: string;
  companyName: string;
  status: ApplicationStatus;
  createdAt: string;
}

export interface Applicant {
  id: string;
  name: string;
  username: string;
  avatarUrl: string | null;
  resumePath: string | null;
  coverNote: string | null;
  status: ApplicationStatus;
  createdAt: string;
}

export interface JobsPage {
  items: Job[];
  nextCursor: string | null;
}

const JOB_SELECT =
  'id, company_id, title, description, type, city, salary_min, salary_max, salary_currency, ' +
  'apply_url, status, applications_count, created_at, ' +
  'company:companies(id, name, city, is_verified, created_by)';

function mapJob(row: any): Job {
  return {
    id: row.id,
    companyId: row.company_id,
    companyName: row.company?.name ?? '',
    companyCity: row.company?.city ?? null,
    companyVerified: row.company?.is_verified ?? false,
    createdBy: row.company?.created_by ?? null,
    title: row.title,
    description: row.description,
    type: row.type,
    city: row.city,
    salaryMin: row.salary_min === null ? null : Number(row.salary_min),
    salaryMax: row.salary_max === null ? null : Number(row.salary_max),
    salaryCurrency: row.salary_currency ?? 'IQD',
    applyUrl: row.apply_url,
    status: row.status,
    applicationsCount: row.applications_count,
    createdAt: row.created_at,
  };
}

async function requireUserId(): Promise<string> {
  const { data } = await supabase.auth.getSession();
  const userId = data.session?.user.id;
  if (!userId) throw new AppError('AUTH_INVALID_CREDENTIALS', 'errors.generic');
  return userId;
}

function slugify(name: string): string {
  return (
    name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/(^-|-$)/g, '')
      .slice(0, 40) || 'company'
  );
}

export const jobsRepository = {
  async search(
    filters: { query?: string; type?: JobType },
    cursor?: string,
  ): Promise<JobsPage> {
    let q = supabase
      .from('jobs')
      .select(JOB_SELECT)
      .eq('status', 'open')
      .order('created_at', { ascending: false })
      .order('id', { ascending: false })
      .limit(PAGE_SIZE);
    if (filters.type) q = q.eq('type', filters.type);
    if (filters.query?.trim())
      q = q.textSearch('search_tsv', filters.query.trim(), { type: 'plain', config: 'simple' });
    if (cursor) {
      const [sortValue, id] = atob(cursor).split('|');
      q = q.or(`created_at.lt.${sortValue},and(created_at.eq.${sortValue},id.lt.${id})`);
    }
    const { data, error } = await q;
    if (error) throw toAppError(error);
    const rows = data as any[];
    const last = rows[rows.length - 1];
    return {
      items: rows.map(mapJob),
      nextCursor:
        rows.length === PAGE_SIZE && last ? btoa(`${last.created_at}|${last.id}`) : null,
    };
  },

  async getById(id: string): Promise<{ job: Job; myApplicationStatus: ApplicationStatus | null }> {
    const { data: sessionData } = await supabase.auth.getSession();
    const userId = sessionData.session?.user.id ?? null;
    const [jobRes, applicationRes] = await Promise.all([
      supabase.from('jobs').select(JOB_SELECT).eq('id', id).single(),
      userId
        ? supabase
            .from('job_applications')
            .select('status')
            .eq('job_id', id)
            .eq('user_id', userId)
            .maybeSingle()
        : Promise.resolve({ data: null, error: null }),
    ]);
    if (jobRes.error) throw toAppError(jobRes.error);
    return {
      job: mapJob(jobRes.data),
      myApplicationStatus: (applicationRes.data?.status as ApplicationStatus) ?? null,
    };
  },

  async postJob(input: {
    companyName: string;
    title: string;
    description: string;
    type: JobType;
    city?: string;
    salaryMin?: number;
    salaryMax?: number;
    salaryCurrency: string;
    applyUrl?: string;
  }): Promise<string> {
    const userId = await requireUserId();

    // Reuse the caller's company of the same name, else create it.
    const { data: existing } = await supabase
      .from('companies')
      .select('id')
      .eq('created_by', userId)
      .ilike('name', input.companyName.trim())
      .maybeSingle();

    let companyId = existing?.id as string | undefined;
    if (!companyId) {
      const slug = `${slugify(input.companyName)}-${Math.random().toString(36).slice(2, 6)}`;
      const { data: company, error } = await supabase
        .from('companies')
        .insert({ name: input.companyName.trim(), slug, created_by: userId, city: input.city ?? null })
        .select('id')
        .single();
      if (error || !company) throw toAppError(error);
      companyId = company.id;
    }

    const { data: job, error: jobError } = await supabase
      .from('jobs')
      .insert({
        company_id: companyId,
        title: input.title.trim(),
        description: input.description.trim(),
        type: input.type,
        city: input.city?.trim() || null,
        salary_min: input.salaryMin ?? null,
        salary_max: input.salaryMax ?? null,
        salary_currency: input.salaryCurrency,
        apply_url: input.applyUrl?.trim() || null,
      })
      .select('id')
      .single();
    if (jobError || !job) throw toAppError(jobError);
    return job.id;
  },

  /** Upload the resume, record it, then apply. */
  async apply(
    jobId: string,
    input: { resume: { uri: string; name: string; mimeType: string }; coverNote?: string },
  ): Promise<void> {
    const userId = await requireUserId();
    const safeName = input.resume.name.replace(/[^\w.-]+/g, '_').slice(-80);
    const path = `${userId}/${Date.now()}-${safeName}`;

    const response = await fetch(input.resume.uri);
    const body = await response.arrayBuffer();
    const { error: uploadError } = await supabase.storage
      .from('resumes')
      .upload(path, body, { contentType: input.resume.mimeType });
    if (uploadError) throw toAppError(uploadError);

    const { data: resume, error: resumeError } = await supabase
      .from('resumes')
      .insert({ user_id: userId, file_path: path, file_name: input.resume.name })
      .select('id')
      .single();
    if (resumeError || !resume) {
      await supabase.storage.from('resumes').remove([path]);
      throw toAppError(resumeError);
    }

    const { error } = await supabase.from('job_applications').insert({
      job_id: jobId,
      user_id: userId,
      resume_id: resume.id,
      resume_path: path,
      cover_note: input.coverNote?.trim() || null,
    });
    if (error) throw toAppError(error);
  },

  async myApplications(): Promise<JobApplication[]> {
    const userId = await requireUserId();
    const { data, error } = await supabase
      .from('job_applications')
      .select('id, job_id, status, created_at, job:jobs(title, company:companies(name))')
      .eq('user_id', userId)
      .order('created_at', { ascending: false })
      .limit(100);
    if (error) throw toAppError(error);
    return (data as any[]).map((row) => ({
      id: row.id,
      jobId: row.job_id,
      jobTitle: row.job?.title ?? '',
      companyName: row.job?.company?.name ?? '',
      status: row.status,
      createdAt: row.created_at,
    }));
  },

  async myJobs(): Promise<Job[]> {
    const userId = await requireUserId();
    const { data, error } = await supabase
      .from('jobs')
      .select(JOB_SELECT)
      .order('created_at', { ascending: false })
      .limit(100);
    if (error) throw toAppError(error);
    return (data as any[]).map(mapJob).filter((job) => job.createdBy === userId);
  },

  async applicants(jobId: string): Promise<Applicant[]> {
    const { data, error } = await supabase
      .from('job_applications')
      .select(
        'id, resume_path, cover_note, status, created_at, ' +
          'applicant:profiles!job_applications_user_id_fkey(full_name, username, avatar_url)',
      )
      .eq('job_id', jobId)
      .order('created_at', { ascending: false })
      .limit(200);
    if (error) throw toAppError(error);
    return (data as any[]).map((row) => ({
      id: row.id,
      name: row.applicant?.full_name ?? '',
      username: row.applicant?.username ?? '',
      avatarUrl: row.applicant?.avatar_url ?? null,
      resumePath: row.resume_path,
      coverNote: row.cover_note,
      status: row.status,
      createdAt: row.created_at,
    }));
  },

  async setApplicationStatus(applicationId: string, status: ApplicationStatus): Promise<void> {
    const { error } = await supabase
      .from('job_applications')
      .update({ status })
      .eq('id', applicationId);
    if (error) throw toAppError(error);
  },

  async resumeUrl(path: string): Promise<string> {
    const { data, error } = await supabase.storage.from('resumes').createSignedUrl(path, 3600);
    if (error) throw toAppError(error);
    return data.signedUrl;
  },

  async closeJob(jobId: string): Promise<void> {
    const { error } = await supabase.from('jobs').update({ status: 'closed' }).eq('id', jobId);
    if (error) throw toAppError(error);
  },
};
