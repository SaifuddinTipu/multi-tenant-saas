import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import * as bcrypt from 'bcrypt';
// eslint-disable-next-line @typescript-eslint/no-require-imports
const { nanoid } = require('nanoid');
import { ApiKey } from './api-key.entity';
import { CreateApiKeyDto } from './dto/create-api-key.dto';

@Injectable()
export class ApiKeysService {
  constructor(@InjectRepository(ApiKey) private repo: Repository<ApiKey>) {}

  async create(orgId: string, dto: CreateApiKeyDto) {
    const rawKey = `saas_${nanoid(32)}`;
    const keyPrefix = rawKey.substring(0, 10);
    const keyHash = await bcrypt.hash(rawKey, 10);

    const apiKey = this.repo.create({
      organizationId: orgId,
      name: dto.name,
      keyHash,
      keyPrefix,
    });
    const saved = await this.repo.save(apiKey);
    return { ...saved, rawKey };
  }

  async list(orgId: string) {
    const keys = await this.repo.find({ where: { organizationId: orgId }, order: { createdAt: 'DESC' } });
    return keys.map(({ keyHash: _h, ...k }) => k);
  }

  async countActive(orgId: string): Promise<number> {
    return this.repo.count({ where: { organizationId: orgId, isActive: true } });
  }

  async revoke(orgId: string, keyId: string) {
    const key = await this.repo.findOne({ where: { id: keyId, organizationId: orgId } });
    if (!key) throw new NotFoundException('API key not found');
    await this.repo.update(keyId, { isActive: false });
    return { message: 'API key revoked' };
  }

  async validateKey(rawKey: string) {
    const keyPrefix = rawKey.substring(0, 10);
    const candidates = await this.repo.find({
      where: { keyPrefix, isActive: true },
      relations: { organization: true },
    });

    for (const candidate of candidates) {
      const match = await bcrypt.compare(rawKey, candidate.keyHash);
      if (match) {
        await this.repo.update(candidate.id, { lastUsedAt: new Date() });
        return candidate.organization;
      }
    }
    return null;
  }
}
