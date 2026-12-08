import { ApiProperty } from '@nestjs/swagger';

export class MeDto {
  @ApiProperty({ description: 'Keycloak subject (sub)' })
  id: string;

  @ApiProperty({ example: 'BF-0001', description: 'Readable user code, never reused' })
  code: string;

  @ApiProperty()
  name: string;

  @ApiProperty({ nullable: true, type: String })
  email: string | null;

  @ApiProperty({ nullable: true, type: String })
  username: string | null;

  @ApiProperty({ example: ['ROLE_QUIZ_ADMIN'], description: 'Roles of this app only' })
  roles: string[];

  @ApiProperty({ description: 'Profile creation date (ISO 8601)' })
  memberSince: string;
}
