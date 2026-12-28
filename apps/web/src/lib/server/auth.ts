import "server-only";
import { betterAuth } from "better-auth";
import { prismaAdapter } from "better-auth/adapters/prisma";
import { APIError, createAuthMiddleware } from "better-auth/api";
import { nextCookies } from "better-auth/next-js";
import { admin } from "better-auth/plugins";
import { db } from "@/lib/server/db";
import { flagOn } from "@/lib/server/flags";
import { sendMail } from "@/lib/server/mailer";

const adminEmails = (process.env.ADMIN_EMAILS ?? "").split(",").map((e) => e.trim().toLowerCase()).filter(Boolean);

function build() {
  return betterAuth({
    appName: "Frha AI",
    baseURL: process.env.BETTER_AUTH_URL,
    secret: process.env.BETTER_AUTH_SECRET,
    database: prismaAdapter(db(), { provider: "postgresql" }),
    emailAndPassword: {
      enabled: true,
      requireEmailVerification: true,
      // Sign-ups stay closed until email delivery (SMTP) is configured, so nobody waits for a mail that never comes.
      disableSignUp: process.env.DISABLE_SIGNUP === "1",
      minPasswordLength: 10,
      sendResetPassword: async ({ user, url }) => {
        await sendMail(user.email, "Reset your Frha AI password", `Open this link to choose a new password:\n\n${url}\n\nIf you didn't ask for this, ignore this email.`);
      },
    },
    emailVerification: {
      sendOnSignUp: true,
      autoSignInAfterVerification: true,
      sendVerificationEmail: async ({ user, url }) => {
        await sendMail(user.email, "Verify your Frha AI email", `Welcome to Frha AI. Confirm your email address:\n\n${url}`);
      },
    },
    session: { expiresIn: 60 * 60 * 24 * 30, updateAge: 60 * 60 * 24 },
    rateLimit: {
      enabled: true,
      window: 60,
      max: 30,
      // Read once per page view; it must not use up the allowance that protects sign-in.
      customRules: { "/get-session": { window: 60, max: 600 } },
    },
    // Cloudflare sets cf-connecting-ip itself; x-forwarded-for can be faked by the visitor to dodge the rate limit.
    advanced: { ipAddress: { ipAddressHeaders: ["cf-connecting-ip", "x-forwarded-for"] } },
    hooks: {
      before: createAuthMiddleware(async (ctx) => {
        if (ctx.path === "/sign-up/email" && !(await flagOn("registration"))) throw new APIError("FORBIDDEN", { message: "Sign up is disabled" });
      }),
    },
    databaseHooks: {
      user: {
        create: {
          before: async (user) => ({ data: { ...user, role: adminEmails.includes(user.email.toLowerCase()) ? "admin" : "user" } }),
        },
      },
    },
    plugins: [admin(), nextCookies()],
  });
}

type Auth = ReturnType<typeof build>;
const g = globalThis as unknown as { __frhaAuth?: Auth };

/** Lazily constructed so builds and pages without a database still work (Guest Mode). */
export function auth(): Auth {
  g.__frhaAuth ??= build();
  return g.__frhaAuth;
}

export const authConfigured = () => !!(process.env.DATABASE_URL && process.env.BETTER_AUTH_SECRET);
