import { Body, Controller, Get, HttpCode, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import {
  LOGIN_RATE_LIMIT,
  RATE_LIMIT_WINDOW_MS,
} from '../common/constants/rate-limits';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { Public } from '../common/decorators/public.decorator';
import { AuthUser } from '../common/interfaces/auth-user.interface';
import { PublicUser } from '../users/users.service';
import { AuthService, LoginResult } from './auth.service';
import { LoginDto } from './dto/login.dto';

@ApiTags('auth')
@Controller('auth')
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  @Public()
  @Post('login')
  @HttpCode(200)
  @Throttle({
    default: { limit: LOGIN_RATE_LIMIT, ttl: RATE_LIMIT_WINDOW_MS },
  })
  @ApiOperation({ summary: 'Log in and get a JWT access token' })
  login(@Body() dto: LoginDto): Promise<LoginResult> {
    return this.authService.login(dto);
  }

  @Get('me')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Get the current logged-in user (id and role)' })
  me(@CurrentUser() user: AuthUser): PublicUser {
    return this.authService.getMe(user);
  }
}
