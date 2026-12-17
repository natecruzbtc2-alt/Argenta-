import express from 'express';
import helmet from 'helmet';
import { rateLimit } from 'express-rate-limit';
import pg from 'pg';
import dotenv from 'dotenv';
import {
  randomBytes,
  createHash,
  scrypt as scryptCallback,
  timingSafeEqual
} from 'node:crypto';
import { promisify } from 'node:util';

dotenv.config({ path: 'server/.env' });

const scrypt = promisify(scryptCallback);
const app = express();
app.set('trust proxy', 'loopback');
const PORT = Number(process.env.API_PORT || 3000);
const SESSION_DAYS = 7;
const SESSION_COOKIE = 'intenegra_session';

const pool = new pg.Pool({
  connectionString: process.env.DATABASE_URL,
  max: 10,
  idleTimeoutMillis: 30000,
  connectionTimeoutMillis: 5000
});

app.disable('x-powered-by');
app.use(helmet());
app.use(express.json({ limit: '20kb' }));

app.use((req, _res, next) => {
  req.cookies = Object.create(null);
  const header = req.headers.cookie || '';

  for (const part of header.split(';')) {
    const separator = part.indexOf('=');
    if (separator < 1) continue;

    const name = part.slice(0, separator).trim();
    const value = part.slice(separator + 1).trim();

    try {
      req.cookies[name] = decodeURIComponent(value);
    } catch {
      // Ignore malformed cookie values.
    }
  }

  next();
});

app.use(rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 100,
  standardHeaders: 'draft-8',
  legacyHeaders: false
}));

const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  standardHeaders: 'draft-8',
  legacyHeaders: false
});

const cookieOptions = {
  httpOnly: true,
  secure: process.env.COOKIE_SECURE === 'true',
  sameSite: 'strict',
  path: '/api'
};

function hashToken(token) {
  return createHash('sha256').update(token).digest('hex');
}

async function hashPassword(password) {
  const salt = randomBytes(16);
  const N = 16384;
  const r = 8;
  const p = 1;
  const derived = await scrypt(password, salt, 64, {
    N, r, p, maxmem: 64 * 1024 * 1024
  });

  return `scrypt$${N}$${r}$${p}$${salt.toString('hex')}$${Buffer.from(derived).toString('hex')}`;
}

async function verifyPassword(password, stored) {
  try {
    const [algorithm, nText, rText, pText, saltHex, hashHex] = stored.split('$');
    if (algorithm !== 'scrypt' || !nText || !rText || !pText || !saltHex || !hashHex) {
      return false;
    }

    const N = Number(nText);
    const r = Number(rText);
    const p = Number(pText);
    const expected = Buffer.from(hashHex, 'hex');
    const salt = Buffer.from(saltHex, 'hex');

    if (!Number.isSafeInteger(N) || N < 16384 || N > 262144 ||
        !Number.isSafeInteger(r) || r < 1 || r > 16 ||
        !Number.isSafeInteger(p) || p < 1 || p > 4 ||
        expected.length !== 64 || salt.length !== 16) {
      return false;
    }

    const actual = Buffer.from(await scrypt(password, salt, expected.length, {
      N, r, p, maxmem: 128 * 1024 * 1024
    }));

    return timingSafeEqual(actual, expected);
  } catch {
    return false;
  }
}

function setSessionCookie(res, token) {
  res.cookie(SESSION_COOKIE, token, {
    ...cookieOptions,
    maxAge: SESSION_DAYS * 24 * 60 * 60 * 1000
  });
}

function clearSessionCookie(res) {
  res.clearCookie(SESSION_COOKIE, cookieOptions);
}

// Browser writes must come from the same origin as the staging/API host.
// Requests without an Origin header (for example, command-line health checks)
// are allowed; the session cookie is still HttpOnly and SameSite=Strict.
app.use('/api', (req, res, next) => {
  if (!['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method)) {
    return next();
  }

  const origin = req.get('origin');
  if (!origin) return next();

  try {
    if (new URL(origin).host !== req.get('host')) {
      return res.status(403).json({ error: 'Request origin not allowed' });
    }
  } catch {
    return res.status(403).json({ error: 'Invalid request origin' });
  }

  next();
});

async function requireAuth(req, res, next) {
  const token = req.cookies?.[SESSION_COOKIE];

  if (!token || typeof token !== 'string' || token.length > 200) {
    return res.status(401).json({ error: 'Authentication required' });
  }

  try {
    const result = await pool.query(
      `SELECT
         u.id, u.email, u.preferred_name, u.email_verified_at, u.status,
         s.id AS session_id,
         COALESCE(a.enabled, FALSE) AS is_admin
       FROM user_sessions s
       JOIN users u ON u.id = s.user_id
       LEFT JOIN admin_users a ON a.user_id = u.id
       WHERE s.token_hash = $1
         AND s.revoked_at IS NULL
         AND s.expires_at > NOW()
         AND u.status = 'active'
       LIMIT 1`,
      [hashToken(token)]
    );

    if (result.rowCount !== 1) {
      clearSessionCookie(res);
      return res.status(401).json({ error: 'Session expired or invalid' });
    }

    req.user = result.rows[0];

    await pool.query(
      'UPDATE user_sessions SET last_seen_at = NOW() WHERE id = $1',
      [req.user.session_id]
    );

    next();
  } catch (error) {
    next(error);
  }
}

async function createSession(userId, res) {
  const token = randomBytes(32).toString('base64url');
  const tokenHash = hashToken(token);

  await pool.query(
    `INSERT INTO user_sessions (user_id, token_hash, expires_at)
     VALUES ($1, $2, NOW() + ($3 * INTERVAL '1 day'))`,
    [userId, tokenHash, SESSION_DAYS]
  );

  setSessionCookie(res, token);
}

function publicUser(user) {
  return {
    id: user.id,
    email: user.email,
    preferredName: user.preferred_name,
    emailVerified: Boolean(user.email_verified_at),
    isAdmin: Boolean(user.is_admin)
  };
}

app.get('/api/health', async (_req, res) => {
  try {
    await pool.query('SELECT 1');
    res.json({ status: 'ok', api: 'online', database: 'connected' });
  } catch {
    res.status(503).json({ status: 'error', api: 'online', database: 'unavailable' });
  }
});

app.post('/api/auth/register', authLimiter, async (req, res, next) => {
  const email = typeof req.body?.email === 'string'
    ? req.body.email.trim().toLowerCase()
    : '';
  const password = typeof req.body?.password === 'string'
    ? req.body.password
    : '';
  const preferredName = typeof req.body?.preferredName === 'string'
    ? req.body.preferredName.trim()
    : '';

  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254) {
    return res.status(400).json({ error: 'Enter a valid email address' });
  }

  if (password.length < 12 || password.length > 128) {
    return res.status(400).json({ error: 'Password must be between 12 and 128 characters' });
  }

  if (preferredName.length > 80) {
    return res.status(400).json({ error: 'Name must be 80 characters or fewer' });
  }

  let client;
  try {
    const passwordHash = await hashPassword(password);
    client = await pool.connect();
    await client.query('BEGIN');

    const inserted = await client.query(
      `INSERT INTO users (email, password_hash, preferred_name)
       VALUES ($1, $2, $3)
       RETURNING id, email, preferred_name, email_verified_at`,
      [email, passwordHash, preferredName]
    );

    const user = inserted.rows[0];

    await client.query(
      'INSERT INTO customer_profiles (user_id) VALUES ($1)',
      [user.id]
    );

    await client.query('COMMIT');
    await createSession(user.id, res);

    res.status(201).json({
      user: publicUser({ ...user, is_admin: false }),
      message: 'Account created. Email verification has not yet been configured.'
    });
  } catch (error) {
    if (client) await client.query('ROLLBACK').catch(() => {});
    if (error.code === '23505') {
      return res.status(409).json({ error: 'An account with that email already exists' });
    }
    next(error);
  } finally {
    client?.release();
  }
});

