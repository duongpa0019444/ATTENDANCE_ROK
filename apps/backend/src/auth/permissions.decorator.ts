import { SetMetadata } from '@nestjs/common';

export type UserPermission = 'can_edit_shifts' | 'can_edit_payroll';

export const PERMISSIONS_KEY = 'permissions';
export const Permissions = (...permissions: UserPermission[]) =>
  SetMetadata(PERMISSIONS_KEY, permissions);
