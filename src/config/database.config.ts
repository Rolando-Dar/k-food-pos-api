import { ConfigService } from '@nestjs/config';
import { TypeOrmModuleOptions } from '@nestjs/typeorm';
import { SnakeNamingStrategy } from '../common/strategies/snake-naming.strategy';

/**
 * Builds TypeORM connection options from environment variables.
 *
 * NOTE: `synchronize: true` is convenient for development because it
 * auto-creates the schema from the entities. In PRODUCTION this MUST be
 * set to false and migrations should be used instead to avoid data loss.
 */
export const buildTypeOrmOptions = (
  config: ConfigService,
): TypeOrmModuleOptions => {
  const isProduction = config.get<string>('NODE_ENV') === 'production';

  return {
    type: 'postgres',
    host: config.get<string>('DB_HOST', 'localhost'),
    port: parseInt(config.get<string>('DB_PORT', '5432'), 10),
    username: config.get<string>('DB_USERNAME', 'postgres'),
    password: config.get<string>('DB_PASSWORD', 'postgres'),
    database: config.get<string>('DB_DATABASE', 'k_food_pos'),
    autoLoadEntities: true,
    // Dev only. In production set to false and use migrations.
    synchronize: !isProduction,
    namingStrategy: new SnakeNamingStrategy(),
    logging: false,
  };
};
