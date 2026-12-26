import { UserRole } from '../../common/enums/role.enum';

/** Data signed into the JWT access token. */
export interface JwtPayload {
  sub: string;
  email: string;
  role: UserRole;
}