app.post('/api/auth/login', authLimiter, async (req, res, next) => {
  const email = typeof req.body?.email === 'string'
    ? req.body.email.trim().toLowerCase()
    : '';
  const password = typeof req.body?.password === 'string'
    ? req.body.password
    : '';

  if (!email || !password || email.length > 254 || password.length > 128) {
    return res.status(400).json({ error: 'Enter your email and password' });
  }

  try {
    const result = await pool.query(
      `SELECT id, email, password_hash, preferred_name, email_verified_at, status
       FROM users
       WHERE lower(email) = $1
       LIMIT 1`,
      [email]
    );

    const user = result.rows[0];
    const valid = user?.password_hash
      ? await verifyPassword(password, user.password_hash)
      : false;

    if (!user || !valid || user.status !== 'active') {
      return res.status(401).json({ error: 'Email or password is incorrect' });
    }

    await createSession(user.id, res);

    const admin = await pool.query(
      'SELECT enabled FROM admin_users WHERE user_id = $1',
      [user.id]
    );

    res.json({
      user: publicUser({ ...user, is_admin: admin.rows[0]?.enabled === true })
    });
  } catch (error) {
    next(error);
  }
});

app.post('/api/auth/logout', async (req, res, next) => {
  try {
    const token = req.cookies?.[SESSION_COOKIE];

    if (token && typeof token === 'string' && token.length <= 200) {
      await pool.query(
        'UPDATE user_sessions SET revoked_at = NOW() WHERE token_hash = $1 AND revoked_at IS NULL',
        [hashToken(token)]
      );
    }

    clearSessionCookie(res);
    res.json({ status: 'signed_out' });
  } catch (error) {
    next(error);
  }
});

app.get('/api/auth/me', requireAuth, (req, res) => {
  res.json({ user: publicUser(req.user) });
});

app.get('/api/profile', requireAuth, async (req, res, next) => {
  try {
    const result = await pool.query(
      `SELECT
         u.id, u.email, u.preferred_name, u.email_verified_at,
         p.legal_name, p.country_code, p.onboarding_status
       FROM users u
       JOIN customer_profiles p ON p.user_id = u.id
       WHERE u.id = $1`,
      [req.user.id]
    );

    if (result.rowCount !== 1) {
      return res.status(404).json({ error: 'Profile not found' });
    }

    const profile = result.rows[0];
    res.json({
      profile: {
        id: profile.id,
        email: profile.email,
        preferredName: profile.preferred_name,
        emailVerified: Boolean(profile.email_verified_at),
        legalName: profile.legal_name,
        countryCode: profile.country_code,
        onboardingStatus: profile.onboarding_status
      }
    });
  } catch (error) {
    next(error);
  }
});

app.patch('/api/profile', requireAuth, async (req, res, next) => {
  const preferredName = req.body?.preferredName;
  const legalName = req.body?.legalName;
  const countryCode = req.body?.countryCode;

  if (preferredName !== undefined &&
      (typeof preferredName !== 'string' || preferredName.trim().length > 80)) {
    return res.status(400).json({ error: 'Invalid preferred name' });
  }

  if (legalName !== undefined &&
      (typeof legalName !== 'string' || legalName.trim().length > 160)) {
    return res.status(400).json({ error: 'Invalid legal name' });
  }

  if (countryCode !== undefined &&
      (typeof countryCode !== 'string' || !/^[A-Za-z]{2}$/.test(countryCode))) {
    return res.status(400).json({ error: 'Country code must contain two letters' });
  }

  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    if (preferredName !== undefined) {
      await client.query(
        'UPDATE users SET preferred_name = $1, updated_at = NOW() WHERE id = $2',
        [preferredName.trim(), req.user.id]
      );
    }

    if (legalName !== undefined || countryCode !== undefined) {
      await client.query(
        `UPDATE customer_profiles
         SET legal_name = COALESCE($1, legal_name),
             country_code = COALESCE($2, country_code),
             updated_at = NOW()
         WHERE user_id = $3`,
        [
          legalName === undefined ? null : legalName.trim(),
          countryCode === undefined ? null : countryCode.toUpperCase(),
          req.user.id
        ]
      );
    }

    await client.query('COMMIT');
    res.json({ status: 'updated' });
  } catch (error) {
    await client.query('ROLLBACK').catch(() => {});
    next(error);
  } finally {
    client.release();
  }
});


