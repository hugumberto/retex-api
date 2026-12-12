import { DynamicModule } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { APP_FILTER } from '@nestjs/core';
import { I18nModule } from 'nestjs-i18n';
import { I18nExceptionFilter } from './api/filters/i18n-exception.filter';
import { LoggerModule } from 'nestjs-pino/LoggerModule';
import { ApiModule } from './api/api.module';
import { SchedulerModule } from './app/services/scheduler/scheduler.module';
import { SeedModule } from './app/services/seed/seed.module';
import { ServicesModule } from './app/services/services.module';
import { UseCasesModule } from './app/use-cases/use-cases.module';
import { getConfigValidation } from './config/config.schema';
import { getI18nConfig } from './config/i18n.config';
import { getLoggerConfig } from './config/logger.config';
import { DomainModule } from './domain/domain.module';
import { TypeORMUnitOfWork } from './infrastructure/data/typeorm/abstraction/unit-of-work';
import { AddressRepository } from './infrastructure/data/typeorm/address/address.repository';
import { BlogCategoryRepository } from './infrastructure/data/typeorm/blog-post/blog-category.repository';
import { BlogPostRepository } from './infrastructure/data/typeorm/blog-post/blog-post.repository';
import { FaqCategoryRepository } from './infrastructure/data/typeorm/faq/faq-category.repository';
import { FaqItemRepository } from './infrastructure/data/typeorm/faq/faq-item.repository';
import { BrandRepository } from './infrastructure/data/typeorm/brand/brand.repository';
import { VehicleRepository } from './infrastructure/data/typeorm/vehicle/vehicle.repository';
import { WarehouseOutboundRepository } from './infrastructure/data/typeorm/warehouse/warehouse-outbound.repository';
import { TriageStationRepository } from './infrastructure/data/typeorm/triage-station/triage-station.repository';
import {
  CompanyMemberRepository,
  CompanyProfileRepository,
  CompanyRepository,
} from './infrastructure/data/typeorm/company/company.repository';
import { EmailLogRepository } from './infrastructure/data/typeorm/email-log/email-log.repository';
import { ItemRepository } from './infrastructure/data/typeorm/item/item.repository';
import { ReportRunRepository } from './infrastructure/data/typeorm/report/report-run.repository';
import { CollectionRequestRepository } from './infrastructure/data/typeorm/collection-request/collection-request.repository';
import { CollectionRequestBagRepository } from './infrastructure/data/typeorm/collection-request-bag/collection-request-bag.repository';
import { RouteRepository } from './infrastructure/data/typeorm/route/route.repository';
import { StorageUnitRepository } from './infrastructure/data/typeorm/storage-unit/storage-unit.repository';
import { SystemParameterRepository } from './infrastructure/data/typeorm/system-parameter/system-parameter.repository';
import { TestZoneRepository } from './infrastructure/data/typeorm/test-zone/test-zone.repository';
import { AppTypeORMModule } from './infrastructure/data/typeorm/typeorm.module';
import { UserRoleRepository } from './infrastructure/data/typeorm/user-role/user-role.repository';
import { RefreshTokenRepository } from './infrastructure/data/typeorm/user/refresh-token.repository';
import { UserRepository } from './infrastructure/data/typeorm/user/user.repository';
import { EmailModule } from './infrastructure/services/email/email.module';
import { EmailService } from './infrastructure/services/email/email.service';
import { GeocodingService } from './infrastructure/services/geocoding/geocoding.service';
import { AnthropicReportModelClient } from './infrastructure/services/report-model/anthropic-report-model.client';
import { LocalStorageModule } from './infrastructure/services/local-storage/local-storage.module';
import { LocalStorageService } from './infrastructure/services/local-storage/local-storage.service';
import { SanitizationService } from './infrastructure/services/sanitization/sanitization.service';

export class AppModule {
  static register(): DynamicModule {
    const imports = [
      ConfigModule.forRoot({
        validate: getConfigValidation,
        ignoreEnvVars: process.env.NODE_ENV === 'development',
      }),
      I18nModule.forRoot(getI18nConfig()),
      UseCasesModule.register(),
      DomainModule.register({
        userRepository: UserRepository,
        addressRepository: AddressRepository,
        testZoneRepository: TestZoneRepository,
        brandRepository: BrandRepository,
        vehicleRepository: VehicleRepository,
        warehouseOutboundRepository: WarehouseOutboundRepository,
        triageStationRepository: TriageStationRepository,
        itemRepository: ItemRepository,
        collectionRequestRepository: CollectionRequestRepository,
        routeRepository: RouteRepository,
        storageUnitRepository: StorageUnitRepository,
        collectionRequestBagRepository: CollectionRequestBagRepository,
        systemParameterRepository: SystemParameterRepository,
        userRoleRepository: UserRoleRepository,
        refreshTokenRepository: RefreshTokenRepository,
        blogPostRepository: BlogPostRepository,
        blogCategoryRepository: BlogCategoryRepository,
        faqCategoryRepository: FaqCategoryRepository,
        faqItemRepository: FaqItemRepository,
        emailLogRepository: EmailLogRepository,
        companyRepository: CompanyRepository,
        companyProfileRepository: CompanyProfileRepository,
        companyMemberRepository: CompanyMemberRepository,
        reportRunRepository: ReportRunRepository,
        unitOfWork: TypeORMUnitOfWork,
        imports: [AppTypeORMModule],
      }),
      ServicesModule.register({
        sanitizationService: SanitizationService,
        localStorageService: LocalStorageService,
        emailService: EmailService,
        geocodingService: GeocodingService,
        reportModelClient: AnthropicReportModelClient,
        imports: [LocalStorageModule, EmailModule],
      }),
      ApiModule,
    ];

    if (process.env.NODE_ENV !== 'test') {
      imports.push(SeedModule);
      imports.push(SchedulerModule);
    }

    if (process.env.NODE_ENV !== 'test') {
      imports.push(
        LoggerModule.forRootAsync({
          imports: [ConfigModule],
          inject: [ConfigService],
          useFactory: (configService: ConfigService) => {
            return getLoggerConfig(configService);
          },
        }),
      );
    }

    return {
      module: AppModule,
      imports: imports,
      providers: [
        // Traduz as chaves lançadas pelos use-cases para o idioma do pedido.
        // Registado aqui (e não no main.ts) para valer também nos testes e2e,
        // que constroem a app a partir deste módulo.
        { provide: APP_FILTER, useClass: I18nExceptionFilter },
      ],
    };
  }
}
