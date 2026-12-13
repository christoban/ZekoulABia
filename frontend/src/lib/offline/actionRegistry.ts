/**
 * Registre de classification des actions hors-ligne — source unique du niveau de risque
 * par type d'action. Une action FORT ne peut PAS être mise en file hors-ligne (sa correction
 * n'existe pas dans le domaine) : elle est refusée immédiatement avec OfflineActionRefusedError.
 */
import type { PendingAction } from './db'

export type PendingActionType = PendingAction['type']

export type RiskLevel = 'MOYEN' | 'FORT'

export const OPERATION_RISK_LEVEL: Record<PendingActionType, RiskLevel> = {
  ATTENDANCE: 'MOYEN',
  GRADE: 'FORT',
  GRADE_DRAFT_SAVE: 'MOYEN',
  CAHIER_DE_TEXTE_CREATE: 'MOYEN',
  APPRECIATION_PP: 'MOYEN',
  DISCIPLINE_SANCTION: 'MOYEN',
  DISCIPLINE_SANCTION_LIFT: 'MOYEN',
  APEE_TRANSACTION: 'FORT',
  LIBRARY_BOOK_CREATE: 'MOYEN',
  LIBRARY_BOOK_UPDATE: 'MOYEN',
  TEACHER_ASSIGNMENT: 'MOYEN',
  TIMETABLE_GRID_CONFIG: 'MOYEN',
  PEDAGOGY_PROGRAM: 'MOYEN',
  CHAPITRE_AVANCEMENT_TOGGLE: 'MOYEN',
  PROGRAMME_MODULE_TOGGLE: 'MOYEN',
  ORIENTATION_RECORD: 'MOYEN',
  MESSAGE_SEND: 'MOYEN',
  MESSAGE_MARK_READ: 'MOYEN',
  NOTIFICATION_MARK_READ: 'MOYEN',
  TEACHER_CHECKIN: 'MOYEN',
  ENROLLMENT_DRAFT: 'MOYEN',
  EXAM_ATTENDANCE: 'MOYEN',
  ENROLLMENT_VALIDATE: 'FORT',
  ENROLLMENT_ACTIVATE: 'FORT',
  EXAM_PUBLISH: 'FORT',
  FEE_PAYMENT_CASH: 'MOYEN',
  EXPENSE_CREATE: 'MOYEN',
  CARNET_ENTRY_CREATE: 'MOYEN',
  CARNET_ACK_READ: 'MOYEN',
  CARNET_CONFIRM_RESPONSE: 'MOYEN',
  // Transferts inter-écoles (Phase 5) : consentement signé, décision d'école, annulation et
  // révocation sont des transitions de machine d'états atomiques côté serveur — aucune
  // resynchronisation possible sans risquer un double envoi ou un contournement du flux
  // SMS/OTP. TOUJOURS refusées hors-ligne.
  STUDENT_TRANSFER_REQUEST: 'FORT',
  STUDENT_TRANSFER_CONSENT: 'FORT',
  STUDENT_TRANSFER_DECISION: 'FORT',
  STUDENT_TRANSFER_CANCEL: 'FORT',
  STUDENT_TRANSFER_REVOKE: 'FORT',
}

export class OfflineActionRefusedError extends Error {
  constructor(actionType: PendingActionType) {
    super(
      `Cette action (${actionType}) ne peut pas être effectuée hors-ligne : nécessite une connexion internet`,
    )
    this.name = 'OfflineActionRefusedError'
  }
}