import { z } from "zod";

export const sessionRequestSchema = z.object({
  idToken: z.string().min(20),
});

export const loginFormSchema = z.object({
  email: z.email("Enter a valid email address"),
  password: z.string().min(8, "Password must be at least 8 characters"),
});

export type LoginFormValues = z.infer<typeof loginFormSchema>;
