import { Body, Controller, Get, Param, ParseIntPipe, Post, Query } from '@nestjs/common'
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger'

import { Roles } from '../auth/decorators/roles.decorator'
import { UserRole } from '../users/entities/user-role.enum'
import { ImportUsdaFoodDto } from './dto/import-usda-food.dto'
import { UsdaSearchQueryDto } from './dto/usda-search-query.dto'
import { FoodsService } from './foods.service'
import { UsdaFoodsService } from './usda-foods.service'

@ApiTags('USDA foods')
@ApiBearerAuth()
@Roles(UserRole.Nutritionist)
@Controller('foods/usda')
export class UsdaFoodsController {
  constructor(
    private readonly foods: FoodsService,
    private readonly usdaFoods: UsdaFoodsService,
  ) {}

  @Get('search')
  search(@Query() query: UsdaSearchQueryDto) {
    return this.usdaFoods.search(query.query, query.pageSize)
  }

  @Get(':fdcId/draft')
  draft(@Param('fdcId', ParseIntPipe) fdcId: number) {
    return this.usdaFoods.getDraft(fdcId)
  }

  @Post(':fdcId/import')
  async import(@Param('fdcId', ParseIntPipe) fdcId: number, @Body() dto: ImportUsdaFoodDto) {
    const draft = await this.usdaFoods.getDraft(fdcId)
    return this.foods.importUsda(draft, dto)
  }
}
