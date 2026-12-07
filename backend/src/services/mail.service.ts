import net from "node:net";
import tls from "node:tls";
import crypto from "node:crypto";

export interface SendMailOptions {
  to: string;
  subject: string;
  text: string;
  html: string;
}

interface SmtpConfig {
  host: string;
  port: number;
  secure: boolean;
  user: string;
  pass: string;
  from: string;
}

function getSmtpConfig(): SmtpConfig | null {
  const host = (process.env.SMTP_HOST || "").trim();
  const port = parseInt(process.env.SMTP_PORT || "465", 10) || 465;
  const secureEnv = (process.env.SMTP_SECURE || "").trim().toLowerCase();
  const secure = secureEnv ? secureEnv === "true" : port === 465;
  const user = (process.env.SMTP_USER || "").trim();
  const pass = process.env.SMTP_PASS || "";
  const from = (process.env.SMTP_FROM || user).trim();

  if (!host || !user || !pass || !from) {
    return null;
  }

  return { host, port, secure, user, pass, from };
}

export function isMailConfigured(): boolean {
  return getSmtpConfig() !== null;
}

function encodeMimeHeader(value: string): string {
  if (/^[\x20-\x7e]*$/.test(value)) return value;
  return `=?UTF-8?B?${Buffer.from(value, "utf8").toString("base64")}?=`;
}

function buildMimeMessage(opts: {
  from: string;
  to: string;
  subject: string;
  text: string;
  html: string;
}): string {
  const boundary = `----=_Collabefy_${crypto.randomBytes(12).toString("hex")}`;
  const dateHeader = new Date().toUTCString();
  const msgId = `<${crypto.randomUUID()}@collabefy.local>`;

  const lines = [
    `From: ${opts.from}`,
    `To: ${opts.to}`,
    `Subject: ${encodeMimeHeader(opts.subject)}`,
    `Date: ${dateHeader}`,
    `Message-ID: ${msgId}`,
    `MIME-Version: 1.0`,
    `Content-Type: multipart/alternative; boundary="${boundary}"`,
    "",
    `--${boundary}`,
    `Content-Type: text/plain; charset="UTF-8"`,
    `Content-Transfer-Encoding: 8bit`,
    "",
    opts.text,
    "",
    `--${boundary}`,
    `Content-Type: text/html; charset="UTF-8"`,
    `Content-Transfer-Encoding: 8bit`,
    "",
    opts.html,
    "",
    `--${boundary}--`,
    "",
  ];

  // RFC 5321 dot-stuffing & CRLF line endings
  return lines
    .join("\r\n")
    .split("\r\n")
    .map((line) => (line.startsWith(".") ? `.${line}` : line))
    .join("\r\n");
}

function readSmtpResponse(socket: net.Socket | tls.TLSSocket): Promise<{ code: number; message: string }> {
  return new Promise((resolve, reject) => {
    let buffer = "";

    const onData = (chunk: Buffer) => {
      buffer += chunk.toString("utf8");
      const lines = buffer.split(/\r?\n/);
      // Check if last complete line has a space after the 3-digit code (end of multiline response)
      for (let i = lines.length - 1; i >= 0; i--) {
        const line = lines[i];
        if (!line) continue;
        const match = /^(\d{3})([ -])(.*)$/.exec(line);
        if (match && match[2] === " ") {
          cleanup();
          resolve({ code: parseInt(match[1], 10), message: buffer.trim() });
          return;
        }
        break;
      }
    };

    const onError = (err: Error) => {
      cleanup();
      reject(err);
    };

    const onClose = () => {
      cleanup();
      reject(new Error("SMTP connection closed unexpectedly"));
    };

    const cleanup = () => {
      socket.off("data", onData);
      socket.off("error", onError);
      socket.off("close", onClose);
    };

    socket.on("data", onData);
    socket.on("error", onError);
    socket.on("close", onClose);
  });
}

async function sendSmtpCommand(
  socket: net.Socket | tls.TLSSocket,
  command: string,
  expectedCodes: number[]
): Promise<{ code: number; message: string }> {
  const responsePromise = readSmtpResponse(socket);
  socket.write(`${command}\r\n`);
  const res = await responsePromise;
  if (!expectedCodes.includes(res.code)) {
    throw new Error(`SMTP command failed (${res.code})`);
  }
  return res;
}

export async function sendMail(options: SendMailOptions): Promise<{ sent: boolean; reason?: string }> {
  const smtp = getSmtpConfig();
  if (!smtp) {
    console.warn("[MAIL_SERVICE] SMTP environment variables are not configured; email not dispatched.");
    return { sent: false, reason: "smtp_not_configured" };
  }

  let socket: net.Socket | tls.TLSSocket = smtp.secure
    ? tls.connect({ host: smtp.host, port: smtp.port, servername: smtp.host, timeout: 15000 })
    : net.connect({ host: smtp.host, port: smtp.port, timeout: 15000 });

  socket.setTimeout(15000, () => {
    socket.destroy(new Error("SMTP socket timeout"));
  });

  try {
    const greeting = await readSmtpResponse(socket);
    if (greeting.code !== 220) {
      throw new Error(`Unexpected SMTP greeting: ${greeting.code}`);
    }

    const ehloRes = await sendSmtpCommand(socket, `EHLO collabefy.local`, [250]);

    // Upgrade to TLS via STARTTLS when not using implicit TLS
    if (!smtp.secure && /STARTTLS/i.test(ehloRes.message)) {
      await sendSmtpCommand(socket, "STARTTLS", [220]);
      socket = await new Promise<tls.TLSSocket>((resolve, reject) => {
        const tlsSocket = tls.connect(
          { socket: socket as net.Socket, servername: smtp.host },
          () => resolve(tlsSocket)
        );
        tlsSocket.once("error", reject);
      });
      await sendSmtpCommand(socket, `EHLO collabefy.local`, [250]);
    }

    // Authenticate using AUTH LOGIN
    await sendSmtpCommand(socket, "AUTH LOGIN", [334]);
    await sendSmtpCommand(socket, Buffer.from(smtp.user, "utf8").toString("base64"), [334]);
    await sendSmtpCommand(socket, Buffer.from(smtp.pass, "utf8").toString("base64"), [235]);

    const envelopeFrom = (/<([^>]+)>/.exec(smtp.from)?.[1] || smtp.from).trim();
    const envelopeTo = (/<([^>]+)>/.exec(options.to)?.[1] || options.to).trim();

    await sendSmtpCommand(socket, `MAIL FROM:<${envelopeFrom}>`, [250]);
    await sendSmtpCommand(socket, `RCPT TO:<${envelopeTo}>`, [250, 251]);
    await sendSmtpCommand(socket, "DATA", [354]);

    const mime = buildMimeMessage({
      from: smtp.from,
      to: envelopeTo,
      subject: options.subject,
      text: options.text,
      html: options.html,
    });

    const dataEndPromise = readSmtpResponse(socket);
    socket.write(`${mime}\r\n.\r\n`);
    const dataRes = await dataEndPromise;
    if (dataRes.code !== 250) {
      throw new Error(`SMTP DATA rejected (${dataRes.code})`);
    }

    await sendSmtpCommand(socket, "QUIT", [221, 250]).catch(() => {});
    return { sent: true };
  } catch (err: any) {
    console.error("[MAIL_SERVICE_ERROR]", err?.message || err);
    return { sent: false, reason: err?.message || "smtp_error" };
  } finally {
    if (!socket.destroyed) {
      socket.destroy();
    }
  }
}