app.get('/api/onboarding', requireAuth, async (req, res, next) => {
  try {
    const result = await pool.query(
      `SELECT id, legal_name, country_code, customer_type,
              status, created_at, updated_at
       FROM onboarding_applications
       WHERE user_id = $1
       ORDER BY created_at DESC
       LIMIT 1`,
      [req.user.id]
    );

    res.json({ application: result.rows[0] || null });
  } catch (error) {
    next(error);
  }
});

app.post('/api/onboarding', requireAuth, async (req, res, next) => {
  const legalName = req.body?.legalName;
  const countryCode = req.body?.countryCode;
  const customerType = req.body?.customerType;

  if (typeof legalName !== 'string' ||
      legalName.trim().length < 2 ||
      legalName.trim().length > 160) {
    return res.status(400).json({ error: 'Legal name must be between 2 and 160 characters' });
  }

  if (typeof countryCode !== 'string' ||
      !/^[A-Za-z]{2}$/.test(countryCode)) {
    return res.status(400).json({ error: 'Country code must contain two letters' });
  }

  if (!['individual', 'business'].includes(customerType)) {
    return res.status(400).json({ error: 'Customer type must be individual or business' });
  }

  const client = await pool.connect();

  try {
    await client.query('BEGIN');

    // Lock this customer's profile to prevent concurrent duplicate submissions.
    const profile = await client.query(
      `SELECT user_id
       FROM customer_profiles
       WHERE user_id = $1
       FOR UPDATE`,
      [req.user.id]
    );

    if (profile.rowCount !== 1) {
      await client.query('ROLLBACK');
      return res.status(404).json({ error: 'Customer profile not found' });
    }

    const existing = await client.query(
      `SELECT id, status
       FROM onboarding_applications
       WHERE user_id = $1
         AND status IN ('submitted', 'in_review', 'approved')
       ORDER BY created_at DESC
       LIMIT 1`,
      [req.user.id]
    );

    if (existing.rowCount > 0) {
      await client.query('ROLLBACK');
      return res.status(409).json({
        error: 'An active or approved onboarding application already exists',
        applicationStatus: existing.rows[0].status
      });
    }

    const application = await client.query(
      `INSERT INTO onboarding_applications
         (user_id, legal_name, country_code, customer_type)
       VALUES ($1, $2, $3, $4)
       RETURNING id, legal_name, country_code, customer_type,
                 status, created_at`,
      [
        req.user.id,
        legalName.trim(),
        countryCode.toUpperCase(),
        customerType
      ]
    );

    await client.query(
      `UPDATE customer_profiles
       SET legal_name = $1,
           country_code = $2,
           onboarding_status = 'submitted',
           updated_at = NOW()
       WHERE user_id = $3`,
      [
        legalName.trim(),
        countryCode.toUpperCase(),
        req.user.id
      ]
    );

    await client.query('COMMIT');

    return res.status(201).json({
      status: 'submitted',
      application: application.rows[0]
    });
  } catch (error) {
    await client.query('ROLLBACK').catch(() => {});
    next(error);
  } finally {
    client.release();
  }
});


// Customer accounts: always scoped to the authenticated session.
app.get('/api/accounts', requireAuth, async (req, res, next) => {
  try {
    const result = await pool.query(
      `SELECT id, account_reference, account_type, currency,
              status, balance_minor, ledger_mode, is_real_funds,
              created_at, updated_at
       FROM bank_accounts
       WHERE owner_user_id = $1
       ORDER BY created_at DESC`,
      [req.user.id]
    );

    res.json({
      accounts: result.rows.map((account) => ({
        id: account.id,
        accountReference: account.account_reference,
        accountType: account.account_type,
        currency: account.currency.trim(),
        status: account.status,
        balanceMinor: account.balance_minor,
        ledgerMode: account.ledger_mode,
        isRealFunds: account.is_real_funds,
        createdAt: account.created_at,
        updatedAt: account.updated_at
      }))
    });
  } catch (error) {
    next(error);
  }
});

// Customer transaction history: never accepts a customer ID from the client.
app.get('/api/transactions', requireAuth, async (req, res, next) => {
  const requestedLimit = Number.parseInt(req.query.limit, 10);
  const limit = Number.isInteger(requestedLimit)
    ? Math.min(Math.max(requestedLimit, 1), 100)
    : 50;

  try {
    const result = await pool.query(
      `SELECT id, account_id, type, direction, amount_minor,
              currency, description, created_at, is_real_funds
       FROM account_ledger
       WHERE owner_uid = $1
       ORDER BY created_at DESC
       LIMIT $2`,
      [req.user.id, limit]
    );

    res.json({
      transactions: result.rows.map((transaction) => ({
        id: transaction.id,
        accountId: transaction.account_id,
        type: transaction.type,
        direction: transaction.direction,
        amountMinor: transaction.amount_minor,
        currency: transaction.currency.trim(),
        description: transaction.description,
        createdAt: transaction.created_at,
        isRealFunds: transaction.is_real_funds
      }))
    });
  } catch (error) {
    next(error);
  }
});


