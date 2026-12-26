import nodemailer from 'nodemailer';

const ALLOWED_REVENUES = new Set(['<1cr', '1-5cr', '5-10cr', '10-25cr', '25cr+']);
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const MIN_FILL_TIME_MS = 2500;

function escapeHtml(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}

function looksLikeRandomToken(value) {
  const trimmed = value.trim();
  if (/\s/.test(trimmed) || trimmed.length <= 12) return false;
  const upperCount = (trimmed.match(/[A-Z]/g) || []).length;
  return upperCount >= 4;
}

export function validateContactPayload(body) {
  const { name, email, company, revenue, problem, website, elapsedMs } = body || {};

  // Silent bot trap: honeypot filled or submitted unrealistically fast
  if (website && String(website).trim().length > 0) {
    return { isBot: true };
  }
  if (typeof elapsedMs !== 'number' || !Number.isFinite(elapsedMs) || elapsedMs < MIN_FILL_TIME_MS) {
    return { isBot: true };
  }

  const clean = {
    name: typeof name === 'string' ? name.trim() : '',
    email: typeof email === 'string' ? email.trim() : '',
    company: typeof company === 'string' ? company.trim() : '',
    revenue: typeof revenue === 'string' ? revenue.trim() : '',
    problem: typeof problem === 'string' ? problem.trim() : '',
  };

  if (!clean.name || !clean.email || !clean.company || !clean.revenue || !clean.problem) {
    return { error: 'All fields are required.' };
  }

  if (clean.name.length < 2 || clean.name.length > 80 || !/[a-zA-Z]/.test(clean.name) || looksLikeRandomToken(clean.name)) {
    return { error: 'Please enter a valid full name.' };
  }

  if (!EMAIL_REGEX.test(clean.email) || clean.email.length > 120) {
    return { error: 'Please enter a valid email address.' };
  }

  if (clean.company.length < 2 || clean.company.length > 100 || !/[a-zA-Z]/.test(clean.company)) {
    return { error: 'Please enter a valid company name.' };
  }

  if (!ALLOWED_REVENUES.has(clean.revenue)) {
    return { error: 'Please select a valid annual revenue range.' };
  }

  if (clean.problem.length < 10 || /^\d+$/.test(clean.problem) || !/[a-zA-Z]{2,}/.test(clean.problem)) {
    return { error: 'Please describe your business challenge in a few words.' };
  }

  return { data: clean };
}

function isAllowedOrigin(origin) {
  if (!origin) return true;
  return (
    origin === 'https://ahanaaura.com' ||
    origin === 'https://www.ahanaaura.com' ||
    /^https:\/\/[a-z0-9-]+\.vercel\.app$/i.test(origin) ||
    /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i.test(origin)
  );
}

export default async function handler(req, res) {
  const origin = req.headers.origin;
  if (!isAllowedOrigin(origin)) {
    return res.status(403).json({ error: 'Forbidden' });
  }

  if (origin) {
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Vary', 'Origin');
  }
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

  if (req.method === 'OPTIONS') return res.status(200).end();
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });

  try {
    const validation = validateContactPayload(req.body);

    if (validation.isBot) {
      // Return 200 silently so automated bots do not retry or adapt
      return res.status(200).json({ success: true, message: 'Email sent successfully' });
    }

    if (validation.error) {
      return res.status(400).json({ error: validation.error });
    }

    const { name, email, company, revenue, problem } = validation.data;

    const safe = {
      name: escapeHtml(name),
      email: escapeHtml(email),
      company: escapeHtml(company),
      revenue: escapeHtml(revenue),
      problem: escapeHtml(problem),
    };

    const emailHtml = `
      <div style="font-family:'Segoe UI',Arial,sans-serif;max-width:600px;margin:0 auto;background:#0B0B0B;border-radius:16px;overflow:hidden;border:1px solid #222;">
        <div style="background:linear-gradient(135deg,#C9A14A,#D4B872);padding:32px;text-align:center;">
          <h1 style="color:#0B0B0B;margin:0;font-size:24px;font-weight:700;">New Strategy Call Request</h1>
          <p style="color:#0B0B0B;margin:8px 0 0;opacity:0.8;">Ahana Aura — Business Inquiry</p>
        </div>
        <div style="padding:32px;">
          <table style="width:100%;border-collapse:collapse;">
            <tr>
              <td style="padding:12px 0;border-bottom:1px solid #222;color:#888;font-size:14px;width:140px;">Full Name</td>
              <td style="padding:12px 0;border-bottom:1px solid #222;color:#fff;font-size:14px;font-weight:600;">${safe.name}</td>
            </tr>
            <tr>
              <td style="padding:12px 0;border-bottom:1px solid #222;color:#888;font-size:14px;">Email</td>
              <td style="padding:12px 0;border-bottom:1px solid #222;color:#C9A14A;font-size:14px;">
                <a href="mailto:${safe.email}" style="color:#C9A14A;text-decoration:none;">${safe.email}</a>
              </td>
            </tr>
            <tr>
              <td style="padding:12px 0;border-bottom:1px solid #222;color:#888;font-size:14px;">Company</td>
              <td style="padding:12px 0;border-bottom:1px solid #222;color:#fff;font-size:14px;font-weight:600;">${safe.company}</td>
            </tr>
            <tr>
              <td style="padding:12px 0;border-bottom:1px solid #222;color:#888;font-size:14px;">Revenue Range</td>
              <td style="padding:12px 0;border-bottom:1px solid #222;color:#fff;font-size:14px;">${safe.revenue}</td>
            </tr>
          </table>
          <div style="margin-top:24px;padding:20px;background:#111;border-radius:12px;border:1px solid #222;">
            <p style="color:#888;font-size:12px;text-transform:uppercase;letter-spacing:1px;margin:0 0 8px;">Business Challenge</p>
            <p style="color:#fff;font-size:14px;line-height:1.6;margin:0;">${safe.problem}</p>
          </div>
          <div style="margin-top:24px;text-align:center;">
            <a href="mailto:${safe.email}" style="display:inline-block;padding:12px 32px;background:linear-gradient(135deg,#C9A14A,#D4B872);color:#0B0B0B;text-decoration:none;border-radius:50px;font-weight:700;font-size:14px;">Reply to ${safe.name}</a>
          </div>
        </div>
        <div style="padding:16px 32px;background:#080808;text-align:center;border-top:1px solid #222;">
          <p style="color:#555;font-size:12px;margin:0;">&copy; ${new Date().getFullYear()} Ahana Aura. All rights reserved.</p>
        </div>
      </div>
    `;

    // Configure NodeMailer with Gmail
    const transporter = nodemailer.createTransport({
      service: 'gmail',
      auth: {
        user: process.env.EMAIL_USER,
        pass: process.env.EMAIL_PASS,
      },
    });

    const mailOptions = {
      from: `"Ahana Aura Website" <${process.env.EMAIL_USER}>`,
      to: 'advisor@ahanaaura.com, ahanaaura1@gmail.com', 
      replyTo: safe.email,
      subject: `Strategy Call Request — ${safe.name} (${safe.company})`,
      html: emailHtml,
    };

    await transporter.sendMail(mailOptions);

    return res.status(200).json({ success: true, message: 'Email sent successfully' });
  } catch (error) {
    console.error('Server error:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
}
