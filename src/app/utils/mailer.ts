import nodemailer, { SendMailOptions } from "nodemailer";
import fs from "fs";
import path from "path";
import config from "../config";

export const transporter = nodemailer.createTransport({
  host: config.email.host,
  port: config.email.port,
  secure: config.email.port === 465,
  auth: {
    user: config.email.user,
    pass: config.email.pass,
  },
});

export const EMAIL_FROM = config.email.from;

const logFile = path.join(process.cwd(), "logs", "email.log");

const writeLog = (msg: string) => {
  const line = `[${new Date().toISOString()}] ${msg}\n`;
  process.stdout.write(line);
  try {
    fs.mkdirSync(path.dirname(logFile), { recursive: true });
    fs.appendFileSync(logFile, line);
  } catch {
    // best-effort file log; already written to stdout above
  }
};

export const sendMail = async (options: SendMailOptions) => {
  const to = Array.isArray(options.to) ? options.to.join(", ") : options.to;
  try {
    const info = await transporter.sendMail(options);
    writeLog(
      `✅ EMAIL SENT — to=${to} subject="${options.subject}" messageId=${info.messageId} response=${info.response}`
    );
    return info;
  } catch (error: unknown) {
    writeLog(
      `❌ EMAIL FAILED — to=${to} subject="${options.subject}" error=${(error as Error | undefined)?.message || error}`
    );
    throw error;
  }
};
