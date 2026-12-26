import { ApiProperty } from '@nestjs/swagger';
import { IsEmail, IsNotEmpty, IsString } from 'class-validator';

export class LoginDto {
  @ApiProperty({ example: 'organizer10@campusfair.local' })
  @IsEmail({}, { message: 'email must be a valid email address' })
  email: string;

  @ApiProperty({ example: 'CampusFair@123' })
  @IsString()
  @IsNotEmpty({ message: 'password must not be empty' })
  password: string;
}
