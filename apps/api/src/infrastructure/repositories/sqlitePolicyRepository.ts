import type Database from 'better-sqlite3';
import type { DemoPolicy, ServiceCategoryConfig } from '@newco/shared';
import type { IPolicyReader } from '../../domain/ports.js';

interface CategoryRow {
  name: string;
  license_required: number;
  active: number;
}

/**
 * Reads static assessment policy rules from demo_policy.json while dynamically
 * sourcing active service categories and license requirements from SQLite
 * (Open/Closed: adding a new category requires only inserting a row in service_categories).
 */
export class SqlitePolicyRepository implements IPolicyReader {
  constructor(
    private readonly db: Database.Database,
    private readonly basePolicy: DemoPolicy,
  ) {}

  getPolicy(): DemoPolicy {
    const categories = this.getServiceCategories().filter((c) => c.active);
    if (categories.length === 0) {
      return this.basePolicy;
    }
    return {
      ...this.basePolicy,
      service_categories: categories.map((c) => c.name),
      license_required_categories: categories
        .filter((c) => c.licenseRequired)
        .map((c) => c.name),
    };
  }

  getServiceCategories(): ServiceCategoryConfig[] {
    const rows = this.db
      .prepare('SELECT name, license_required, active FROM service_categories ORDER BY name ASC')
      .all() as CategoryRow[];
    return rows.map((row) => ({
      name: row.name,
      licenseRequired: row.license_required === 1,
      active: row.active === 1,
    }));
  }

  isCategorySupported(category: string | null | undefined): boolean {
    if (!category) return false;
    const normalized = category.trim().toLowerCase();
    return this.getPolicy().service_categories.some(
      (c) => c.toLowerCase() === normalized,
    );
  }

  isLicenseRequired(category: string | null | undefined): boolean {
    if (!category) return false;
    const normalized = category.trim().toLowerCase();
    return this.getPolicy().license_required_categories.some(
      (c) => c.toLowerCase() === normalized,
    );
  }
}
