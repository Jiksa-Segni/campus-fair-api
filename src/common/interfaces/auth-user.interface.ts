import { UserRole } from '../enums/role.enum';

/** The authenticated user attached to the request by the JWT strategy. */
export interface AuthUser {
  id: string;
  email: string;
  name: string;
  role: UserRole;
}
