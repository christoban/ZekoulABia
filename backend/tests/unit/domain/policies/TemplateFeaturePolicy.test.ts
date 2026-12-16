import { describe, it, expect } from 'bun:test';
import { listTemplateCatalog } from '@application/school/templateCatalog';
import {
  isAcademicEventTypeAllowedForTemplate,
  resolveTemplateCapabilities,
} from '@domain/policies/TemplateFeaturePolicy';
import { CarnetLiaisonController } from '@infrastructure/http/controllers/CarnetLiaisonController';
import type { CarnetLiaisonRepository } from '@domain/ports/repositories/CarnetLiaisonRepository';
import type { Request, Response, NextFunction } from 'express';

const PRIMARY_CODES = new Set([
  'PRIMAIRE_FR',
  'MATERNELLE_FR',
  'PRIMARY_EN',
  'NURSERY_EN',
  'PRIMARY_BILINGUAL',
]);

const SECONDARY_GENERAL_CODES = new Set([
  'LYCEE_FR',
  'CES_FR',
  'PRIVE_FR',
  'LYCEE_BILINGUE',
  'GHS_EN',
  'GSS_EN',
  'PRIVE_EN',
]);

const TECHNICAL_CODES = new Set(['LYCEE_TECHNIQUE_FR', 'CETIC', 'GTC_GTHS_EN', 'GTC_EN']);
const PROFESSIONAL_CODES = new Set(['SAR_SM', 'CFM']);

describe('TemplateFeaturePolicy — Étanchéité stricte des 19 templates du catalogue', () => {
  it('couvre exhaustivement les 19 templates du catalogue officiel sans aucune fuite', () => {
    const catalog = listTemplateCatalog();
    expect(catalog.length).toBe(19);

    for (const entry of catalog) {
      if (entry.code === 'COMPLEXE_SCOLAIRE') continue;

      const caps = resolveTemplateCapabilities({
        templateCode: entry.code,
        subsystem: entry.subsystem,
      });

      if (PRIMARY_CODES.has(entry.code)) {
        // Primaire & Maternelle : Carnet de liaison + MINEDUB uniquement ; aucun module secondaire
        expect(caps.carnetLiaison).toBe(true);
        expect(caps.statistiquesMinedub).toBe(true);
        expect(caps.statistiquesMinesec).toBe(false);
        expect(caps.correctionAnonyme).toBe(false);
        expect(caps.orientation).toBe(false);
        expect(caps.matriculesMinesec).toBe(false);
        expect(caps.concoursEntree).toBe(false);
        expect(caps.choixLv2).toBe(false);
        expect(isAcademicEventTypeAllowedForTemplate('CONCOURS_ENTREE', caps)).toBe(false);
        expect(isAcademicEventTypeAllowedForTemplate('CHOIX_LV2', caps)).toBe(false);
        expect(isAcademicEventTypeAllowedForTemplate('RENTREE_6E_5E', caps)).toBe(false);
        expect(isAcademicEventTypeAllowedForTemplate('CLOTURE_ANNEE', caps)).toBe(true);
      } else if (SECONDARY_GENERAL_CODES.has(entry.code)) {
        // Secondaire général : jamais de Carnet de liaison ni MINEDUB
        expect(caps.carnetLiaison).toBe(false);
        expect(caps.statistiquesMinedub).toBe(false);
        expect(caps.statistiquesMinesec).toBe(true);
        expect(caps.correctionAnonyme).toBe(true);
        expect(caps.orientation).toBe(true);
        expect(caps.matriculesMinesec).toBe(true);
        expect(caps.concoursEntree).toBe(true);
        expect(caps.choixLv2).toBe(true);
      } else if (TECHNICAL_CODES.has(entry.code)) {
        // Technique : jamais de Carnet de liaison, jamais de Choix LV2 général
        expect(caps.carnetLiaison).toBe(false);
        expect(caps.isTechnique).toBe(true);
        expect(caps.isProfessionnel).toBe(false);
        expect(caps.statistiquesMinedub).toBe(false);
        expect(caps.statistiquesMinesec).toBe(true);
        expect(caps.correctionAnonyme).toBe(true);
        expect(caps.matriculesMinesec).toBe(true);
        expect(caps.choixLv2).toBe(false);
      } else if (PROFESSIONAL_CODES.has(entry.code)) {
        // Professionnel (SAR/SM, CFM) : jamais de Carnet de liaison, jamais de Choix LV2 ni Rentrée 6e/5e
        expect(caps.carnetLiaison).toBe(false);
        expect(caps.isProfessionnel).toBe(true);
        expect(caps.statistiquesMinedub).toBe(false);
        expect(caps.statistiquesMinesec).toBe(true);
        expect(caps.choixLv2).toBe(false);
        expect(isAcademicEventTypeAllowedForTemplate('RENTREE_6E_5E', caps)).toBe(false);
      } else {
        throw new Error(`Template non classé dans le test d'étanchéité : ${entry.code}`);
      }
    }
  });

  it('gère COMPLEXE_SCOLAIRE dynamiquement : Carnet de liaison uniquement s’il a du primaire', () => {
    const complexeMixte = resolveTemplateCapabilities({
      templateCode: 'COMPLEXE_SCOLAIRE',
      hasPrimaryClasses: true,
      hasSecondaryClasses: true,
    });
    expect(complexeMixte.carnetLiaison).toBe(true);
    expect(complexeMixte.statistiquesMinedub).toBe(true);
    expect(complexeMixte.statistiquesMinesec).toBe(true);
    expect(complexeMixte.matriculesMinesec).toBe(true);

    const complexeSecondaireSeulement = resolveTemplateCapabilities({
      templateCode: 'COMPLEXE_SCOLAIRE',
      hasPrimaryClasses: false,
      hasSecondaryClasses: true,
    });
    expect(complexeSecondaireSeulement.carnetLiaison).toBe(false);
    expect(complexeSecondaireSeulement.statistiquesMinedub).toBe(false);
    expect(complexeSecondaireSeulement.statistiquesMinesec).toBe(true);
  });
});

