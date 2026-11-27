import { Module } from '@nestjs/common'

import { GeminiClient } from './gemini/gemini.client'
import { UsdaClient } from './usda/usda.client'

@Module({
  providers: [GeminiClient, UsdaClient],
  exports: [GeminiClient, UsdaClient],
})
export class IntegrationsModule {}
