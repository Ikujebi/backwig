
import { IsIn } from 'class-validator';

export class UpdateUserRoleDto {
  // Admin accounts cannot be assigned through this endpoint.
  @IsIn(['CUSTOMER', 'STAFF'])
  role: 'CUSTOMER' | 'STAFF';
}
