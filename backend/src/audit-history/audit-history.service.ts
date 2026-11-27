import { Injectable } from '@nestjs/common'
import { EntityManager } from 'typeorm'

import { User } from '../users/entities/user.entity'
import { AuditHistory } from './entities/audit-history.entity'

export type RecordAuditInput = {
  actorUserId: string
  action: string
  subjectType: string
  subjectId: string
  previousState?: string | null
  resultingState?: string | null
  reason?: string | null
  context?: Record<string, unknown> | null
}

@Injectable()
export class AuditHistoryService {
  async record(manager: EntityManager, input: RecordAuditInput) {
    return manager.getRepository(AuditHistory).save(
      manager.getRepository(AuditHistory).create({
        actor: { id: input.actorUserId } as User,
        action: input.action,
        subjectType: input.subjectType,
        subjectId: input.subjectId,
        previousState: input.previousState ?? null,
        resultingState: input.resultingState ?? null,
        reason: input.reason?.trim() || null,
        context: input.context ?? null,
      }),
    )
  }
}