// Administrator access is re-checked against the server-controlled allowlist
// for every protected request. req.user.is_admin is display-only.
async function requireAdmin(req, res, next) {
  try {
    const result = await pool.query(
      'SELECT enabled FROM admin_users WHERE user_id = $1',
      [req.user.id]
    );

    if (result.rows[0]?.enabled !== true) {
      return res.status(403).json({ error: 'Administrator access required' });
    }

    next();
  } catch (error) {
    next(error);
  }
}

const REQUEST_CURRENCIES = ['EUR', 'GBP', 'USD'];
const REQUEST_MAX_MINOR = 100000000;

function parseRequestAmount(value) {
  if (typeof value !== 'string' && typeof value !== 'number') return null;
  const text = String(value).trim();
  if (!/^\d{1,8}(?:\.\d{1,2})?$/.test(text)) return null;
  const [whole, fraction = ''] = text.split('.');
  const minor = Number(whole) * 100 + Number(fraction.padEnd(2, '0'));
  return Number.isSafeInteger(minor) && minor > 0 && minor <= REQUEST_MAX_MINOR
    ? minor
    : null;
}

function financialRequestRow(row) {
  return {
    id: row.id,
    beneficiaryName: row.beneficiary_name ?? undefined,
    destinationLabel: row.destination_label ?? undefined,
    amountMinor: row.amount_minor,
    currency: row.currency.trim(),
    status: row.status,
    reviewNote: row.review_note ?? null,
    reviewedAt: row.reviewed_at ?? null,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    emailStatus: row.email_status ?? undefined,
    customerEmail: row.customer_email ?? undefined,
    customerName: row.preferred_name ?? undefined
  };
}

// Customer request records are scoped exclusively to the authenticated session.
// These routes do not debit balances, create ledger entries, send email or move funds.
app.get('/api/payment-requests', requireAuth, async (req, res, next) => {
  try {
    const result = await pool.query(
      `SELECT id, beneficiary_name, amount_minor, currency, status,
              review_note, reviewed_at, created_at, updated_at
       FROM payment_requests
       WHERE owner_user_id = $1
       ORDER BY created_at DESC
       LIMIT 100`,
      [req.user.id]
    );
    res.json({ requests: result.rows.map(financialRequestRow) });
  } catch (error) { next(error); }
});

app.post('/api/payment-requests', requireAuth, async (req, res, next) => {
  const beneficiaryName = typeof req.body?.beneficiaryName === 'string'
    ? req.body.beneficiaryName.trim() : '';
  const amountMinor = parseRequestAmount(req.body?.amount);
  const currency = typeof req.body?.currency === 'string'
    ? req.body.currency.toUpperCase() : '';
  if (beneficiaryName.length < 2 || beneficiaryName.length > 100) {
    return res.status(400).json({ error: 'Beneficiary name must be between 2 and 100 characters' });
  }
  if (amountMinor === null) {
    return res.status(400).json({ error: 'Enter a valid amount with up to two decimal places' });
  }
  if (!REQUEST_CURRENCIES.includes(currency)) {
    return res.status(400).json({ error: 'Currency must be EUR, GBP or USD' });
  }
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const result = await client.query(
      `INSERT INTO payment_requests (owner_user_id, beneficiary_name, amount_minor, currency)
       VALUES ($1, $2, $3, $4)
       RETURNING id, beneficiary_name, amount_minor, currency, status,
                 review_note, reviewed_at, created_at, updated_at`,
      [req.user.id, beneficiaryName, amountMinor, currency]
    );
    await client.query(
      `INSERT INTO admin_audit_log (actor_user_id, action, details)
       VALUES ($1, 'payment_request_submitted', $2::jsonb)`,
      [req.user.id, JSON.stringify({ requestId: result.rows[0].id, amountMinor, currency, moneyMoved: false })]
    );
    await client.query('COMMIT');
    res.status(201).json({ request: financialRequestRow(result.rows[0]), message: 'Payment request submitted for review. No payment has been sent.' });
  } catch (error) {
    await client.query('ROLLBACK').catch(() => {});
    next(error);
  } finally { client.release(); }
});

app.post('/api/payment-requests/:id/cancel', requireAuth, async (req, res, next) => {
  const { id } = req.params;
  if (!UUID_PATTERN.test(id)) return res.status(400).json({ error: 'Invalid request ID' });
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const result = await client.query(
      `UPDATE payment_requests
       SET status = 'cancelled', updated_at = NOW()
       WHERE id = $1 AND owner_user_id = $2 AND status = 'pending'
       RETURNING id`,
      [id, req.user.id]
    );
    if (result.rowCount !== 1) {
      await client.query('ROLLBACK');
      return res.status(409).json({ error: 'Only your pending payment requests can be cancelled' });
    }
    await client.query(
      `INSERT INTO admin_audit_log (actor_user_id, action, details)
       VALUES ($1, 'payment_request_cancelled', $2::jsonb)`,
      [req.user.id, JSON.stringify({ requestId: id, moneyMoved: false })]
    );
    await client.query('COMMIT');
    res.json({ status: 'cancelled' });
  } catch (error) {
    await client.query('ROLLBACK').catch(() => {});
    next(error);
  } finally { client.release(); }
});

app.get('/api/withdrawal-requests', requireAuth, async (req, res, next) => {
  try {
    const result = await pool.query(
      `SELECT id, amount_minor, currency, destination_label, status,
              email_status, review_note, reviewed_at, created_at, updated_at
       FROM withdrawal_requests
       WHERE owner_user_id = $1
       ORDER BY created_at DESC
       LIMIT 100`,
      [req.user.id]
    );
    res.json({ requests: result.rows.map(financialRequestRow) });
  } catch (error) { next(error); }
});

