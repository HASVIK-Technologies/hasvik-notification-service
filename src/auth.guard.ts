import { CanActivate, ExecutionContext, Injectable } from '@nestjs/common';
import { validateInternalAuth } from '@hasvik-technologies/shared-services/auth/internal-auth';
@Injectable()
export class InternalAuthGuard implements CanActivate { canActivate(ctx: ExecutionContext): boolean { return validateInternalAuth(ctx, process.env.NOTIFICATION_SERVICE_TOKEN); } }
