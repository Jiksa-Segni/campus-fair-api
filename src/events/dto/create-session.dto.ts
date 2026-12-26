import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import {
  IsDateString,
  IsNotEmpty,
  IsOptional,
  IsString,
  MaxLength,
} from 'class-validator';

const trim = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim() : value;

export class CreateSessionDto {
  @ApiProperty({ example: 'Opening Robot Parade', maxLength: 150 })
  @Transform(trim)
  @IsString()
  @IsNotEmpty({ message: 'title must not be empty' })
  @MaxLength(150)
  title: string;

  @ApiPropertyOptional({ example: 'Line-following robots and demo walk-through.' })
  @Transform(trim)
  @IsOptional()
  @IsString()
  @MaxLength(2000)
  description?: string;

  @ApiPropertyOptional({ example: '2027-03-15T09:30:00.000Z' })
  @IsOptional()
  @IsDateString({}, { message: 'startTime must be an ISO 8601 date-time string' })
  startTime?: string;

  @ApiPropertyOptional({ example: '2027-03-15T10:30:00.000Z' })
  @IsOptional()
  @IsDateString({}, { message: 'endTime must be an ISO 8601 date-time string' })
  endTime?: string;

  @ApiPropertyOptional({ example: 'Main Stage', maxLength: 150 })
  @Transform(trim)
  @IsOptional()
  @IsString()
  @MaxLength(150)
  location?: string;
}
