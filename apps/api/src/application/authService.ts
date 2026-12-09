import type { LoginRequest, LoginResponse, SessionUser } from '@newco/shared';
import { UnauthorizedError } from '../domain/errors.js';
import type {
  IPasswordHasher,
  ISessionTokenService,
  IUserRepository,
} from '../domain/ports.js';

export class AuthService {
  constructor(
    private readonly userRepo: IUserRepository,
    private readonly passwordHasher: IPasswordHasher,
    private readonly tokenService: ISessionTokenService,
  ) {}

  login(input: LoginRequest): LoginResponse {
    const stored = this.userRepo.findByEmail(input.email);
    if (!stored || !this.passwordHasher.verify(input.password, stored.passwordHash)) {
      throw new UnauthorizedError('Invalid demo email or password.');
    }

    const user: SessionUser = {
      id: stored.id,
      email: stored.email,
      name: stored.name,
      role: stored.role,
      vendorId: stored.vendorId,
    };

    const token = this.tokenService.sign(user);
    return { user, token };
  }

  listDemoUsers(): SessionUser[] {
    return this.userRepo.listDemoUsers();
  }
}
