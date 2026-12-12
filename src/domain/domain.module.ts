import { DynamicModule, ForwardReference, Type } from '@nestjs/common';
import { IAddressRepository } from './address/address.repository';
import { IBlogCategoryRepository } from './blog-post/blog-category.repository';
import { IBlogPostRepository } from './blog-post/blog-post.repository';
import { IBrandRepository } from './brand/brand.repository';
import { IVehicleRepository } from './vehicle/vehicle.repository';
import { IWarehouseOutboundRepository } from './warehouse/warehouse.repository';
import { ITriageStationRepository } from './triage-station/triage-station.repository';
import {
  ICompanyMemberRepository,
  ICompanyProfileRepository,
  ICompanyRepository,
} from './company/company.repository';
import { IEmailLogRepository } from './email-log/email-log.repository';
import { IFaqCategoryRepository } from './faq/faq-category.repository';
import { IFaqItemRepository } from './faq/faq-item.repository';
import { IUnitOfWork } from './interfaces/unit-of-work.interface';
import { IItemRepository } from './item/item.repository';
import { IReportRunRepository } from './report/report-run.repository';
import { ICollectionRequestRepository } from './collection-request/collection-request.repository';
import { ICollectionRequestBagRepository } from './collection-request-bag/collection-request-bag.repository';
import { IRouteRepository } from './route/route.repository';
import { IStorageUnitRepository } from './storage-unit/storage-unit.repository';
import { ISystemParameterRepository } from './system-parameter/system-parameter.repository';
import { ITestZoneRepository } from './test-zone/test-zone.repository';
import { DOMAIN_TOKENS } from './tokens';
import { IRefreshTokenRepository } from './user/refresh-token.repository';
import { IUserRoleRepository } from './user/user-role.repository';
import { IUserRepository } from './user/user.repository';

export interface DomainModuleOptions {
  userRepository: Type<IUserRepository>;
  addressRepository: Type<IAddressRepository>;
  testZoneRepository: Type<ITestZoneRepository>;
  brandRepository: Type<IBrandRepository>;
  vehicleRepository: Type<IVehicleRepository>;
  warehouseOutboundRepository: Type<IWarehouseOutboundRepository>;
  triageStationRepository: Type<ITriageStationRepository>;
  itemRepository: Type<IItemRepository>;
  collectionRequestRepository: Type<ICollectionRequestRepository>;
  routeRepository: Type<IRouteRepository>;
  storageUnitRepository: Type<IStorageUnitRepository>;
  collectionRequestBagRepository: Type<ICollectionRequestBagRepository>;
  systemParameterRepository: Type<ISystemParameterRepository>;
  userRoleRepository: Type<IUserRoleRepository>;
  refreshTokenRepository: Type<IRefreshTokenRepository>;
  blogPostRepository: Type<IBlogPostRepository>;
  blogCategoryRepository: Type<IBlogCategoryRepository>;
  faqCategoryRepository: Type<IFaqCategoryRepository>;
  faqItemRepository: Type<IFaqItemRepository>;
  emailLogRepository: Type<IEmailLogRepository>;
  companyRepository: Type<ICompanyRepository>;
  companyProfileRepository: Type<ICompanyProfileRepository>;
  companyMemberRepository: Type<ICompanyMemberRepository>;
  reportRunRepository: Type<IReportRunRepository>;
  unitOfWork: Type<IUnitOfWork>;
  imports?: Array<
    Type<any> | DynamicModule | Promise<DynamicModule> | ForwardReference
  >;
}

