import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import {
  IsBoolean,
  IsDateString,
  IsNotEmpty,
  IsOptional,
  IsString,
  MaxLength,
} from 'class-validator';

const trim = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim() : value;

export class CreateEventDto {
  @ApiProperty({ example: 'Robotics Showcase', maxLength: 150 })
  @Transform(trim)
  @IsString()
  @IsNotEmpty({ message: 'title must not be empty' })
  @MaxLength(150)
  title: string;

  @ApiPropertyOptional({ example: 'Live demos and student-built robots.' })
  @Transform(trim)
  @IsOptional()
  @IsString()
  @MaxLength(2000)
  description?: string;

  @ApiProperty({ example: 'Engineering Hall, Room 104', maxLength: 150 })
  @Transform(trim)
  @IsString()
  @IsNotEmpty({ message: 'location must not be empty' })
  @MaxLength(150)
  location: string;

  @ApiProperty({ example: '2027-03-15T09:00:00.000Z' })
  @IsDateString({}, { message: 'eventDate must be an ISO 8601 date-time string' })
  eventDate: string;

  @ApiProperty({ example: 'Technology', maxLength: 60 })
  @Transform(trim)
  @IsString()
  @IsNotEmpty({ message: 'category must not be empty' })
  @MaxLength(60)
  category: string;

  @ApiPropertyOptional({ example: false, default: false })
  @IsOptional()
  @IsBoolean()
  isPublished?: boolean;
}
