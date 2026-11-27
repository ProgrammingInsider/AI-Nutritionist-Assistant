import { Body, Controller, Get, Param, Patch, Post, Query } from '@nestjs/common'
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger'

import { Roles } from '../auth/decorators/roles.decorator'
import { UserRole } from '../users/entities/user-role.enum'
import { CreateFoodDto } from './dto/create-food.dto'
import { UpdateFoodDto } from './dto/update-food.dto'
import { FoodsService } from './foods.service'

@ApiTags('foods')
@ApiBearerAuth()
@Roles(UserRole.Nutritionist)
@Controller('foods')
export class FoodsController {
  constructor(private readonly foods: FoodsService) {}

  @Post()
  create(@Body() dto: CreateFoodDto) {
    return this.foods.create(dto)
  }

  @Get()
  findAll(@Query('search') search?: string, @Query('tag') tag?: string) {
    return this.foods.findAll(search, tag)
  }

  @Get(':id')
  findOne(@Param('id') id: string) {
    return this.foods.findOne(id)
  }

  @Patch(':id')
  update(@Param('id') id: string, @Body() dto: UpdateFoodDto) {
    return this.foods.update(id, dto)
  }
}
