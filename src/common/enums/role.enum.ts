export enum UserRole {
  Admin = 'ADMIN',
  Organizer = 'ORGANIZER',
  Student = 'STUDENT',
}

export const ALL_ROLES: UserRole[] = [
  UserRole.Admin,
  UserRole.Organizer,
  UserRole.Student,
];
