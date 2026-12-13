import { describe, it, expect, mock } from 'bun:test';
import jwt from 'jsonwebtoken';
import type { Request, Response, NextFunction } from 'express';
import type { PrismaClient } from '@prisma/client';
import { idempotency } from '@infrastructure/http/middlewares/idempotency';

function makePrisma(overrides: Partial<{ findUnique: unknown; create: unknown }> = {}): PrismaClient {
  return {
    idempotencyRecord: {
      findUnique: overrides.findUnique ?? mock(async () => null),
      create: overrides.create ?? mock(async () => ({})),
    },
  } as unknown as PrismaClient;
}

function makeReq(
  headers: Record<string, string | undefined>,
  options?: { user?: { userId: string }; cookies?: Record<string, string>; method?: string; path?: string },
): Request {
  return {
    header: (name: string) => headers[name] ?? headers[name.toLowerCase()],
    cookies: options?.cookies ?? {},
    method: options?.method ?? 'POST',
    path: options?.path ?? '/api/v2/finance/payments/cash',
    user: options?.user,
  } as unknown as Request;
}

function makeRes(initialStatus = 200) {
  let statusCode = initialStatus;
  let body: unknown = null;
  const statusFn = mock((code: number) => {
    statusCode = code;
    return res;
  });
  const jsonFn = mock((b: unknown) => {
    body = b;
    return res;
  });
  const res = {
    get statusCode() {
      return statusCode;
    },
    set statusCode(v: number) {
      statusCode = v;
    },
    status: statusFn,
    json: jsonFn,
  } as unknown as Response;
  return { res, statusFn, jsonFn, getStatus: () => statusCode, getBody: () => body };
}

