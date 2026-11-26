import nodemailer, { type Transporter } from "nodemailer";

export interface MailTransportContext {
  transporter: Transporter;
  defaultFrom: string;
  isTestAccount: boolean;
}

const DEFAULT_FROM_ADDRESS =
  '"Nordex Global Procurement" <no-reply@nordex-online.com>';

export async function createMailTransport(): Promise<MailTransportContext> {
  const smtpHost = process.env.SMTP_HOST?.trim();
  const defaultFrom = process.env.SMTP_FROM?.trim() || DEFAULT_FROM_ADDRESS;

  if (smtpHost) {
    const port = Number(process.env.SMTP_PORT || 587);
    const secure =
      process.env.SMTP_SECURE !== undefined
        ? process.env.SMTP_SECURE === "true"
        : port === 465;
    const user = process.env.SMTP_USER?.trim();
    const pass = process.env.SMTP_PASS;

    const transporter = nodemailer.createTransport({
      host: smtpHost,
      port,
      secure,
      ...(user ? { auth: { user, pass } } : {}),
    });

    return {
      transporter,
      defaultFrom,
      isTestAccount: false,
    };
  }

  const testAccount = await nodemailer.createTestAccount();
  const transporter = nodemailer.createTransport({
    host: "smtp.ethereal.email",
    port: 587,
    secure: false,
    auth: {
      user: testAccount.user,
      pass: testAccount.pass,
    },
  });

  return {
    transporter,
    defaultFrom,
    isTestAccount: true,
  };
}
