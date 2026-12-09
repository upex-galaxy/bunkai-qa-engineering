/**
 * KATA Architecture - Data Factory
 *
 * Generador centralizado de datos de prueba.
 * Regla de oro: NUNCA datos estáticos, siempre dinámicos con Faker.
 *
 * Acceso:
 *   - Desde componentes: this.data.createUser()
 *   - Import directo: import { DataFactory } from '@DataFactory'
 */

import type { TestAtc, TestCredentials, TestUser } from '@data/types';
import type { BugStandaloneCreateBody } from '@schemas/bug.types';
import type { MilestoneCreateBody } from '@schemas/milestone.types';
import type { TestPlanCreateBody } from '@schemas/project.types';

import { faker } from '@faker-js/faker';

export class DataFactory {
  // ============================================
  // HELPERS PRIVADOS
  // ============================================

  private static uniqueId(): string {
    return `${Date.now()}-${faker.string.alphanumeric(6)}`;
  }

  private static testEmail(prefix = 'test'): string {
    const id = faker.string.alphanumeric(6).toLowerCase();
    const name = faker.person.firstName().toLowerCase();
    return `${prefix}.${name}.${id}@example.com`;
  }

  private static securePassword(): string {
    return `Test${faker.string.alphanumeric(8)}!`;
  }

  // ============================================
  // GENERADORES PRINCIPALES
  // ============================================

  /**
   * Genera un usuario completo para testing
   * @param overrides - Propiedades a sobreescribir
   */
  static createUser(overrides?: Partial<TestUser>): TestUser {
    const firstName = faker.person.firstName();
    const lastName = faker.person.lastName();

    return {
      email: this.testEmail(),
      password: this.securePassword(),
      name: `${firstName} ${lastName}`,
      firstName,
      lastName,
      ...overrides,
    };
  }

  /**
   * Genera solo credenciales (email + password)
   * @param overrides - Propiedades a sobreescribir
   */
  static createCredentials(overrides?: Partial<TestCredentials>): TestCredentials {
    return {
      email: this.testEmail(),
      password: this.securePassword(),
      ...overrides,
    };
  }

  /**
   * Genera un ID único para identificar datos de test
   * Útil para cleanup y trazabilidad
   */
  static createTestId(prefix = 'test'): string {
    return `${prefix}-${this.uniqueId()}`;
  }

  // ============================================
  // PROJECT-SPECIFIC (Bunkai TMS)
  // ============================================

  /**
   * Genera datos mínimos de ATC (Atomic Test Component) para testing.
   * Solo title/description — el resto del payload (steps, assertions, AC links)
   * depende de la jerarquía project/module/user-story que se construye in-test.
   */
  static createAtc(overrides?: Partial<TestAtc>): TestAtc {
    return {
      title: `ATC ${faker.hacker.verb()} ${faker.string.alphanumeric(6)}`,
      description: faker.lorem.sentence(),
      ...overrides,
    };
  }

  static createSlug(length = 10): string {
    return faker.string.alphanumeric({ length, casing: 'lower' });
  }

  static createSentence(): string {
    return faker.lorem.sentence();
  }

  static futureDate(days: number): string {
    return new Date(Date.now() + days * 86_400_000).toISOString().slice(0, 10);
  }

  static milestoneBody(overrides: Partial<MilestoneCreateBody> = {}): MilestoneCreateBody {
    return {
      name: `qa mil ${this.createSlug(8)}`,
      target_date: this.futureDate(30),
      description: faker.lorem.sentence(),
      ...overrides,
    };
  }

  static testPlanBody(): TestPlanCreateBody {
    return { name: `qa plan ${this.createSlug(8)}` };
  }

  static bugBody(target: { projectId: string, moduleId: string }, overrides: Partial<BugStandaloneCreateBody> = {}): BugStandaloneCreateBody {
    return {
      project_id: target.projectId,
      module_id: target.moduleId,
      title: `qa bug ${this.createSlug(8)}`,
      severity: 'P3',
      description: faker.lorem.sentence(),
      steps_to_reproduce: `1. ${faker.lorem.sentence()}\n2. ${faker.lorem.sentence()}`,
      ...overrides,
    };
  }
}

export default DataFactory;
