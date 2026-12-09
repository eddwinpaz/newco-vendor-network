import type Database from 'better-sqlite3';
import type { Role, SessionUser } from '@newco/shared';
import type { IUserRepository, StoredUser } from '../../domain/ports.js';

interface UserRow {
  id: string;
  email: string;
  name: string;
  role: Role;
  vendor_id: string | null;
  password_hash: string;
}

export class SqliteUserRepository implements IUserRepository {
  constructor(private readonly db: Database.Database) {}

  findByEmail(email: string): StoredUser | null {
    const row = this.db
      .prepare(
        'SELECT id, email, name, role, vendor_id, password_hash FROM users WHERE lower(email) = lower(?)',
      )
      .get(email.trim()) as UserRow | undefined;
    return row ? this.mapRow(row) : null;
  }

  findById(id: string): StoredUser | null {
    const row = this.db
      .prepare(
        'SELECT id, email, name, role, vendor_id, password_hash FROM users WHERE id = ?',
      )
      .get(id) as UserRow | undefined;
    return row ? this.mapRow(row) : null;
  }

  listDemoUsers(): SessionUser[] {
    const rows = this.db
      .prepare(
        'SELECT id, email, name, role, vendor_id FROM users ORDER BY role DESC, id ASC',
      )
      .all() as Omit<UserRow, 'password_hash'>[];
    return rows.map((row) => ({
      id: row.id,
      email: row.email,
      name: row.name,
      role: row.role,
      vendorId: row.vendor_id,
    }));
  }

  private mapRow(row: UserRow): StoredUser {
    return {
      id: row.id,
      email: row.email,
      name: row.name,
      role: row.role,
      vendorId: row.vendor_id,
      passwordHash: row.password_hash,
    };
  }
}
