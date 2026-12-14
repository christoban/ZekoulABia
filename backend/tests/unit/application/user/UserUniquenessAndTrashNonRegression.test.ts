import { describe, expect, it } from 'bun:test';
import type { NextFunction, Response } from 'express';
import { InscrireUtilisateurUseCase } from '@application/user/InscrireUtilisateurUseCase';
import { ModifierUtilisateurUseCase } from '@application/user/ModifierUtilisateurUseCase';
import { User } from '@domain/entities/User';
import { gererErreurUser } from '@infrastructure/http/controllers/user/userAuthHelper';
import { InMemoryUserRepository } from '../../../helpers/repositories/InMemoryUserRepository';

function makeResSpy() {
  let statusCode: number | null = null;
  let body: unknown = null;
  const res = {
    status(code: number) {
      statusCode = code;
      return this;
    },
    json(payload: unknown) {
      body = payload;
      return this;
    },
  } as unknown as Response;
  return {
    res,
    getStatus: () => statusCode,
    getBody: () => body as { success?: boolean; message?: string } | null,
  };
}

describe('Non-régression unicité utilisateurs (corbeille, téléphone, casse, PUT, P2002)', () => {
  it('refuse la création si email appartient à un utilisateur placé dans la corbeille (cas Diane Kebbo)', async () => {
    const repo = new InMemoryUserRepository();
    const diane = User.create({
      schoolId: 'school-kara',
      role: 'STAFF',
      email: 'kebbodiane27@gmail.com',
      phone: '696285712',
      firstName: 'Diane',
      lastName: 'Kebbo',
    });
    repo.ajouter(diane);
    await repo.supprimerAvecCascade(diane.id);

    const uc = new InscrireUtilisateurUseCase(repo);
    await expect(
      uc.execute({
        schoolId: 'school-kara',
        role: 'STAFF',
        email: 'kebbodiane27@gmail.com',
        firstName: 'Diane',
        lastName: 'Kebbo',
        staffTitle: 'Censeur',
      }),
    ).rejects.toThrow(/existe déjà dans la corbeille/i);
  });

  it('refuse la création si email diffère uniquement par la casse ou les espaces', async () => {
    const repo = new InMemoryUserRepository();
    repo.ajouter(
      User.create({
        schoolId: 'school-1',
        role: 'TEACHER',
        email: 'prof@ecole.cm',
        firstName: 'Jean',
        lastName: 'Dupont',
      }),
    );

    const uc = new InscrireUtilisateurUseCase(repo);
    await expect(
      uc.execute({
        schoolId: 'school-1',
        role: 'TEACHER',
        email: '  Prof@Ecole.CM ',
        firstName: 'Autre',
        lastName: 'Prof',
      }),
    ).rejects.toThrow(/existe déjà/i);
  });

  it('refuse la création si le téléphone est déjà utilisé par un compte actif ou à la corbeille', async () => {
    const repo = new InMemoryUserRepository();
    const u1 = User.create({
      schoolId: 'school-1',
      role: 'STAFF',
      email: 'u1@ecole.cm',
      phone: '696285712',
      firstName: 'Marie',
      lastName: 'Ngono',
    });
    repo.ajouter(u1);

    const uc = new InscrireUtilisateurUseCase(repo);
    await expect(
      uc.execute({
        schoolId: 'school-1',
        role: 'STAFF',
        email: 'u2@ecole.cm',
        phone: '696285712',
        firstName: 'Paul',
        lastName: 'Biya',
      }),
    ).rejects.toThrow(/numéro "696285712" existe déjà/i);

    await repo.supprimerAvecCascade(u1.id);
    await expect(
      uc.execute({
        schoolId: 'school-1',
        role: 'STAFF',
        email: 'u3@ecole.cm',
        phone: '696285712',
        firstName: 'Paul',
        lastName: 'Mbarga',
      }),
    ).rejects.toThrow(/corbeille/i);
  });

  it('ModifierUtilisateurUseCase refuse un email ou téléphone déjà pris par un autre compte (actif ou corbeille)', async () => {
    const repo = new InMemoryUserRepository();
    const admin = User.create({
      schoolId: 'school-kara',
      role: 'ADMIN',
      email: 'stevekaragama573@gmail.com',
      phone: '690000001',
      firstName: 'Jean',
      lastName: 'Ngono',
    });
    const staff = User.create({
      schoolId: 'school-kara',
      role: 'STAFF',
      email: 'ngono@gmail.com',
      phone: '694839740',
      firstName: 'Marie',
      lastName: 'Ngono',
    });
    const trashed = User.create({
      schoolId: 'school-kara',
      role: 'STAFF',
      email: 'corbeille@gmail.com',
      phone: '699111222',
      firstName: 'Ancien',
      lastName: 'Compte',
    });
    repo.ajouter(admin);
    repo.ajouter(staff);
    repo.ajouter(trashed);
    await repo.supprimerAvecCascade(trashed.id);

    const uc = new ModifierUtilisateurUseCase(repo);

    // Conflit email avec un compte actif
    await expect(
      uc.execute({
        cibleUserId: staff.id,
        demandeurId: admin.id,
        demandeurRole: 'ADMIN',
        schoolId: 'school-kara',
        email: 'stevekaragama573@gmail.com',
      }),
    ).rejects.toThrow(/existe déjà dans cet établissement/i);

    // Conflit email avec un compte à la corbeille
    await expect(
      uc.execute({
        cibleUserId: staff.id,
        demandeurId: admin.id,
        demandeurRole: 'ADMIN',
        schoolId: 'school-kara',
        email: 'corbeille@gmail.com',
      }),
    ).rejects.toThrow(/corbeille/i);

    // Conflit téléphone avec un autre compte
    await expect(
      uc.execute({
        cibleUserId: staff.id,
        demandeurId: admin.id,
        demandeurRole: 'ADMIN',
        schoolId: 'school-kara',
        phone: '690000001',
      }),
    ).rejects.toThrow(/numéro "690000001" existe déjà/i);

    // Mise à jour avec son propre email/téléphone : autorisée
    await expect(
      uc.execute({
        cibleUserId: staff.id,
        demandeurId: admin.id,
        demandeurRole: 'ADMIN',
        schoolId: 'school-kara',
        email: 'ngono@gmail.com',
        phone: '694839740',
        firstName: 'Marie-Claire',
      }),
    ).resolves.toBeUndefined();
  });

  it('gererErreurUser mappe Prisma P2002 (email/phone) en HTTP 409 sans passer à next()', () => {
    const emailSpy = makeResSpy();
    let nextCalled = false;
    const next: NextFunction = () => {
      nextCalled = true;
    };

    gererErreurUser(
      Object.assign(new Error('Unique constraint failed'), {
        code: 'P2002',
        meta: { target: ['schoolId', 'email'] },
      }),
      emailSpy.res,
      next,
    );
    expect(emailSpy.getStatus()).toBe(409);
    expect(emailSpy.getBody()?.message).toContain('email');
    expect(nextCalled).toBe(false);

    const phoneSpy = makeResSpy();
    gererErreurUser(
      Object.assign(new Error('Unique constraint failed'), {
        code: 'P2002',
        meta: { target: ['schoolId', 'phone'] },
      }),
      phoneSpy.res,
      next,
    );
    expect(phoneSpy.getStatus()).toBe(409);
    expect(phoneSpy.getBody()?.message).toContain('téléphone');
    expect(nextCalled).toBe(false);

    // Erreur inconnue → transmise au middleware errorHandler (500)
    const unknownSpy = makeResSpy();
    gererErreurUser(new Error('Crash inattendu'), unknownSpy.res, next);
    expect(nextCalled).toBe(true);
  });
});

