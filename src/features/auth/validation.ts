import { z } from 'zod';

export const loginSchema = z.object({
  email: z.string().trim().email('validation.email'),
  password: z.string().min(1, 'validation.required'),
});
export type LoginInput = z.infer<typeof loginSchema>;

export const registerSchema = z.object({
  fullName: z.string().trim().min(2, 'validation.nameMin').max(60, 'validation.nameMax'),
  email: z.string().trim().email('validation.email'),
  password: z.string().min(8, 'validation.passwordMin'),
});
export type RegisterInput = z.infer<typeof registerSchema>;

export const forgotPasswordSchema = z.object({
  email: z.string().trim().email('validation.email'),
});
export type ForgotPasswordInput = z.infer<typeof forgotPasswordSchema>;