describe('idempotency middleware', () => {
  const SECRET = 'test-idempotency-secret';

  it('no-op si pas de header Idempotency-Key -> next()', async () => {
    const mw = idempotency(makePrisma());
    const next = mock(() => {});
    await mw(makeReq({}), makeRes().res, next as NextFunction);
    expect(next).toHaveBeenCalled();
  });

  it('ne rejoue JAMAIS une réponse cachée pour un appelant non authentifié', async () => {
    process.env.JWT_SECRET = SECRET;
    const stored = {
      key: 'k1',
      userId: 'user-A',
      method: 'POST',
      path: '/api/v2/finance/payments/cash',
      statusCode: 201,
      responseBody: { success: true, data: { id: 'p1' } },
    };
    const mw = idempotency(makePrisma({ findUnique: mock(async () => stored) }));
    const { res, getBody } = makeRes();
    const next = mock(() => {});
    await mw(makeReq({ 'Idempotency-Key': 'k1' }), res, next as NextFunction);
    expect(next).toHaveBeenCalled();
    expect(getBody()).toBeNull();
  });

  it('rejette en 409 si un autre utilisateur tente de réutiliser la clé d un autre', async () => {
    process.env.JWT_SECRET = SECRET;
    const tokenUserB = jwt.sign(
      { userId: 'user-B', schoolId: 's1', role: 'TEACHER', permissions: [], tokenType: 'access' },
      SECRET,
    );
    const stored = {
      key: 'k1',
      userId: 'user-A',
      method: 'POST',
      path: '/api/v2/finance/payments/cash',
      statusCode: 201,
      responseBody: { secret: 'user-A-data' },
    };
    const mw = idempotency(makePrisma({ findUnique: mock(async () => stored) }));
    const { res, getStatus, getBody } = makeRes();
    const next = mock(() => {});
    await mw(makeReq({ 'Idempotency-Key': 'k1' }, { cookies: { access_token: tokenUserB } }), res, next as NextFunction);
    expect(next).not.toHaveBeenCalled();
    expect(getStatus()).toBe(409);
    expect((getBody() as { error?: string })?.error).toContain("Clé d'idempotence");
  });

  it('rejoue la réponse stockée si clé déjà connue pour le même utilisateur et même route (2xx)', async () => {
    process.env.JWT_SECRET = SECRET;
    const tokenUserA = jwt.sign(
      { userId: 'user-A', schoolId: 's1', role: 'TEACHER', permissions: [], tokenType: 'access' },
      SECRET,
    );
    const stored = {
      key: 'k1',
      userId: 'user-A',
      method: 'POST',
      path: '/api/v2/finance/payments/cash',
      statusCode: 201,
      responseBody: { success: true, data: { id: 'p1' } },
    };
    const mw = idempotency(makePrisma({ findUnique: mock(async () => stored) }));
    const { res, statusFn, jsonFn } = makeRes();
    const next = mock(() => {});
    await mw(makeReq({ 'Idempotency-Key': 'k1' }, { cookies: { access_token: tokenUserA } }), res, next as NextFunction);
    expect(next).not.toHaveBeenCalled();
    expect(statusFn).toHaveBeenCalledWith(201);
    expect(jsonFn).toHaveBeenCalledWith(stored.responseBody);
  });

  it('laisse passer et enregistre uniquement les 2xx après traitement', async () => {
    const create = mock(async () => ({}));
    const mw = idempotency(makePrisma({ create }));
    const { res } = makeRes(201);
    const next = mock(() => {
      res.json({ success: true });
    });
    await mw(makeReq({ 'Idempotency-Key': 'k2' }, { user: { userId: 'u1' } }), res, next as NextFunction);
    expect(next).toHaveBeenCalled();
    await new Promise((r) => setTimeout(r, 10));
    expect(create).toHaveBeenCalled();
    const firstArg = (create.mock.calls[0] as unknown as [{ data?: { key?: string; statusCode?: number } }])?.[0];
    expect(firstArg?.data?.key).toBe('k2');
    expect(firstArg?.data?.statusCode).toBe(201);
  });

  it('n’enregistre PAS les réponses non-2xx', async () => {
    const create = mock(async () => ({}));
    const mw = idempotency(makePrisma({ create }));
    const { res } = makeRes(400);
    const next = mock(() => {
      res.json({ success: false });
    });
    await mw(makeReq({ 'Idempotency-Key': 'k3' }, { user: { userId: 'u1' } }), res, next as NextFunction);
    expect(next).toHaveBeenCalled();
    await new Promise((r) => setTimeout(r, 10));
    expect(create).not.toHaveBeenCalled();
  });

  it('n’enregistre PAS si userId absent même en 2xx', async () => {
    const create = mock(async () => ({}));
    const mw = idempotency(makePrisma({ create }));
    const { res } = makeRes(200);
    const next = mock(() => {
      res.json({ success: true });
    });
    await mw(makeReq({ 'Idempotency-Key': 'k5' }), res, next as NextFunction);
    await new Promise((r) => setTimeout(r, 10));
    expect(create).not.toHaveBeenCalled();
  });

  it('si findUnique throw -> laisse passer (fail-open)', async () => {
    const mw = idempotency(
      makePrisma({
        findUnique: mock(async () => {
          throw new Error('DB down');
        }),
      }),
    );
    const next = mock(() => {});
    await mw(makeReq({ 'Idempotency-Key': 'k4' }, { user: { userId: 'u1' } }), makeRes().res, next as NextFunction);
    expect(next).toHaveBeenCalled();
  });

  it('si create throw -> n’empêche pas la réponse (catch silencieux)', async () => {
    const create = mock(async () => {
      throw new Error('DB down');
    });
    const mw = idempotency(makePrisma({ create }));
    const { res, getBody } = makeRes(201);
    let threw = false;
    const next = mock(() => {
      try {
        res.json({ success: true });
      } catch {
        threw = true;
      }
    });
    await mw(makeReq({ 'Idempotency-Key': 'k6' }, { user: { userId: 'u1' } }), res, next as NextFunction);
    await new Promise((r) => setTimeout(r, 10));
    expect(threw).toBe(false);
    expect(getBody()).toEqual({ success: true });
  });
});