app.post('/api/withdrawal-requests', requireAuth, async (req, res, next) => {
  const destinationLabel = typeof req.body?.destinationLabel === 'string'
    ? req.body.destinationLabel.trim() : '';
  const amountMinor = parseRequestAmount(req.body?.amount);
  const currency = typeof req.body?.currency === 'string'
    ? req.body.currency.toUpperCase() : '';
  if (destinationLabel.length < 1 || destinationLabel.length > 100) {
    return res.status(400).json({ error: 'Destination label must be between 1 and 100 characters' });
  }
  if (amountMinor === null) {
    return res.status(400).json({ error: 'Enter a valid amount with up to two decimal places' });
  }
  if (!REQUEST_CURRENCIES.includes(currency)) {
    return res.status(400).json({ error: 'Currency must be EUR, GBP or USD' });
  }
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const result = await client.query(
      `INSERT INTO withdrawal_requests (owner_user_id, amount_minor, currency, destination_label)
       VALUES ($1, $2, $3, $4)
       RETURNING id, amount_minor, currency, destination_label, status,
                 email_status, review_note, reviewed_at, created_at, updated_at`,
      [req.user.id, amountMinor, currency, destinationLabel]
    );
    await client.query(
      `INSERT INTO admin_audit_log (actor_user_id, action, details)
       VALUES ($1, 'withdrawal_request_submitted', $2::jsonb)`,
      [req.user.id, JSON.stringify({ requestId: result.rows[0].id, amountMinor, currency, moneyMoved: false, emailSent: false })]
    );
    await client.query('COMMIT');
    res.status(201).json({ request: financialRequestRow(result.rows[0]), message: 'Withdrawal request submitted for review. No funds have been transferred.' });
  } catch (error) {
    await client.query('ROLLBACK').catch(() => {});
    next(error);
  } finally { client.release(); }
});

// Administrator onboarding queue. Customer identity is read from the database;
// no customer or actor IDs are accepted from the request body.
app.get('/api/admin/onboarding', requireAuth, requireAdmin, async (req, res, next) => {
  const requestedStatus = req.query.status;
  if (requestedStatus !== undefined &&
      !['submitted', 'in_review'].includes(requestedStatus)) {
    return res.status(400).json({ error: 'Status must be submitted or in_review' });
  }

  try {
    const result = await pool.query(
      `SELECT
         oa.id, oa.user_id, u.email, u.preferred_name,
         oa.legal_name, oa.country_code, oa.customer_type,
         oa.status, oa.created_at, oa.updated_at
       FROM onboarding_applications oa
       JOIN users u ON u.id = oa.user_id
       WHERE oa.status IN ('submitted', 'in_review')
         AND ($1::text IS NULL OR oa.status = $1)
       ORDER BY oa.created_at ASC
       LIMIT 200`,
      [requestedStatus || null]
    );

    res.json({
      applications: result.rows.map((application) => ({
        id: application.id,
        customerId: application.user_id,
        email: application.email,
        preferredName: application.preferred_name,
        legalName: application.legal_name,
        countryCode: application.country_code.trim(),
        customerType: application.customer_type,
        status: application.status,
        createdAt: application.created_at,
        updatedAt: application.updated_at
      }))
    });
  } catch (error) {
    next(error);
  }
});

// Review, customer profile status, and immutable audit record are one transaction.
app.post('/api/admin/onboarding/:id/:decision', requireAuth, requireAdmin, async (req, res, next) => {
  const { id, decision } = req.params;
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(id)) {
    return res.status(400).json({ error: 'Invalid application ID' });
  }

  if (!['approve', 'reject'].includes(decision)) {
    return res.status(400).json({ error: 'Decision must be approve or reject' });
  }

  const note = req.body?.note;
  if (note !== undefined && (typeof note !== 'string' || note.trim().length > 500)) {
    return res.status(400).json({ error: 'Review note must be 500 characters or fewer' });
  }

  const nextStatus = decision === 'approve' ? 'approved' : 'rejected';
  const client = await pool.connect();
  let transactionStarted = false;

  try {
    await client.query('BEGIN');
    transactionStarted = true;

    const applicationResult = await client.query(
      `SELECT id, user_id, status
       FROM onboarding_applications
       WHERE id = $1
       FOR UPDATE`,
      [id]
    );

    if (applicationResult.rowCount !== 1) {
      await client.query('ROLLBACK');
      transactionStarted = false;
      return res.status(404).json({ error: 'Onboarding application not found' });
    }

    const application = applicationResult.rows[0];
    if (!['submitted', 'in_review'].includes(application.status)) {
      await client.query('ROLLBACK');
      transactionStarted = false;
      return res.status(409).json({
        error: 'Only submitted or in-review applications can be decided',
        applicationStatus: application.status
      });
    }

    const profileResult = await client.query(
      'SELECT user_id FROM customer_profiles WHERE user_id = $1 FOR UPDATE',
      [application.user_id]
    );

    if (profileResult.rowCount !== 1) {
      throw new Error('Customer profile missing for onboarding application');
    }

    await client.query(
      `UPDATE onboarding_applications
       SET status = $1, reviewed_by = $2, reviewed_at = NOW(), updated_at = NOW()
       WHERE id = $3`,
      [nextStatus, req.user.id, id]
    );

    await client.query(
      `UPDATE customer_profiles
       SET onboarding_status = $1, updated_at = NOW()
       WHERE user_id = $2`,
      [nextStatus, application.user_id]
    );

    await client.query(
      `INSERT INTO admin_audit_log (actor_user_id, action, details)
       VALUES ($1, $2, $3::jsonb)`,
      [
        req.user.id,
        `onboarding_application_${nextStatus}`,
        JSON.stringify({
          applicationId: id,
          customerUserId: application.user_id,
          previousStatus: application.status,
          newStatus: nextStatus,
          note: note === undefined ? null : note.trim()
        })
      ]
    );

    await client.query('COMMIT');
    transactionStarted = false;

    return res.json({
      status: nextStatus,
      applicationId: id
    });
  } catch (error) {
    if (transactionStarted) {
      await client.query('ROLLBACK').catch(() => {});
    }
    next(error);
  } finally {
    client.release();
  }
});