export class DomainModule {
  static register(options: DomainModuleOptions): DynamicModule {
    return {
      module: DomainModule,
      global: true,
      imports: options.imports || [],
      providers: [
        {
          provide: DOMAIN_TOKENS.USER_REPOSITORY,
          useClass: options.userRepository,
        },
        {
          provide: DOMAIN_TOKENS.ADDRESS_REPOSITORY,
          useClass: options.addressRepository,
        },
        {
          provide: DOMAIN_TOKENS.TEST_ZONE_REPOSITORY,
          useClass: options.testZoneRepository,
        },
        {
          provide: DOMAIN_TOKENS.BRAND_REPOSITORY,
          useClass: options.brandRepository,
        },
        {
          provide: DOMAIN_TOKENS.VEHICLE_REPOSITORY,
          useClass: options.vehicleRepository,
        },
        {
          provide: DOMAIN_TOKENS.WAREHOUSE_OUTBOUND_REPOSITORY,
          useClass: options.warehouseOutboundRepository,
        },
        {
          provide: DOMAIN_TOKENS.TRIAGE_STATION_REPOSITORY,
          useClass: options.triageStationRepository,
        },
        {
          provide: DOMAIN_TOKENS.ITEM_REPOSITORY,
          useClass: options.itemRepository,
        },
        {
          provide: DOMAIN_TOKENS.COLLECTION_REQUEST_REPOSITORY,
          useClass: options.collectionRequestRepository,
        },
        {
          provide: DOMAIN_TOKENS.ROUTE_REPOSITORY,
          useClass: options.routeRepository,
        },
        {
          provide: DOMAIN_TOKENS.STORAGE_UNIT_REPOSITORY,
          useClass: options.storageUnitRepository,
        },
        {
          provide: DOMAIN_TOKENS.COLLECTION_REQUEST_BAG_REPOSITORY,
          useClass: options.collectionRequestBagRepository,
        },
        {
          provide: DOMAIN_TOKENS.SYSTEM_PARAMETER_REPOSITORY,
          useClass: options.systemParameterRepository,
        },
        {
          provide: DOMAIN_TOKENS.USER_ROLE_REPOSITORY,
          useClass: options.userRoleRepository,
        },
        {
          provide: DOMAIN_TOKENS.REFRESH_TOKEN_REPOSITORY,
          useClass: options.refreshTokenRepository,
        },
        {
          provide: DOMAIN_TOKENS.BLOG_POST_REPOSITORY,
          useClass: options.blogPostRepository,
        },
        {
          provide: DOMAIN_TOKENS.BLOG_CATEGORY_REPOSITORY,
          useClass: options.blogCategoryRepository,
        },
        {
          provide: DOMAIN_TOKENS.FAQ_CATEGORY_REPOSITORY,
          useClass: options.faqCategoryRepository,
        },
        {
          provide: DOMAIN_TOKENS.FAQ_ITEM_REPOSITORY,
          useClass: options.faqItemRepository,
        },
        {
          provide: DOMAIN_TOKENS.EMAIL_LOG_REPOSITORY,
          useClass: options.emailLogRepository,
        },
        {
          provide: DOMAIN_TOKENS.COMPANY_REPOSITORY,
          useClass: options.companyRepository,
        },
        {
          provide: DOMAIN_TOKENS.COMPANY_PROFILE_REPOSITORY,
          useClass: options.companyProfileRepository,
        },
        {
          provide: DOMAIN_TOKENS.COMPANY_MEMBER_REPOSITORY,
          useClass: options.companyMemberRepository,
        },
        {
          provide: DOMAIN_TOKENS.REPORT_RUN_REPOSITORY,
          useClass: options.reportRunRepository,
        },
        {
          provide: DOMAIN_TOKENS.UNIT_OF_WORK,
          useClass: options.unitOfWork,
        },
      ],
      exports: [
        {
          provide: DOMAIN_TOKENS.USER_REPOSITORY,
          useClass: options.userRepository,
        },
        {
          provide: DOMAIN_TOKENS.ADDRESS_REPOSITORY,
          useClass: options.addressRepository,
        },
        {
          provide: DOMAIN_TOKENS.TEST_ZONE_REPOSITORY,
          useClass: options.testZoneRepository,
        },
        {
          provide: DOMAIN_TOKENS.BRAND_REPOSITORY,
          useClass: options.brandRepository,
        },
        {
          provide: DOMAIN_TOKENS.VEHICLE_REPOSITORY,
          useClass: options.vehicleRepository,
        },
        {
          provide: DOMAIN_TOKENS.WAREHOUSE_OUTBOUND_REPOSITORY,
          useClass: options.warehouseOutboundRepository,
        },
        {
          provide: DOMAIN_TOKENS.TRIAGE_STATION_REPOSITORY,
          useClass: options.triageStationRepository,
        },
        {
          provide: DOMAIN_TOKENS.ITEM_REPOSITORY,
          useClass: options.itemRepository,
        },
        {
          provide: DOMAIN_TOKENS.COLLECTION_REQUEST_REPOSITORY,
          useClass: options.collectionRequestRepository,
        },
        {
          provide: DOMAIN_TOKENS.ROUTE_REPOSITORY,
          useClass: options.routeRepository,
        },
        {
          provide: DOMAIN_TOKENS.STORAGE_UNIT_REPOSITORY,
          useClass: options.storageUnitRepository,
        },
        {
          provide: DOMAIN_TOKENS.COLLECTION_REQUEST_BAG_REPOSITORY,
          useClass: options.collectionRequestBagRepository,
        },
        {
          provide: DOMAIN_TOKENS.SYSTEM_PARAMETER_REPOSITORY,
          useClass: options.systemParameterRepository,
        },
        {
          provide: DOMAIN_TOKENS.USER_ROLE_REPOSITORY,
          useClass: options.userRoleRepository,
        },
        {
          provide: DOMAIN_TOKENS.REFRESH_TOKEN_REPOSITORY,
          useClass: options.refreshTokenRepository,
        },
        {
          provide: DOMAIN_TOKENS.BLOG_POST_REPOSITORY,
          useClass: options.blogPostRepository,
        },
        {
          provide: DOMAIN_TOKENS.BLOG_CATEGORY_REPOSITORY,
          useClass: options.blogCategoryRepository,
        },
        {
          provide: DOMAIN_TOKENS.FAQ_CATEGORY_REPOSITORY,
          useClass: options.faqCategoryRepository,
        },
        {
          provide: DOMAIN_TOKENS.FAQ_ITEM_REPOSITORY,
          useClass: options.faqItemRepository,
        },
        {
          provide: DOMAIN_TOKENS.EMAIL_LOG_REPOSITORY,
          useClass: options.emailLogRepository,
        },
        {
          provide: DOMAIN_TOKENS.COMPANY_REPOSITORY,
          useClass: options.companyRepository,
        },
        {
          provide: DOMAIN_TOKENS.COMPANY_PROFILE_REPOSITORY,
          useClass: options.companyProfileRepository,
        },
        {
          provide: DOMAIN_TOKENS.COMPANY_MEMBER_REPOSITORY,
          useClass: options.companyMemberRepository,
        },
        {
          provide: DOMAIN_TOKENS.REPORT_RUN_REPOSITORY,
          useClass: options.reportRunRepository,
        },
        {
          provide: DOMAIN_TOKENS.UNIT_OF_WORK,
          useClass: options.unitOfWork,
        },
      ],
    };
  }
}
