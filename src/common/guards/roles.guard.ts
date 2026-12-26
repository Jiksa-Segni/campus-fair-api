import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { ROLES_KEY } from '../decorators/roles.decorator';
import { UserRole } from '../enums/role.enum';
import { AuthUser } from '../interfaces/auth-user.interface';

/**
 * Global guard: checks the @Roles() metadata against the authenticated user's role.
 * Routes without @Roles() are allowed for any authenticated user.
 *
 * This is a coarse gate by role only. It never looks up events or checks ownership.
 */
@Injectable()
export class RolesGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const requiredRoles = this.reflector.getAllAndOverride<UserRole[]>(
      ROLES_KEY,
      [context.getHandler(), context.getClass()],
    );
    if (!requiredRoles || requiredRoles.length === 0) {
      return true;
    }

    const request = context.switchToHttp().getRequest<{ user?: AuthUser }>();
    const user = request.user;
    if (!user) {
      throw new UnauthorizedException('Authentication is required');
    }
    if (!requiredRoles.includes(user.role)) {
      throw new ForbiddenException(
        'Your role is not allowed to perform this action',
      );
    }
    return true;
  }
}
