import { Type } from 'class-transformer';
import { IsDate, IsNumber } from 'class-validator';

export class CheckpointDto {
  @IsDate()
  @Type(() => Date)
  date: Date;

  @IsNumber()
  balance: number;
}
