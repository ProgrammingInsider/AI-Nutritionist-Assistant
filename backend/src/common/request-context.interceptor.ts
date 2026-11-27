import { CallHandler, ExecutionContext, Injectable, NestInterceptor } from '@nestjs/common'
import { randomUUID } from 'node:crypto'
import { Observable } from 'rxjs'

type RequestWithContext = { headers: Record<string, string | string[] | undefined>; requestId?: string }
type ResponseWithContext = { setHeader(name: string, value: string): void }

@Injectable()
export class RequestContextInterceptor implements NestInterceptor {
  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    const request = context.switchToHttp().getRequest<RequestWithContext>()
    const response = context.switchToHttp().getResponse<ResponseWithContext>()
    const incomingId = request.headers['x-request-id']
    const requestId = typeof incomingId === 'string' ? incomingId : randomUUID()

    request.requestId = requestId
    response.setHeader('X-Request-Id', requestId)
    return next.handle()
  }
}
