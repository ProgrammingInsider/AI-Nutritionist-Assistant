import { UnprocessableEntityException } from '@nestjs/common'

export class PlanDaysInfeasibleException extends UnprocessableEntityException {
  constructor(
    message: string,
    readonly failedDays: number[],
  ) {
    super(message)
  }
}
