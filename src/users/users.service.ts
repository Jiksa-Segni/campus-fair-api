import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as bcrypt from 'bcrypt';
import { UserRole } from '../common/enums/role.enum';

export interface User {
  id: string;
  email: string;
  name: string;
  role: UserRole;
  passwordHash: string;
  createdAt: Date;
}

/** User object safe to return in API responses (never includes the password hash). */
export type PublicUser = Omit<User, 'passwordHash'>;

interface SeedUser {
  id: string;
  email: string;
  name: string;
  role: UserRole;
}

/** Seed users from the architecture document (section 5). */
export const SEED_USERS: SeedUser[] = [
  {
    id: 'user-1',
    email: 'admin@campusfair.local',
    name: 'Campus Fair Admin',
    role: UserRole.Admin,
  },
  {
    id: 'user-10',
    email: 'organizer10@campusfair.local',
    name: 'Organizer Ten',
    role: UserRole.Organizer,
  },
  {
    id: 'user-20',
    email: 'organizer20@campusfair.local',
    name: 'Organizer Twenty',
    role: UserRole.Organizer,
  },
  {
    id: 'user-30',
    email: 'student30@campusfair.local',
    name: 'Student Thirty',
    role: UserRole.Student,
  },
];

export const DEFAULT_SEED_PASSWORD = 'CampusFair@123';

@Injectable()
export class UsersService implements OnModuleInit {
  private readonly logger = new Logger(UsersService.name);
  private readonly users = new Map<string, User>();

  constructor(private readonly config: ConfigService) {}

  /** Adds the four seed users with fixed IDs (user-1, user-10, user-20, user-30). */
  async onModuleInit(): Promise<void> {
    const rawRounds = Number(this.config.get<string>('BCRYPT_ROUNDS', '10'));
    const rounds = Number.isFinite(rawRounds) && rawRounds > 0 ? rawRounds : 10;
    const password = this.config.get<string>('SEED_PASSWORD', DEFAULT_SEED_PASSWORD);

    for (const seed of SEED_USERS) {
      if (this.users.has(seed.id)) {
        continue;
      }
      const passwordHash = await bcrypt.hash(password, rounds);
      this.users.set(seed.id, {
        id: seed.id,
        email: seed.email.trim().toLowerCase(),
        name: seed.name,
        role: seed.role,
        passwordHash,
        createdAt: new Date(),
      });
    }
    this.logger.log(`Seeded ${this.users.size} users`);
  }

  toPublicUser(user: User): PublicUser {
    const { passwordHash: _passwordHash, ...publicUser } = user;
    return publicUser;
  }

  findById(id: string): User | undefined {
    return this.users.get(id);
  }

  findByEmail(email: string): User | undefined {
    const normalized = email.trim().toLowerCase();
    for (const user of this.users.values()) {
      if (user.email === normalized) {
        return user;
      }
    }
    return undefined;
  }

  async validateCredentials(email: string, password: string): Promise<User | null> {
    const user = this.findByEmail(email);
    if (!user) {
      return null;
    }
    const passwordMatches = await bcrypt.compare(password, user.passwordHash);
    return passwordMatches ? user : null;
  }
}
