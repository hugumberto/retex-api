import { Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { TerminusModule } from '@nestjs/terminus';
import { AuthModule } from '../app/services/auth/auth.module';
import { UseCasesModule } from '../app/use-cases/use-cases.module';
import { AuthController } from './auth/auth.controller';
import { ImpersonationGuard } from './auth/guards/impersonation.guard';
import { JwtAuthGuard } from './auth/guards/jwt-auth.guard';
import { RolesGuard } from './auth/guards/roles.guard';
import { BlogCategoryController } from './blog-category/blog-category.controller';
import { BlogPostController } from './blog-post/blog-post.controller';
import { CollectionController } from './collection/collection.controller';
import { CompanyController } from './company/company.controller';
import { ContactController } from './contact/contact.controller';
import { DashboardController } from './dashboard/dashboard.controller';
import { EmailLogController } from './email-log/email-log.controller';
import { FaqController } from './faq/faq.controller';
import { TestZoneController } from './test-zone/test-zone.controller';
import { BrandController } from './brand/brand.controller';
import { VehicleController } from './vehicle/vehicle.controller';
import { WarehouseController } from './warehouse/warehouse.controller';
import { MeController } from './me/me.controller';
import { HealthController } from './health/health.controller';
import { ItemController } from './item/item.controller';
import { CollectionRequestController } from './collection-request/collection-request.controller';
import { CollectionRequestBagController } from './collection-request-bag/collection-request-bag.controller';
import { ReportController } from './report/report.controller';
import { RouteController } from './route/route.controller';
import { StorageUnitController } from './storage-unit/storage-unit.controller';
import { SystemParameterController } from './system-parameter/system-parameter.controller';
import { TriageController } from './triage/triage.controller';
import { UserController } from './user/user.controller';
import { WelcomeController } from './welcome/welcome.controller';

@Module({
  imports: [
    UseCasesModule.register(),
    TerminusModule,
    AuthModule,
  ],
  controllers: [
    WelcomeController,
    MeController,
    UserController,
    AuthController,
    HealthController,
    CollectionRequestController,
    CollectionRequestBagController,
    RouteController,
    StorageUnitController,
    CollectionController,
    CompanyController,
    SystemParameterController,
    TriageController,
    BrandController,
    VehicleController,
    WarehouseController,
    ItemController,
    BlogPostController,
    BlogCategoryController,
    TestZoneController,
    FaqController,
    ContactController,
    DashboardController,
    EmailLogController,
    ReportController,
  ],
  providers: [
    JwtAuthGuard,
    ImpersonationGuard,
    RolesGuard,
    // Secure-by-default: autentica TODAS as rotas, exceto as marcadas com @Public().
    // As roles são validadas apenas nas rotas/classes marcadas com @Roles().
    // A ordem importa — JwtAuthGuard preenche request.user antes de o RolesGuard validar as roles.
    { provide: APP_GUARD, useClass: JwtAuthGuard },
    // Entre os dois de propósito: troca request.user pelo alvo do "ver como"
    // antes de as roles serem validadas, para o RolesGuard julgar o alvo.
    { provide: APP_GUARD, useClass: ImpersonationGuard },
    { provide: APP_GUARD, useClass: RolesGuard },
  ],
})
export class ApiModule { }
