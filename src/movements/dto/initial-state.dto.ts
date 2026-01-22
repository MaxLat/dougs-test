import { Type } from 'class-transformer';
import { IsDate, IsNumber } from 'class-validator';

export class InitialStateDto {
  @IsDate()
  @Type(() => Date)
  date: Date;

  @IsNumber()
  balance: number;
}