const SUPPORT_STATUSES = ['open', 'in_progress', 'waiting_customer', 'resolved', 'closed'];
const SUPPORT_CATEGORIES = ['account', 'payments', 'cards', 'crypto', 'security', 'other'];
const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function supportMessageRow(row) {
  return {
    id: row.id,
    senderType: row.sender_type,
    senderName: row.sender_name || (row.sender_type === 'admin' ? 'InteNegra Support' : 'Customer'),
    body: row.body,
    createdAt: row.created_at
  };
}

async function getSupportMessages(ticketId) {
  const result = await pool.query(
    `SELECT m.id, m.sender_type, m.body, m.created_at,
            CASE WHEN m.sender_type = 'admin' THEN 'InteNegra Support'
                 ELSE COALESCE(u.preferred_name, 'You') END AS sender_name
     FROM support_messages m
     LEFT JOIN users u ON u.id = m.sender_user_id
     WHERE m.ticket_id = $1
     ORDER BY m.created_at ASC
     LIMIT 500`,
    [ticketId]
  );
  return result.rows.map(supportMessageRow);
}

// Customer support: every read and write is scoped to the authenticated session.
app.get('/api/support/tickets', requireAuth, async (req, res, next) => {
  try {
    const result = await pool.query(
      `SELECT id, subject, category, status, created_at, updated_at, last_message_at
       FROM support_tickets
       WHERE user_id = $1
       ORDER BY updated_at DESC
       LIMIT 100`,
      [req.user.id]
    );
    res.json({ tickets: result.rows });
  } catch (error) { next(error); }
});

app.post('/api/support/tickets', requireAuth, async (req, res, next) => {
  const subject = typeof req.body?.subject === 'string' ? req.body.subject.trim() : '';
  const category = req.body?.category;
  const body = typeof req.body?.message === 'string' ? req.body.message.trim() : '';
  if (subject.length < 3 || subject.length > 120) {
    return res.status(400).json({ error: 'Subject must be between 3 and 120 characters' });
  }
  if (!SUPPORT_CATEGORIES.includes(category)) {
    return res.status(400).json({ error: 'Choose a valid support category' });
  }
  if (body.length < 10 || body.length > 5000) {
    return res.status(400).json({ error: 'Message must be between 10 and 5,000 characters' });
  }

  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const ticket = await client.query(
      `INSERT INTO support_tickets (user_id, subject, category)
       VALUES ($1, $2, $3)
       RETURNING id, subject, category, status, created_at, updated_at, last_message_at`,
      [req.user.id, subject, category]
    );
    await client.query(
      `INSERT INTO support_messages (ticket_id, sender_type, sender_user_id, body)
       VALUES ($1, 'customer', $2, $3)`,
      [ticket.rows[0].id, req.user.id, body]
    );
    await client.query('COMMIT');
    res.status(201).json({ ticket: ticket.rows[0] });
  } catch (error) {
    await client.query('ROLLBACK').catch(() => {});
    next(error);
  } finally { client.release(); }
});

app.get('/api/support/tickets/:id', requireAuth, async (req, res, next) => {
  const { id } = req.params;
  if (!UUID_PATTERN.test(id)) return res.status(400).json({ error: 'Invalid ticket ID' });
  try {
    const result = await pool.query(
      `SELECT id, subject, category, status, created_at, updated_at, last_message_at
       FROM support_tickets WHERE id = $1 AND user_id = $2`,
      [id, req.user.id]
    );
    if (result.rowCount !== 1) return res.status(404).json({ error: 'Support ticket not found' });
    res.json({ ticket: result.rows[0], messages: await getSupportMessages(id) });
  } catch (error) { next(error); }
});

app.post('/api/support/tickets/:id/messages', requireAuth, async (req, res, next) => {
  const { id } = req.params;
  const body = typeof req.body?.message === 'string' ? req.body.message.trim() : '';
  if (!UUID_PATTERN.test(id)) return res.status(400).json({ error: 'Invalid ticket ID' });
  if (body.length < 1 || body.length > 5000) {
    return res.status(400).json({ error: 'Reply must be between 1 and 5,000 characters' });
  }
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const ticket = await client.query(
      'SELECT id, status FROM support_tickets WHERE id = $1 AND user_id = $2 FOR UPDATE',
      [id, req.user.id]
    );
    if (ticket.rowCount !== 1) {
      await client.query('ROLLBACK');
      return res.status(404).json({ error: 'Support ticket not found' });
    }
    if (ticket.rows[0].status === 'closed') {
      await client.query('ROLLBACK');
      return res.status(409).json({ error: 'This ticket is closed. Open a new ticket for further help.' });
    }
    await client.query(
      `INSERT INTO support_messages (ticket_id, sender_type, sender_user_id, body)
       VALUES ($1, 'customer', $2, $3)`,
      [id, req.user.id, body]
    );
    await client.query(
      `UPDATE support_tickets SET status = 'open', updated_at = NOW(),
       last_message_at = NOW(), closed_at = NULL WHERE id = $1`,
      [id]
    );
    await client.query('COMMIT');
    res.status(201).json({ status: 'sent' });
  } catch (error) {
    await client.query('ROLLBACK').catch(() => {});
    next(error);
  } finally { client.release(); }
});

// Admin review routes record workflow decisions only; approval is not a payout.
const FINANCIAL_REVIEW_STATUSES = ['review', 'approved', 'rejected'];

