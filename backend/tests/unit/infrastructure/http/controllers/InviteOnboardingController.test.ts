import { describe, expect, it, mock } from 'bun:test';
import type { Request, Response, NextFunction } from 'express';
import type {
  CompleteOnboardingCommand,
  InvitationProps,
  InvitationRepository,
} from '../../../../../src/domain/ports/repositories/InvitationRepository';
import type { SchoolRepository } from '../../../../../src/domain/ports/repositories/SchoolRepository';

mock.module('../../../../../src/infrastructure/services/email/EmailService.ts', () => ({
  sendTransactionalEmail: async () => ({ sent: false, suppressed: true }),
}));

const { InviteOnboardingController } = await import(
  '../../../../../src/infrastructure/http/controllers/InviteOnboardingController'
);

interface MockResponseState {
  statusCode: number;
  body: unknown;
}

function createMockRes(): { res: Response; state: MockResponseState } {
  const state: MockResponseState = { statusCode: 200, body: null };
  const res = {
    status(code: number) {
      state.statusCode = code;
      return this;
    },
    json(payload: unknown) {
      state.body = payload;
      return this;
    },
  } as unknown as Response;
  return { res, state };
}

function buildPendingInvite(): InvitationProps {
  return {
    id: 'inv-1',
    email: 'admin@lycee.cm',
    schoolName: 'Lycée Bilingue de Kolleré',
    token: 'tok-valid',
    schoolId: 'school-1',
    plan: 'STANDARD',
    status: 'PENDING',
    expiresAt: new Date(Date.now() + 86_400_000),
    autoApproveOnComplete: false,
    createdAt: new Date(),
  };
}

function buildValidBody(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    nom: 'Lycée Bilingue de Kolleré',
    subdomain: 'lycee-bilingue-kollere',
    subsystem: 'BILINGUAL',
    educationType: 'GENERAL',
    ownership: 'PUBLIC',
    ville: 'Yaoundé',
    region: 'Centre',
    telephone: '+237 695 557 891',
    adminPrenom: 'Jean',
    adminNom: 'Ngono',
    adminEmail: 'ndzanachristophe11@gmail.com',
    adminTelephone: '+237 695 557 891',
    password: 'StrongPassword1!',
    ...overrides,
  };
}

function buildRepos(opts: {
  onComplete?: (cmd: CompleteOnboardingCommand) => Promise<{ schoolId: string; status?: string }>;
} = {}): {
  invitationRepo: InvitationRepository;
  schoolRepo: SchoolRepository;
  captured: CompleteOnboardingCommand[];
} {
  const captured: CompleteOnboardingCommand[] = [];
  const invitationRepo: InvitationRepository = {
    findByToken: async () => buildPendingInvite(),
    findBySchoolId: async () => [],
    findPendingByEmail: async () => null,
    save: async () => undefined,
    update: async () => undefined,
    expireToutes: async () => undefined,
    marquerUtilisee: async () => undefined,
    marquerExpiree: async () => undefined,
    completeOnboarding: async (cmd) => {
      captured.push(cmd);
      if (opts.onComplete) return opts.onComplete(cmd);
      return { schoolId: cmd.school.id, status: 'PENDING' };
    },
  };
  const schoolRepo = {
    findBySubdomain: async () => null,
  } as unknown as SchoolRepository;

  return { invitationRepo, schoolRepo, captured };
}

describe('InviteOnboardingController.completeOnboarding (Étape 2 hardening)', () => {
  it('rejette un email administrateur mal formé avec HTTP 400', async () => {
    const { invitationRepo, schoolRepo, captured } = buildRepos();
    const controller = new InviteOnboardingController(invitationRepo, schoolRepo);
    const { res, state } = createMockRes();
    const req = { params: { token: 'tok-valid' }, body: buildValidBody({ adminEmail: 'jean@gmail' }) } as unknown as Request;
    const next: NextFunction = () => undefined;

    await controller.completeOnboarding(req, res, next);

    expect(state.statusCode).toBe(400);
    expect(captured.length).toBe(0);
  });

  it('rejette un téléphone administrateur invalide avec HTTP 400', async () => {
    const { invitationRepo, schoolRepo, captured } = buildRepos();
    const controller = new InviteOnboardingController(invitationRepo, schoolRepo);
    const { res, state } = createMockRes();
    const req = { params: { token: 'tok-valid' }, body: buildValidBody({ adminTelephone: '12345' }) } as unknown as Request;
    const next: NextFunction = () => undefined;

    await controller.completeOnboarding(req, res, next);

    expect(state.statusCode).toBe(400);
    expect(captured.length).toBe(0);
  });

  it('persiste admin.phone lorsque fourni et null lorsque omis', async () => {
    const { invitationRepo, schoolRepo, captured } = buildRepos();
    const controller = new InviteOnboardingController(invitationRepo, schoolRepo);
    const next: NextFunction = () => undefined;

    const r1 = createMockRes();
    await controller.completeOnboarding(
      { params: { token: 'tok-valid' }, body: buildValidBody({ adminTelephone: '  +237 695 557 891  ' }) } as unknown as Request,
      r1.res,
      next
    );
    expect(r1.state.statusCode).toBe(201);
    expect(captured[0]?.admin.phone).toBe('+237 695 557 891');
    expect(captured[0]?.admin.email).toBe('ndzanachristophe11@gmail.com');

    const r2 = createMockRes();
    await controller.completeOnboarding(
      { params: { token: 'tok-valid' }, body: buildValidBody({ adminTelephone: '' }) } as unknown as Request,
      r2.res,
      next
    );
    expect(r2.state.statusCode).toBe(201);
    expect(captured[1]?.admin.phone).toBeNull();
  });

  it('mappe un conflit Prisma P2002 (email / phone / subdomain) en HTTP 409 clair', async () => {
    const cases: Array<{ target: string[]; expectedFragment: string }> = [
      { target: ['schoolId', 'email'], expectedFragment: 'email' },
      { target: ['schoolId', 'phone'], expectedFragment: 'téléphone' },
      { target: ['subdomain'], expectedFragment: 'sous-domaine' },
    ];

    for (const c of cases) {
      const { invitationRepo, schoolRepo } = buildRepos({
        onComplete: async () => {
          const err = new Error('Unique constraint failed') as Error & { code: string; meta: { target: string[] } };
          err.code = 'P2002';
          err.meta = { target: c.target };
          throw err;
        },
      });
      const controller = new InviteOnboardingController(invitationRepo, schoolRepo);
      const { res, state } = createMockRes();
      let forwarded: unknown = null;
      const next: NextFunction = (err?: unknown) => {
        forwarded = err;
      };

      await controller.completeOnboarding(
        { params: { token: 'tok-valid' }, body: buildValidBody() } as unknown as Request,
        res,
        next
      );

      expect(forwarded).toBeNull();
      expect(state.statusCode).toBe(409);
      const payload = state.body as { success: boolean; message: string };
      expect(payload.success).toBe(false);
      expect(payload.message.toLowerCase()).toContain(c.expectedFragment);
    }
  });
});

