import "server-only";
import nodemailer from "nodemailer";

/**
 * Sends transactional email (verification, password reset). If SMTP isn't configured,
 * the link is written to the server log in development, and an error is raised in production
 * so sign-up doesn't silently "succeed" without a way to verify.
 */
export async function sendMail(to: string, subject: string, text: string) {
  const url = process.env.SMTP_URL;
  // Explicit opt-in for test/staging servers: append mails to a file instead of sending.
  if (!url && process.env.MAIL_LOG_FILE) {
    const { appendFile } = await import("node:fs/promises");
    await appendFile(process.env.MAIL_LOG_FILE, JSON.stringify({ to, subject, text, at: new Date().toISOString() }) + "\n");
    return;
  }
  if (!url) {
    if (process.env.NODE_ENV === "production") throw new Error("Email delivery is not configured (SMTP_URL).");
    console.info(`[mail:dev] To: ${to}\nSubject: ${subject}\n${text}`);
    return;
  }
  const transport = nodemailer.createTransport(url);
  await transport.sendMail({ from: process.env.EMAIL_FROM || "Frha AI <no-reply@localhost>", to, subject, text });
}
