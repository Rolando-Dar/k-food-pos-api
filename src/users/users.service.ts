import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import * as bcrypt from 'bcryptjs';
import { User } from './entities/user.entity';
import { CreateUserDto } from './dto/create-user.dto';
import { UpdateUserDto } from './dto/update-user.dto';

const SALT_ROUNDS = 10;

@Injectable()
export class UsersService {
  constructor(
    @InjectRepository(User)
    private readonly usersRepository: Repository<User>,
  ) {}

  async create(dto: CreateUserDto): Promise<User> {
    const existing = await this.usersRepository.findOne({
      where: { username: dto.username },
    });
    if (existing) {
      throw new ConflictException(
        `El usuario "${dto.username}" ya existe`,
      );
    }

    const hashed = await bcrypt.hash(dto.password, SALT_ROUNDS);
    const user = this.usersRepository.create({
      name: dto.name,
      username: dto.username,
      password: hashed,
      active: dto.active ?? true,
    });
    const saved = await this.usersRepository.save(user);
    return this.findById(saved.id);
  }

  async findAll(): Promise<User[]> {
    return this.usersRepository.find({ order: { createdAt: 'DESC' } });
  }

  async findById(id: string): Promise<User> {
    const user = await this.usersRepository.findOne({ where: { id } });
    if (!user) {
      throw new NotFoundException(`Usuario ${id} no encontrado`);
    }
    return user;
  }

  /**
   * Used by AuthService. Explicitly selects the password column
   * (which is `select: false` in the entity).
   */
  async findByUsernameWithPassword(username: string): Promise<User | null> {
    return this.usersRepository
      .createQueryBuilder('user')
      .addSelect('user.password')
      .where('user.username = :username', { username })
      .getOne();
  }

  async update(id: string, dto: UpdateUserDto): Promise<User> {
    const user = await this.findById(id);

    if (dto.username && dto.username !== user.username) {
      const clash = await this.usersRepository.findOne({
        where: { username: dto.username },
      });
      if (clash) {
        throw new ConflictException(
          `El usuario "${dto.username}" ya existe`,
        );
      }
      user.username = dto.username;
    }

    if (dto.name !== undefined) user.name = dto.name;
    if (dto.active !== undefined) user.active = dto.active;
    if (dto.password) {
      user.password = await bcrypt.hash(dto.password, SALT_ROUNDS);
    }

    await this.usersRepository.save(user);
    return this.findById(id);
  }

  async deactivate(id: string): Promise<User> {
    const user = await this.findById(id);
    user.active = false;
    await this.usersRepository.save(user);
    return this.findById(id);
  }
}