app.get('/api/admin/payment-requests', requireAuth, requireAdmin, async (req, res, next) => {
  const status = req.query.status;
  if (status && !['pending', ...FINANCIAL_REVIEW_STATUSES, 'cancelled'].includes(status)) {
    return res.status(400).json({ error: 'Invalid payment request status filter' });
  }
  try {
    const result = await pool.query(
      `SELECT p.id, p.beneficiary_name, p.amount_minor, p.currency, p.status,
              p.review_note, p.reviewed_at, p.created_at, p.updated_at,
              u.email AS customer_email, u.preferred_name
       FROM payment_requests p JOIN users u ON u.id = p.owner_user_id
       WHERE ($1::text IS NULL OR p.status = $1)
       ORDER BY CASE WHEN p.status IN ('pending', 'review') THEN 0 ELSE 1 END,
                p.created_at ASC LIMIT 200`,
      [status || null]
    );
    res.json({ requests: result.rows.map(financialRequestRow) });
  } catch (error) { next(error); }
});

app.patch('/api/admin/payment-requests/:id', requireAuth, requireAdmin, async (req, res, next) => {
  const { id } = req.params;
  const status = req.body?.status;
  const note = req.body?.note;
  if (!UUID_PATTERN.test(id)) return res.status(400).json({ error: 'Invalid request ID' });
  if (!FINANCIAL_REVIEW_STATUSES.includes(status)) return res.status(400).json({ error: 'Status must be review, approved or rejected' });
  if (note !== undefined && (typeof note !== 'string' || note.trim().length > 500)) return res.status(400).json({ error: 'Review note must be 500 characters or fewer' });
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const current = await client.query('SELECT owner_user_id, status FROM payment_requests WHERE id = $1 FOR UPDATE', [id]);
    if (current.rowCount !== 1) { await client.query('ROLLBACK'); return res.status(404).json({ error: 'Payment request not found' }); }
    if (!['pending', 'review'].includes(current.rows[0].status)) { await client.query('ROLLBACK'); return res.status(409).json({ error: 'This payment request is already closed' }); }
    if (status === 'review' && current.rows[0].status !== 'pending') { await client.query('ROLLBACK'); return res.status(409).json({ error: 'This request is already under review' }); }
    await client.query(
      `UPDATE payment_requests
       SET status = $1, review_note = $2,
           reviewed_by = CASE WHEN $1 IN ('approved', 'rejected') THEN $3 ELSE NULL END,
           reviewed_at = CASE WHEN $1 IN ('approved', 'rejected') THEN NOW() ELSE NULL END,
           updated_at = NOW()
       WHERE id = $4`,
      [status, note === undefined ? null : note.trim(), req.user.id, id]
    );
    await client.query(
      `INSERT INTO admin_audit_log (actor_user_id, action, details)
       VALUES ($1, 'payment_request_reviewed', $2::jsonb)`,
      [req.user.id, JSON.stringify({ requestId: id, customerUserId: current.rows[0].owner_user_id, previousStatus: current.rows[0].status, newStatus: status, note: note === undefined ? null : note.trim(), moneyMoved: false })]
    );
    await client.query('COMMIT');
    res.json({ status, moneyMoved: false });
  } catch (error) { await client.query('ROLLBACK').catch(() => {}); next(error); }
  finally { client.release(); }
});

app.get('/api/admin/withdrawal-requests', requireAuth, requireAdmin, async (req, res, next) => {
  const status = req.query.status;
  if (status && !['pending', ...FINANCIAL_REVIEW_STATUSES, 'rejected'].includes(status)) {
    return res.status(400).json({ error: 'Invalid withdrawal request status filter' });
  }
  try {
    const result = await pool.query(
      `SELECT w.id, w.amount_minor, w.currency, w.destination_label, w.status,
              w.email_status, w.review_note, w.reviewed_at, w.created_at, w.updated_at,
              u.email AS customer_email, u.preferred_name
       FROM withdrawal_requests w JOIN users u ON u.id = w.owner_user_id
       WHERE ($1::text IS NULL OR w.status = $1)
       ORDER BY CASE WHEN w.status IN ('pending', 'review') THEN 0 ELSE 1 END,
                w.created_at ASC LIMIT 200`,
      [status || null]
    );
    res.json({ requests: result.rows.map(financialRequestRow) });
  } catch (error) { next(error); }
});

app.patch('/api/admin/withdrawal-requests/:id', requireAuth, requireAdmin, async (req, res, next) => {
  const { id } = req.params;
  const status = req.body?.status;
  const note = req.body?.note;
  if (!UUID_PATTERN.test(id)) return res.status(400).json({ error: 'Invalid request ID' });
  if (!FINANCIAL_REVIEW_STATUSES.includes(status)) return res.status(400).json({ error: 'Status must be review, approved or rejected' });
  if (note !== undefined && (typeof note !== 'string' || note.trim().length > 500)) return res.status(400).json({ error: 'Review note must be 500 characters or fewer' });
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const current = await client.query('SELECT owner_user_id, status FROM withdrawal_requests WHERE id = $1 FOR UPDATE', [id]);
    if (current.rowCount !== 1) { await client.query('ROLLBACK'); return res.status(404).json({ error: 'Withdrawal request not found' }); }
    if (!['pending', 'review'].includes(current.rows[0].status)) { await client.query('ROLLBACK'); return res.status(409).json({ error: 'This withdrawal request is already closed' }); }
    if (status === 'review' && current.rows[0].status !== 'pending') { await client.query('ROLLBACK'); return res.status(409).json({ error: 'This request is already under review' }); }
    await client.query(
      `UPDATE withdrawal_requests
       SET status = $1, review_note = $2,
           reviewed_by = CASE WHEN $1 IN ('approved', 'rejected') THEN $3 ELSE NULL END,
           reviewed_at = CASE WHEN $1 IN ('approved', 'rejected') THEN NOW() ELSE NULL END,
           updated_at = NOW()
       WHERE id = $4`,
      [status, note === undefined ? null : note.trim(), req.user.id, id]
    );
    await client.query(
      `INSERT INTO admin_audit_log (actor_user_id, action, details)
       VALUES ($1, 'withdrawal_request_reviewed', $2::jsonb)`,
      [req.user.id, JSON.stringify({ requestId: id, customerUserId: current.rows[0].owner_user_id, previousStatus: current.rows[0].status, newStatus: status, note: note === undefined ? null : note.trim(), moneyMoved: false, emailSent: false })]
    );
    await client.query('COMMIT');
    res.json({ status, moneyMoved: false, emailSent: false });
  } catch (error) { await client.query('ROLLBACK').catch(() => {}); next(error); }
  finally { client.release(); }
});

