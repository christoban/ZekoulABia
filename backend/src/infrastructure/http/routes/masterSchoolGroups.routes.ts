import { Router } from 'express';
import type { MasterSchoolGroupController } from '../controllers/MasterSchoolGroupController';
import { protectMaster, authorizeMaster } from '../middlewares/authMultiTenant.ts';

export function creerMasterSchoolGroupsRoutes(controller: MasterSchoolGroupController): Router {
  const router = Router();

  router.use(protectMaster);
  router.use(authorizeMaster(['super_admin', 'platform_admin', 'school_manager']));

  router.get('/', controller.lister);
  router.post('/invite', controller.inviter);
  router.post('/:groupId/approve', controller.approuver);
  router.post('/:groupId/suspend', controller.suspendre);
  router.post('/:groupId/reactivate', controller.reactiver);

  return router;
}

