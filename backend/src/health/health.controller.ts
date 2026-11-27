import { Controller, Get } from '@nestjs/common'
import { ApiOkResponse, ApiTags } from '@nestjs/swagger'

import { Public } from '../auth/decorators/public.decorator'

@ApiTags('health')
@Controller('health')
export class HealthController {
  @Get()
  @Public()
  @ApiOkResponse({ description: 'Confirms that the API process is available.' })
  getHealth() {
    return { status: 'ok', service: 'ai-nutritionist-backend' }
  }
}
