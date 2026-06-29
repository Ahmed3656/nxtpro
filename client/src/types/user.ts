export type UserRole = 'player' | 'scout' | 'admin';
export type UserStatus = 'active' | 'suspended' | 'banned';

export interface User {
  id: string;
  name: string;
  role: UserRole;
  position?: string;
  avatar?: string;
}
