"use strict";

const nodemailer = require("nodemailer");
const { settings } = require("../config");

const isConfigured = () => Boolean(settings.smtp.host && settings.smtp.from);

async function sendMail(to, subject, text) {
  const { smtp } = settings;
  if (!isConfigured()) throw new Error("E-posta ayarlı değil (SMTP_HOST / SMTP_FROM)");
  await nodemailer
    .createTransport({
      host: smtp.host,
      port: smtp.port,
      secure: smtp.port === 465,
      auth: smtp.user ? { user: smtp.user, pass: smtp.password } : undefined,
      connectionTimeout: 15_000,
    })
    .sendMail({ from: smtp.from, to, subject, text });
}

module.exports = { isConfigured, sendMail };
