import { Controller, Get, Param, ParseUUIDPipe, Patch, Query, Req } from '@nestjs/common'
import { ApiBearerAuth, ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger'
import { Roles } from '../auth/decorators/roles.decorator'
import { UserRole } from '../users/entities/user-role.enum'
import type { User } from '../users/entities/user.entity'
import { ListNotificationsDto } from './dto/list-notifications.dto'
import { NotificationsService } from './notifications.service'

@ApiTags('notifications')
@ApiBearerAuth()
@Roles(UserRole.Nutritionist, UserRole.Patient)
@Controller('notifications/me')
export class NotificationsController {
  constructor(private readonly notifications: NotificationsService) {}

  @Get()
  @ApiOperation({ summary: 'List your own notifications' })
  @ApiOkResponse({
    description: '{ items: Notification[], total: number }. Newest first; no email-delivery or recipient details.',
  })
  findMine(@Req() request: { user: User }, @Query() query: ListNotificationsDto) {
    return this.notifications.findMine(request.user.id, query)
  }

  @Get('unread-count')
  @ApiOperation({ summary: 'Count your unread notifications' })
  @ApiOkResponse({ description: '{ count: number }' })
  unreadCount(@Req() request: { user: User }) {
    return this.notifications.unreadCount(request.user.id)
  }

  @Patch(':id/read')
  @ApiOperation({ summary: 'Mark your own notification read; repeated calls keep the original read time' })
  markRead(@Req() request: { user: User }, @Param('id', ParseUUIDPipe) id: string) {
    return this.notifications.markRead(request.user.id, id)
  }
}
