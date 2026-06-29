import {
  ArrayMaxSize,
  IsArray,
  IsInt,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
} from 'class-validator';

import { IsUrl } from '@/common/validators/url.validator';

export class CreatePostDto {
  @IsOptional()
  @IsString()
  @MaxLength(2000)
  caption?: string;

  @IsOptional()
  @IsString()
  visibility?: 'public' | 'connections' | 'private';

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(10)
  @IsString({ each: true })
  @MaxLength(2048, { each: true })
  mediaUrls?: string[];

  @IsOptional()
  @IsString()
  @IsUrl()
  @MaxLength(2048)
  musicUrl?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(160)
  musicTitle?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(160)
  musicArtist?: string | null;

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(24 * 60 * 60 * 1000)
  musicDurationMs?: number | null;
}
