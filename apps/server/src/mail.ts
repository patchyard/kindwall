import { createTransport } from "nodemailer";
import type { Settings } from "./settings";

export interface Email {
  to: string;
  subject: string;
  text: string;
}

export interface Mailer {
  readonly enabled: boolean;
  send(email: Email): Promise<void>;
}

/** SMTP when SMTP_URL is set; otherwise a mailer that sends nothing. */
export function openMailer(settings: Settings): Mailer {
  if (!settings.SMTP_URL) {
    return { enabled: false, send: async () => undefined };
  }
  const transport = createTransport(settings.SMTP_URL);
  return {
    enabled: true,
    async send(email) {
      await transport.sendMail({ from: settings.SMTP_FROM, ...email });
    },
  };
}
