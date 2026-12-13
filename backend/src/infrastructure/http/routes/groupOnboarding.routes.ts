import { Router } from 'express';
import type { GroupOnboardingController } from '../controllers/GroupOnboardingController';

export function creerGroupOnboardingRoutes(controller: GroupOnboardingController): Router {
  const router = Router();

  router.get('/invite/:token', controller.validerInvitation);
  router.post('/invite/:token/complete', controller.completer);

  return router;
}