// Admin support queue and replies. requireAdmin re-checks admin_users.enabled per request.
app.get('/api/admin/support/tickets', requireAuth, requireAdmin, async (req, res, next) => {
  const requestedStatus = req.query.status;
  if (requestedStatus && !SUPPORT_STATUSES.includes(requestedStatus)) {
    return res.status(400).json({ error: 'Invalid support status filter' });
  }
  try {
    const result = await pool.query(
      `SELECT t.id, t.subject, t.category, t.status, t.created_at, t.updated_at,
              t.last_message_at, u.email, u.preferred_name
       FROM support_tickets t JOIN users u ON u.id = t.user_id
       WHERE ($1::text IS NULL OR t.status = $1)
       ORDER BY CASE WHEN t.status IN ('open', 'in_progress') THEN 0 ELSE 1 END,
                t.last_message_at ASC
       LIMIT 200`,
      [requestedStatus || null]
    );
    res.json({ tickets: result.rows });
  } catch (error) { next(error); }
});

app.get('/api/admin/support/tickets/:id', requireAuth, requireAdmin, async (req, res, next) => {
  const { id } = req.params;
  if (!UUID_PATTERN.test(id)) return res.status(400).json({ error: 'Invalid ticket ID' });
  try {
    const result = await pool.query(
      `SELECT t.id, t.user_id, t.subject, t.category, t.status, t.created_at,
              t.updated_at, t.last_message_at, u.email, u.preferred_name
       FROM support_tickets t JOIN users u ON u.id = t.user_id
       WHERE t.id = $1`,
      [id]
    );
    if (result.rowCount !== 1) return res.status(404).json({ error: 'Support ticket not found' });
    res.json({ ticket: result.rows[0], messages: await getSupportMessages(id) });
  } catch (error) { next(error); }
});

app.post('/api/admin/support/tickets/:id/messages', requireAuth, requireAdmin, async (req, res, next) => {
  const { id } = req.params;
  const body = typeof req.body?.message === 'string' ? req.body.message.trim() : '';
  if (!UUID_PATTERN.test(id)) return res.status(400).json({ error: 'Invalid ticket ID' });
  if (body.length < 1 || body.length > 5000) {
    return res.status(400).json({ error: 'Reply must be between 1 and 5,000 characters' });
  }
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const ticket = await client.query('SELECT id, status FROM support_tickets WHERE id = $1 FOR UPDATE', [id]);
    if (ticket.rowCount !== 1) {
      await client.query('ROLLBACK');
      return res.status(404).json({ error: 'Support ticket not found' });
    }
    if (ticket.rows[0].status === 'closed') {
      await client.query('ROLLBACK');
      return res.status(409).json({ error: 'Closed tickets cannot receive replies' });
    }
    await client.query(
      `INSERT INTO support_messages (ticket_id, sender_type, sender_admin_id, body)
       VALUES ($1, 'admin', $2, $3)`,
      [id, req.user.id, body]
    );
    await client.query(
      `UPDATE support_tickets SET status = 'waiting_customer', updated_at = NOW(),
       last_message_at = NOW() WHERE id = $1`,
      [id]
    );
    await client.query(
      `INSERT INTO admin_audit_log (actor_user_id, action, details)
       VALUES ($1, 'support_ticket_admin_reply', $2::jsonb)`,
      [req.user.id, JSON.stringify({ ticketId: id })]
    );
    await client.query('COMMIT');
    res.status(201).json({ status: 'sent' });
  } catch (error) {
    await client.query('ROLLBACK').catch(() => {});
    next(error);
  } finally { client.release(); }
});

app.patch('/api/admin/support/tickets/:id', requireAuth, requireAdmin, async (req, res, next) => {
  const { id } = req.params;
  const status = req.body?.status;
  if (!UUID_PATTERN.test(id)) return res.status(400).json({ error: 'Invalid ticket ID' });
  if (!SUPPORT_STATUSES.includes(status)) return res.status(400).json({ error: 'Invalid support status' });
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const current = await client.query('SELECT status FROM support_tickets WHERE id = $1 FOR UPDATE', [id]);
    if (current.rowCount !== 1) {
      await client.query('ROLLBACK');
      return res.status(404).json({ error: 'Support ticket not found' });
    }
    await client.query(
      `UPDATE support_tickets SET status = $1, updated_at = NOW(),
       closed_at = CASE WHEN $1 = 'closed' THEN NOW() ELSE NULL END WHERE id = $2`,
      [status, id]
    );
    await client.query(
      `INSERT INTO admin_audit_log (actor_user_id, action, details)
       VALUES ($1, 'support_ticket_status_changed', $2::jsonb)`,
      [req.user.id, JSON.stringify({ ticketId: id, previousStatus: current.rows[0].status, newStatus: status })]
    );
    await client.query('COMMIT');
    res.json({ status });
  } catch (error) {
    await client.query('ROLLBACK').catch(() => {});
    next(error);
  } finally { client.release(); }
});

app.use((error, _req, res, _next) => {
  console.error('API request failed:', error.message);
  res.status(500).json({ error: 'An internal server error occurred' });
});

const server = app.listen(PORT, '127.0.0.1', () => {
  console.log(`InteNegra API listening on 127.0.0.1:${PORT}`);
});

async function shutdown() {
  server.close();
  await pool.end();
  process.exit(0);
}

process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);
