import { describe, expect, it } from "vitest";
import { buildResetEmail, mailConfig } from "@/lib/mail";

describe("mailConfig", () => {
  it("is null until both user and password are set", () => {
    expect(mailConfig({})).toBeNull();
    expect(mailConfig({ SMTP_USER: "a@gmail.com" })).toBeNull();
  });

  it("defaults to Gmail over TLS and accepts a pasted app password with spaces", () => {
    expect(mailConfig({ SMTP_USER: "a@gmail.com", SMTP_PASS: "abcd efgh ijkl mnop" })).toEqual({
      host: "smtp.gmail.com",
      port: 465,
      secure: true,
      requireTLS: false,
      auth: { user: "a@gmail.com", pass: "abcdefghijklmnop" },
      from: "a@gmail.com",
    });
  });

  it("requires STARTTLS on other ports, except for a local server", () => {
    const env = { SMTP_USER: "u", SMTP_PASS: "p q", SMTP_PORT: "587", MAIL_FROM: "app@x.com" };
    expect(mailConfig({ ...env, SMTP_HOST: "smtp.x.com" })).toMatchObject({
      secure: false,
      requireTLS: true,
      auth: { pass: "p q" },
      from: "app@x.com",
    });
    expect(mailConfig({ ...env, SMTP_HOST: "127.0.0.1" })).toMatchObject({ requireTLS: false });
  });
});

describe("buildResetEmail", () => {
  it("contains the link and escapes the user's name in HTML", () => {
    const mail = buildResetEmail("<b>Tí</b>", "https://x.com/reset-password?token=abc");
    expect(mail.text).toContain("https://x.com/reset-password?token=abc");
    expect(mail.html).toContain('href="https://x.com/reset-password?token=abc"');
    expect(mail.html).toContain("&lt;b&gt;Tí&lt;/b&gt;");
    expect(mail.html).not.toContain("<b>Tí");
  });
});
