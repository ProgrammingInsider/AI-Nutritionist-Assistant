import { Module } from '@nestjs/common'
import { TypeOrmModule } from '@nestjs/typeorm'

import { IntegrationsModule } from '../integrations/integrations.module'
import { Food } from './entities/food.entity'
import { FoodsController } from './foods.controller'
import { FoodsService } from './foods.service'
import { UsdaFoodsController } from './usda-foods.controller'
import { UsdaFoodsService } from './usda-foods.service'

@Module({
  imports: [TypeOrmModule.forFeature([Food]), IntegrationsModule],
  controllers: [FoodsController, UsdaFoodsController],
  providers: [FoodsService, UsdaFoodsService],
})
export class FoodsModule {}
