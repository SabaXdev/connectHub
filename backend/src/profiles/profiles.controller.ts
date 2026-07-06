import { Body, Controller, Get, Param, Patch, UseGuards } from '@nestjs/common';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import type { AuthenticatedUser } from '../auth/interfaces/authenticated-user.interface';
import { UpdateProfileDto } from './dto/update-profile.dto';
import { ProfileParam, ProfileRoute } from './enums/profile.enum';
import { ProfilesService } from './profiles.service';

@Controller('profiles')
export class ProfilesController {
  constructor(private readonly profilesService: ProfilesService) {}

  @Get(ProfileRoute.ME)
  @UseGuards(JwtAuthGuard)
  getOwnProfile(@CurrentUser() user: AuthenticatedUser) {
    return this.profilesService.getByUserId(user.id);
  }

  @Patch(ProfileRoute.ME)
  @UseGuards(JwtAuthGuard)
  updateOwnProfile(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: UpdateProfileDto,
  ) {
    return this.profilesService.updateOwnProfile(user.id, dto);
  }

  @Get(`:${ProfileParam.HANDLE}`)
  getByHandle(@Param(ProfileParam.HANDLE) handle: string) {
    return this.profilesService.getByHandle(handle);
  }
}
