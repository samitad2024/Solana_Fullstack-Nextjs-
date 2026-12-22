import 'server-only';
import type { User } from '@/domain/entities';
import type { IUserRepository } from '@/domain/ports';

export class GetUsersUseCase {
  constructor(private readonly userRepo: IUserRepository) { }

  public async getAll(): Promise<User[]> {
    return this.userRepo.findAll();
  }

  public async getSubAdmins(): Promise<User[]> {
    return this.userRepo.findSubAdmins();
  }

  public async getById(id: string): Promise<User | null> {
    return this.userRepo.findById(id);
  }
}

