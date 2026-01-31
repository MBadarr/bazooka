import { CanActivate, ExecutionContext, ForbiddenException, Injectable } from '@nestjs/common';

@Injectable()
export class ClientGuard implements CanActivate {
  canActivate(context: ExecutionContext): boolean {
    const req = context.switchToHttp().getRequest();
    const roles: string[] = req?.user?.roles || [];
    const allowed = Array.isArray(roles) && roles.includes('client');
    if (!allowed) {
      throw new ForbiddenException('Only clients can access this resource');
    }
    return true;
  }
}
