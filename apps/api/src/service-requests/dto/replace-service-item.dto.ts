import { OmitType } from '@nestjs/swagger';

import { ReplaceItemDto } from '../../rental-contracts/dto/replace-item.dto.js';

// 사유는 접수한 증상을 쓴다
export class ReplaceServiceItemDto extends OmitType(ReplaceItemDto, ['reason']) {}
