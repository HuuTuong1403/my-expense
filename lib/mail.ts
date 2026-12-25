import nodemailer from "nodemailer";

type Env = Record<string, string | undefined>;

const GMAIL_HOST = "smtp.gmail.com";
const LOCAL_HOSTS = new Set(["localhost", "127.0.0.1"]);

/** SMTP settings, or null when sending email is not configured. */
export function mailConfig(env: Env = process.env) {
  const user = env.SMTP_USER?.trim();
  const pass = env.SMTP_PASS?.trim();
  if (!user || !pass) {
    return null;
  }
  const host = env.SMTP_HOST?.trim() || GMAIL_HOST;
  const port = Number(env.SMTP_PORT) || 465;
  const secure = port === 465;
  return {
    host,
    port,
    secure,
    requireTLS: !secure && !LOCAL_HOSTS.has(host),
    // Google shows app passwords in groups of four; the spaces are not part of it.
    auth: { user, pass: host === GMAIL_HOST ? pass.replace(/\s/g, "") : pass },
    from: env.MAIL_FROM?.trim() || user,
  };
}

interface Mail {
  subject: string;
  text: string;
  html: string;
}

export async function sendMail(to: string, mail: Mail): Promise<void> {
  const config = mailConfig();
  if (!config) {
    throw new Error("MAIL_NOT_CONFIGURED");
  }
  const { from, ...transport } = config;
  await nodemailer
    .createTransport({ ...transport, connectionTimeout: 10_000, socketTimeout: 15_000 })
    .sendMail({ from: { name: "Sổ thu chi", address: from }, to, ...mail });
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

export function buildResetEmail(name: string, url: string): Mail {
  const ignore = "Nếu bạn không yêu cầu, hãy bỏ qua email này. Mật khẩu của bạn vẫn giữ nguyên.";
  return {
    subject: "Đặt lại mật khẩu Sổ thu chi",
    text: `Chào ${name},\n\nMở liên kết sau để đặt mật khẩu mới (hết hạn sau 1 giờ):\n${url}\n\n${ignore}`,
    html: `<div style="font-family:sans-serif;font-size:15px;line-height:1.6;color:#10211d">
<p>Chào ${escapeHtml(name)},</p>
<p>Bấm nút bên dưới để đặt mật khẩu mới. Liên kết hết hạn sau 1 giờ.</p>
<p><a href="${escapeHtml(url)}" style="display:inline-block;padding:12px 20px;border-radius:12px;background:#0f766e;color:#ffffff;text-decoration:none;font-weight:600">Đặt lại mật khẩu</a></p>
<p style="color:#566661">${ignore}</p>
</div>`,
  };
}
