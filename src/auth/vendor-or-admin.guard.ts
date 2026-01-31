import { CanActivate, ExecutionContext, ForbiddenException, Injectable } from '@nestjs/common';

@Injectable()
export class VendorOrAdminGuard implements CanActivate {
  canActivate(context: ExecutionContext): boolean {
    const req = context.switchToHttp().getRequest();
    const roles: string[] = req?.user?.roles || [];
    const allowed =
      Array.isArray(roles) &&
      (roles.includes('vendor') || roles.includes('admin') || roles.includes('sub_admin'));
    if (!allowed) {
      throw new ForbiddenException('Forbidden: requires vendor, admin, or sub_admin role');
    }
    return true;
  }
}
