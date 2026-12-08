import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsBoolean, IsEmail, IsIn, IsOptional, IsString, Length, MaxLength } from 'class-validator';
import { KeycloakRole, MANAGEABLE_ROLES, type ManageableRole } from '../auth/roles.constants.js';

const trim = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value);
const trimLower = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim().toLowerCase() : value);

export class CreateUserDto {
  @ApiProperty({ example: 'Ana' })
  @Transform(trim)
  @IsString()
  @Length(1, 60)
  firstName: string;

  @ApiPropertyOptional({ example: 'Souza' })
  @Transform(trim)
  @IsOptional()
  @IsString()
  @MaxLength(80)
  lastName?: string;

  @ApiProperty({ example: 'ana@example.com', description: 'Also used as the SSO username' })
  @Transform(trimLower)
  @IsEmail()
  @MaxLength(254)
  email: string;

  @ApiProperty({ enum: MANAGEABLE_ROLES, example: KeycloakRole.QUIZ_USER })
  @IsIn(MANAGEABLE_ROLES)
  role: ManageableRole;
}

export class GrantAccessDto {
  @ApiProperty({ example: 'ana@example.com', description: 'E-mail of an account that already exists in the SSO' })
  @Transform(trimLower)
  @IsEmail()
  email: string;

  @ApiProperty({ enum: MANAGEABLE_ROLES })
  @IsIn(MANAGEABLE_ROLES)
  role: ManageableRole;
}

export class UpdateUserDto {
  @ApiPropertyOptional()
  @Transform(trim)
  @IsOptional()
  @IsString()
  @Length(1, 60)
  firstName?: string;

  @ApiPropertyOptional()
  @Transform(trim)
  @IsOptional()
  @IsString()
  @MaxLength(80)
  lastName?: string;

  @ApiPropertyOptional({ enum: MANAGEABLE_ROLES, description: 'Also restores access for a user whose access was removed' })
  @IsOptional()
  @IsIn(MANAGEABLE_ROLES)
  role?: ManageableRole;
}

export class SetStatusDto {
  @ApiProperty({ description: 'false blocks the account in the whole SSO (other Blue Fox apps too)' })
  @IsBoolean()
  enabled: boolean;
}

export class AdminUserDto {
  @ApiProperty({ description: 'Profile id (used in the admin routes)' })
  id: string;

  @ApiProperty({ example: 'BF-0002' })
  code: string;

  @ApiProperty()
  displayName: string;

  @ApiProperty()
  firstName: string;

  @ApiProperty()
  lastName: string;

  @ApiProperty({ nullable: true, type: String })
  email: string | null;

  @ApiProperty({ nullable: true, enum: Object.values(KeycloakRole), description: 'Highest app role, null without access' })
  role: KeycloakRole | null;

  @ApiProperty({ description: 'Has one of the ROLE_QUIZ_* roles' })
  hasAccess: boolean;

  @ApiProperty({ description: 'Account enabled in the SSO' })
  enabled: boolean;

  @ApiProperty({ description: 'Must change the temporary password on next login' })
  passwordChangePending: boolean;

  @ApiProperty({ description: 'Admin account: the panel never changes it (use the Keycloak console)' })
  protected: boolean;

  @ApiProperty({ description: 'The account still exists in the SSO' })
  inSso: boolean;

  @ApiProperty({ description: 'This is the logged-in admin' })
  isSelf: boolean;

  @ApiProperty()
  createdAt: string;

  @ApiProperty({ nullable: true, type: String, description: 'Last time the user opened the app' })
  lastSeenAt: string | null;
}

export class AdminUserListDto {
  @ApiProperty({ description: 'false when KEYCLOAK_ADMIN_CLIENT_ID/SECRET are missing' })
  configured: boolean;

  @ApiProperty({ type: [AdminUserDto] })
  users: AdminUserDto[];
}

export class UserWithPasswordDto {
  @ApiProperty({ type: AdminUserDto })
  user: AdminUserDto;

  @ApiProperty({ description: 'Shown only once; the user must change it on first login' })
  temporaryPassword: string;
}
