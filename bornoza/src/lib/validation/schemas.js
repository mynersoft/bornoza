import { z } from "zod";

export const loginFormSchema = z.object({
  email: z.string().trim().email("Please enter a valid email address."),
  password: z.string().min(6, "Password must be at least 6 characters."),
});

export const registerFormSchema = z
  .object({
    name: z.string().trim().min(2, "Full name must be at least 2 characters.").max(80),
    email: z.string().trim().email("Please enter a valid email address."),
    password: z.string().min(6, "Password must be at least 6 characters.").max(128),
    confirmPassword: z.string().min(6, "Please confirm your password."),
  })
  .refine((data) => data.password === data.confirmPassword, {
    message: "Passwords do not match.",
    path: ["confirmPassword"],
  });

export const forgotPasswordFormSchema = z.object({
  email: z.string().trim().email("Please enter a valid email address."),
});

export const ttsSpeakRequestSchema = z.object({
  text: z.string().trim().min(1, "Text is required.").max(2000, "Text is too long."),
  languageCode: z.string().trim().min(2).max(20).optional().default("en-US"),
  voiceName: z.string().trim().min(2).max(64).optional().default("en-US-Neural2-F"),
  speakingRate: z.number().min(0.5).max(2.0).optional().default(1.0),
});