describe('CarnetLiaisonController — Garde-fou 403 hors primaire/maternelle', () => {
  function buildMockRes() {
    let statusCode = 200;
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
    return { res, getStatus: () => statusCode, getBody: () => body };
  }

  it('renvoie 403 CARNET_LIAISON_PRIMARY_ONLY pour un établissement secondaire, technique ou professionnel', async () => {
    const fakeRepo = {
      estNiveauPrimaire: async () => false,
    } as unknown as CarnetLiaisonRepository;

    const controller = new CarnetLiaisonController(
      {} as never,
      {} as never,
      {} as never,
      {} as never,
      {} as never,
      undefined,
      fakeRepo,
    );

    const req = {
      user: { schoolId: 'school-lycee', userId: 'u-1', role: 'ADMIN' },
      params: { classId: 'cls-6e' },
      body: { title: 'Test', content: 'Note', classId: 'cls-6e' },
    } as unknown as Request;
    const next: NextFunction = () => {};

    const r1 = buildMockRes();
    await controller.templates(req, r1.res, next);
    expect(r1.getStatus()).toBe(403);
    expect((r1.getBody() as { code: string }).code).toBe('CARNET_LIAISON_PRIMARY_ONLY');

    const r2 = buildMockRes();
    await controller.creer(req, r2.res, next);
    expect(r2.getStatus()).toBe(403);
    expect((r2.getBody() as { code: string }).code).toBe('CARNET_LIAISON_PRIMARY_ONLY');

    const r3 = buildMockRes();
    await controller.listerParClasse(req, r3.res, next);
    expect(r3.getStatus()).toBe(403);
  });

  it('autorise templates (200) pour une école primaire', async () => {
    const fakeRepo = {
      estNiveauPrimaire: async () => true,
    } as unknown as CarnetLiaisonRepository;

    const controller = new CarnetLiaisonController(
      {} as never,
      {} as never,
      {} as never,
      {} as never,
      {} as never,
      undefined,
      fakeRepo,
    );

    const req = {
      user: { schoolId: 'school-primaire', userId: 'u-2', role: 'TEACHER' },
    } as unknown as Request;
    const { res, getStatus, getBody } = buildMockRes();
    await controller.templates(req, res, () => {});
    expect(getStatus()).toBe(200);
    expect((getBody() as { success: boolean }).success).toBe(true);
  });
});

