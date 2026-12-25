import { createHmac, randomInt } from "node:crypto";
import { resolveMx } from "node:dns/promises";
import nodemailer from "nodemailer";
import { pool, transaction } from "../db/pool.ts";
import { HttpError } from "../middleware/errorHandler.ts";

const { SMTP_URL, SMTP_FROM } = process.env;
const resendKey = process.env.RESEND_API_KEY?.trim();
const sender = resendKey ? process.env.EMAIL_FROM?.trim() : SMTP_FROM;
const preview =
  process.env.NODE_ENV === "development" &&
  process.env.LOCAL_SIGNUP_PREVIEW === "true" &&
  !resendKey && !SMTP_URL;
export function localTeamSignup(email: string) {
  return preview && email.endsWith("@relay.io");
}

const transport = !resendKey && SMTP_URL ? nodemailer.createTransport(SMTP_URL) : null;
function digest(email: string, code: string) {
  return createHmac("sha256", process.env.JWT_SECRET!)
    .update((preview ? "preview:" : "signup:") + email + ":" + code)
    .digest("hex");
}

export async function sendCode(email: string) {
  const domain = email.split("@")[1];
  try {
    if (!(await resolveMx(domain)).some((r) => r.exchange && r.exchange !== "."))
      throw new HttpError(400, "Use a domain that accepts email.");
  } catch (error) {
    if (error instanceof HttpError) throw error;
    if (["ENOTFOUND", "ENODATA"].includes((error as NodeJS.ErrnoException).code ?? ""))
      throw new HttpError(400, "This domain cannot receive email.");
    throw new HttpError(503, "Unable to check the email domain. Try again shortly.");
  }
  if (!preview && (!sender || (!resendKey && !transport)))
    throw new HttpError(503, "Email delivery is not configured.");
  const code = String(randomInt(100000, 1000000));
  const hash = digest(email, code);
  await pool.query("DELETE FROM signup_codes WHERE expires_at<=now()");
  const saved = await pool.query(
    `INSERT INTO signup_codes(email,digest,expires_at) VALUES ($1,$2,now()+interval '10 minutes')
 ON CONFLICT(email) DO UPDATE SET digest=excluded.digest,expires_at=excluded.expires_at,attempts=0
 WHERE signup_codes.expires_at<=now()+interval '9 minutes'`,
    [email, hash],
  );
  if (!saved.rowCount)
    throw new HttpError(429, "Please wait a minute before requesting another code.");
  if (preview) return { previewCode: code };
  const message = {
    from: sender,
    to: email,
    subject: "Verify your Relay email",
    text: `Your Relay code is ${code}. It expires in 10 minutes. Ignore this email if you did not request it.`,
  };
  try {
    if (resendKey) {
      const response = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${resendKey}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify(message),
        signal: AbortSignal.timeout(10000),
      });
      if (!response.ok) {
        console.error("Resend rejected signup email", response.status);
        throw new Error("Resend request failed");
      }
    } else {
      await transport!.sendMail(message);
    }
  } catch {
    await pool.query("DELETE FROM signup_codes WHERE email=$1 AND digest=$2", [email, hash]);
    throw new HttpError(503, "Unable to send your code. Please try again.");
  }
  return {};
}

export async function consumeCode(email: string, code: string) {
  const valid = await transaction(async (client) => {
    const { rows } = await client.query(
      `UPDATE signup_codes SET attempts=attempts+1 WHERE email=$1 AND attempts<5 AND expires_at>now() RETURNING digest=$2 AS valid`,
      [email, digest(email, code)],
    );
    if (!rows[0]?.valid) return false;
    await client.query("DELETE FROM signup_codes WHERE email=$1", [email]);
    return true;
  });
  if (!valid)
    throw new HttpError(
      400,
      "Invalid or expired code. Check the six digits or request another code.",
    );
}
