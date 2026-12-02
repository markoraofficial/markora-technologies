import crypto from 'crypto';
import dotenv from 'dotenv';
import express from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { AuthRequest, requireAdmin, requireAuth } from './src/middleware/auth.ts';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = 3000;
const ADMIN_EMAIL = 'malikibrar0021@gmail.com';
const SIGNING_SECRET =
  process.env.PAYMENT_SIGNING_SECRET || crypto.randomBytes(32).toString('hex');

interface PaymentIntentRecord {
  intentId: string;
  uid: string;
  method: 'cod' | 'jazzcash' | 'card';
  amountPKR: number;
  city: string;
  status: 'created' | 'verified';
  signature: string;
  createdAt: number;
}

const paymentIntents = new Map<string, PaymentIntentRecord>();

function signIntentPayload(intentId: string, uid: string, amountPKR: number, method: string): string {
  return crypto
    .createHmac('sha256', SIGNING_SECRET)
    .update(`${intentId}:${uid}:${amountPKR}:${method}`)
    .digest('hex');
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '256kb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, service: 'markora-api', timestamp: Date.now() });
  });

  app.get('/api/auth/session', requireAuth, (req: AuthRequest, res) => {
    const user = req.user!;
    const isAdmin =
      user.email?.toLowerCase() === ADMIN_EMAIL && user.email_verified === true;
    res.json({
      uid: user.uid,
      email: user.email || '',
      emailVerified: Boolean(user.email_verified),
      name: user.name || '',
      isAdmin,
    });
  });

  app.post('/api/payments/create-intent', requireAuth, (req: AuthRequest, res) => {
    const { method, amountPKR, city } = req.body as {
      method?: string;
      amountPKR?: unknown;
      city?: string;
    };

    if (method !== 'cod') {
      res.status(400).json({ error: 'Online payments are disabled. MARKORA accepts Cash on Delivery (COD) only.' });
      return;
    }

    const numericAmount = Number(amountPKR);
    if (!Number.isFinite(numericAmount) || numericAmount <= 0 || numericAmount > 50000000) {
      res.status(400).json({ error: 'Invalid PKR order amount.' });
      return;
    }

    const cleanCity = typeof city === 'string' && city.trim() ? city.trim().slice(0, 64) : 'Karachi';
    const uid = req.user!.uid;
    const intentId = `MKPAY-${crypto.randomBytes(6).toString('hex').toUpperCase()}`;
    const roundedAmount = Math.round(numericAmount);
    const signature = signIntentPayload(intentId, uid, roundedAmount, method);

    const record: PaymentIntentRecord = {
      intentId,
      uid,
      method,
      amountPKR: roundedAmount,
      city: cleanCity,
      status: method === 'cod' ? 'verified' : 'created',
      signature,
      createdAt: Date.now(),
    };

    if (paymentIntents.size > 2000) {
      const oldestKey = paymentIntents.keys().next().value;
      if (oldestKey) paymentIntents.delete(oldestKey);
    }
    paymentIntents.set(intentId, record);

    res.json({
      intentId,
      method,
      amountPKR: roundedAmount,
      status: record.status,
      signature,
    });
  });

  app.post('/api/payments/verify-intent', requireAuth, (req: AuthRequest, res) => {
    const { intentId, otpOrLast4 } = req.body as {
      intentId?: string;
      otpOrLast4?: string;
    };

    if (typeof intentId !== 'string' || !intentId.trim()) {
      res.status(400).json({ error: 'Missing payment intent ID.' });
      return;
    }

    const record = paymentIntents.get(intentId.trim());
    if (!record || record.uid !== req.user!.uid) {
      res.status(404).json({ error: 'Payment intent not found for this account.' });
      return;
    }

    if (record.method !== 'cod') {
      const cleanToken = typeof otpOrLast4 === 'string' ? otpOrLast4.trim() : '';
      if (!/^\d{4,6}$/.test(cleanToken)) {
        res.status(400).json({ error: 'Enter a valid 4-6 digit verification code.' });
        return;
      }
    }

    const expectedSig = signIntentPayload(
      record.intentId,
      record.uid,
      record.amountPKR,
      record.method
    );
    if (
      expectedSig.length !== record.signature.length ||
      !crypto.timingSafeEqual(Buffer.from(expectedSig), Buffer.from(record.signature))
    ) {
      res.status(403).json({ error: 'Payment signature mismatch.' });
      return;
    }

    record.status = 'verified';
    res.json({
      verified: true,
      intentId: record.intentId,
      paymentStatus: record.method === 'cod' ? 'Pending COD' : 'Paid',
      paymentRef: `${record.intentId}:${record.signature.slice(0, 12)}`,
    });
  });

  app.post('/api/admin/verify-settlement', requireAdmin, (req: AuthRequest, res) => {
    const {
      action,
      orderId,
      paymentMethod,
      paymentStatus,
      codSettlementStatus,
      orderStatus,
      referenceCode,
      amountPKR,
      expectedAmountPKR,
    } = req.body as {
      action?: string;
      orderId?: string;
      paymentMethod?: string;
      paymentStatus?: string;
      codSettlementStatus?: string;
      orderStatus?: string;
      referenceCode?: string;
      amountPKR?: unknown;
      expectedAmountPKR?: unknown;
    };

    if (typeof orderId !== 'string' || !/^[a-zA-Z0-9_-]{3,64}$/.test(orderId.trim())) {
      res.status(400).json({ error: 'Invalid order ID.' });
      return;
    }

    const cleanRef = typeof referenceCode === 'string' ? referenceCode.trim() : '';
    if (cleanRef.length < 4 || cleanRef.length > 64) {
      res.status(400).json({
        error: 'Provide a valid 4-64 character courier or bank settlement reference.',
      });
      return;
    }

    if (action === 'cod_settlement') {
      if (paymentMethod !== 'cod') {
        res.status(400).json({ error: 'COD settlement applies only to Cash on Delivery orders.' });
        return;
      }
      if (orderStatus === 'Cancelled' || orderStatus === 'Returned') {
        res.status(400).json({ error: 'Cannot settle COD for a cancelled or returned order.' });
        return;
      }
      const collected = Number(amountPKR);
      const expected = Number(expectedAmountPKR);
      if (!Number.isFinite(collected) || collected <= 0 || (Number.isFinite(expected) && collected < expected)) {
        res.status(400).json({
          error: 'Collected COD amount must cover the verified PKR order total.',
        });
        return;
      }
      const receiptSig = signIntentPayload(orderId, req.user!.uid, Math.round(collected), 'cod_settled');
      res.json({
        verified: true,
        settledRef: `${cleanRef} · ${receiptSig.slice(0, 8).toUpperCase()}`,
        settledAt: new Date().toLocaleDateString('en-GB', {
          day: '2-digit',
          month: 'short',
          year: 'numeric',
        }),
      });
      return;
    }

    if (action === 'commission_payout') {
      if (orderStatus !== 'Delivered') {
        res.status(400).json({
          error: 'Commission can only be marked Paid after the order reaches Delivered status.',
        });
        return;
      }
      if (paymentStatus !== 'Paid') {
        res.status(400).json({
          error: 'Actual customer/gateway payment must be verified (Paid) before payout settlement.',
        });
        return;
      }
      if (paymentMethod === 'cod' && codSettlementStatus !== 'Settled') {
        res.status(400).json({
          error: 'Record courier COD cash settlement first before marking commission Paid.',
        });
        return;
      }
      const receiptSig = signIntentPayload(orderId, req.user!.uid, Number(amountPKR) || 0, 'comm_paid');
      res.json({
        verified: true,
        payoutRef: `${cleanRef} (${receiptSig.slice(0, 6).toUpperCase()})`,
        paidAt: new Date().toLocaleDateString('en-GB', {
          day: '2-digit',
          month: 'short',
          year: 'numeric',
        }),
      });
      return;
    }

    res.status(400).json({ error: 'Unsupported settlement verification action.' });
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      const indexFile = path.join(distPath, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Build output not found.');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`MARKORA server running on http://0.0.0.0:${PORT}`);
  });
}

startServer();
