import nodemailer, { type SendMailOptions, type SentMessageInfo, type Transporter } from "nodemailer";

export interface MailTransportContext {
  transporter: Transporter;
  defaultFrom: string;
  isTestAccount: boolean;
}

export interface SendEmailResult {
  sent: boolean;
  messageId?: string;
  previewUrl?: string;
  isTestAccount: boolean;
  error?: string;
}

interface EtherealCredentials {
  user: string;
  pass: string;
  host: string;
  port: number;
  secure: boolean;
  web: string;
  createdAt: number;
}

const DEFAULT_FROM_ADDRESS =
  '"Nordex Global Procurement" <no-reply@nordex-online.com>';

const ETHEREAL_TTL_MS = 25 * 60 * 1000; // Refresh Ethereal test accounts every 25 minutes
let cachedEtherealAccount: EtherealCredentials | null = null;

async function createFreshEtherealAccount(): Promise<EtherealCredentials> {
  const apiUrl = (process.env.ETHEREAL_API || "https://api.nodemailer.com").replace(/\/+$/, "");
  const headers: Record<string, string> = {
    "content-type": "application/json",
  };
  const apiKey = (process.env.ETHEREAL_API_KEY || "").replace(/\s*/g, "");
  if (apiKey) {
    headers.Authorization = `Bearer ${apiKey}`;
  }

  try {
    const response = await fetch(`${apiUrl}/user`, {
      method: "POST",
      headers,
      body: JSON.stringify({
        requestor: "vega-erp",
        version: "1.0.0",
      }),
    });

    if (response.ok) {
      const data = (await response.json()) as {
        status?: string;
        error?: string;
        user?: string;
        pass?: string;
        smtp?: { host?: string; port?: number; secure?: boolean };
        web?: string;
      };
      if (data.status === "success" && data.user && data.pass) {
        return {
          user: data.user,
          pass: data.pass,
          host: data.smtp?.host || "smtp.ethereal.email",
          port: data.smtp?.port ?? 587,
          secure: data.smtp?.secure ?? false,
          web: (data.web || "https://ethereal.email").replace(/\/+$/, ""),
          createdAt: Date.now(),
        };
      }
    }
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : String(err);
    console.warn("[mailer] Direct Ethereal API request failed, falling back to nodemailer:", msg);
  }

  const fallback = await nodemailer.createTestAccount();
  return {
    user: fallback.user,
    pass: fallback.pass,
    host: fallback.smtp?.host || "smtp.ethereal.email",
    port: fallback.smtp?.port ?? 587,
    secure: fallback.smtp?.secure ?? false,
    web: (fallback.web || "https://ethereal.email").replace(/\/+$/, ""),
    createdAt: Date.now(),
  };
}

async function getEtherealAccount(forceRefresh = false): Promise<EtherealCredentials> {
  const isExpired =
    !cachedEtherealAccount ||
    Date.now() - cachedEtherealAccount.createdAt > ETHEREAL_TTL_MS;

  if (forceRefresh || isExpired) {
    cachedEtherealAccount = await createFreshEtherealAccount();
  }
  return cachedEtherealAccount!;
}

function isAuthError(err: unknown): boolean {
  if (!err || typeof err !== "object") return false;
  const record = err as { code?: unknown; responseCode?: unknown; message?: unknown };
  const code = typeof record.code === "string" ? record.code : "";
  const responseCode = typeof record.responseCode === "number" ? record.responseCode : 0;
  const message = typeof record.message === "string" ? record.message : "";
  return (
    code === "EAUTH" ||
    responseCode === 535 ||
    /535|invalid login|authentication failed/i.test(message)
  );
}

export async function createMailTransport(options?: {
  forceFreshTestAccount?: boolean;
}): Promise<MailTransportContext> {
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

  const testAccount = await getEtherealAccount(Boolean(options?.forceFreshTestAccount));
  const transporter = nodemailer.createTransport({
    host: testAccount.host,
    port: testAccount.port,
    secure: testAccount.secure,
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

export async function sendMailWithFallback(
  mailOptions: SendMailOptions
): Promise<SendEmailResult> {
  const attemptSend = async (forceFreshTestAccount: boolean): Promise<{
    info: SentMessageInfo;
    isTestAccount: boolean;
  }> => {
    const { transporter, defaultFrom, isTestAccount } = await createMailTransport({
      forceFreshTestAccount,
    });
    const info = await transporter.sendMail({
      ...mailOptions,
      from: mailOptions.from || defaultFrom,
    });
    return { info, isTestAccount };
  };

  try {
    const { info, isTestAccount } = await attemptSend(false);
    const preview = isTestAccount ? nodemailer.getTestMessageUrl(info) : false;
    return {
      sent: true,
      messageId: typeof info?.messageId === "string" ? info.messageId : undefined,
      previewUrl: preview ? String(preview) : undefined,
      isTestAccount,
    };
  } catch (firstErr: unknown) {
    // If Ethereal test credentials expired (535 Authentication failed), refresh once and retry
    if (!process.env.SMTP_HOST?.trim() && isAuthError(firstErr)) {
      cachedEtherealAccount = null;
      try {
        const { info, isTestAccount } = await attemptSend(true);
        const preview = isTestAccount ? nodemailer.getTestMessageUrl(info) : false;
        return {
          sent: true,
          messageId: typeof info?.messageId === "string" ? info.messageId : undefined,
          previewUrl: preview ? String(preview) : undefined,
          isTestAccount,
        };
      } catch (retryErr: unknown) {
        const errorMsg = retryErr instanceof Error ? retryErr.message : String(retryErr);
        console.error("[mailer] Retry after Ethereal auth refresh failed:", errorMsg);
        return {
          sent: false,
          isTestAccount: true,
          error: errorMsg,
        };
      }
    }

    const errorMsg = firstErr instanceof Error ? firstErr.message : String(firstErr);
    console.error("[mailer] Email dispatch failed:", errorMsg);
    return {
      sent: false,
      isTestAccount: !process.env.SMTP_HOST?.trim(),
      error: errorMsg,
    };
  }
}
