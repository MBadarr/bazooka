import { BadRequestException, Injectable, PipeTransform } from '@nestjs/common';

@Injectable()
export class CoerceExecutePaymentPipe implements PipeTransform {
  transform(value: any) {
    if (!value || typeof value !== 'object') return value;

    // Coerce amount
    if (value.amount !== undefined) {
      if (typeof value.amount !== 'number') {
        const raw = String(value.amount).trim();
        const normalized = raw.replace(',', '.');
        const parsed = Number(normalized);
        if (Number.isNaN(parsed)) {
          throw new BadRequestException('Invalid amount: expected a number');
        }
        value.amount = parsed;
      } else if (!Number.isFinite(value.amount)) {
        throw new BadRequestException('Invalid amount: must be a finite number');
      }
    }

    // Coerce paymentMethodId
    if (value.paymentMethodId !== undefined) {
      if (typeof value.paymentMethodId !== 'number') {
        const p = Number(String(value.paymentMethodId).trim());
        if (Number.isNaN(p)) {
          throw new BadRequestException('Invalid paymentMethodId: expected a number');
        }
        value.paymentMethodId = p;
      } else if (!Number.isFinite(value.paymentMethodId)) {
        throw new BadRequestException('Invalid paymentMethodId: must be a finite number');
      }
    }

    // Coerce enableMultipleVendors
    if (value.enableMultipleVendors !== undefined) {
      if (typeof value.enableMultipleVendors !== 'boolean') {
        const b = String(value.enableMultipleVendors).trim().toLowerCase();
        if (b === 'true' || b === '1' || b === 'yes') {
          value.enableMultipleVendors = true;
        } else if (b === 'false' || b === '0' || b === 'no') {
          value.enableMultipleVendors = false;
        } else {
          throw new BadRequestException(
            'Invalid enableMultipleVendors: expected boolean or recognizable boolean string'
          );
        }
      }
    }

    // Coerce suppliers amounts/percentages if present
    if (Array.isArray(value.suppliers)) {
      value.suppliers = value.suppliers.map((s: any, idx: number) => {
        const next: any = { ...s };
        if (next.amount !== undefined) {
          if (typeof next.amount !== 'number') {
            const raw = String(next.amount).trim();
            const normalized = raw.replace(',', '.');
            const parsed = Number(normalized);
            if (Number.isNaN(parsed)) {
              throw new BadRequestException(`Invalid suppliers[${idx}].amount: expected a number`);
            }
            next.amount = parsed;
          } else if (!Number.isFinite(next.amount)) {
            throw new BadRequestException(
              `Invalid suppliers[${idx}].amount: must be a finite number`
            );
          }
        }
        if (next.percentage !== undefined) {
          if (typeof next.percentage !== 'number') {
            const raw = String(next.percentage).trim();
            const normalized = raw.replace(',', '.');
            const parsed = Number(normalized);
            if (Number.isNaN(parsed)) {
              throw new BadRequestException(
                `Invalid suppliers[${idx}].percentage: expected a number`
              );
            }
            next.percentage = parsed;
          } else if (!Number.isFinite(next.percentage)) {
            throw new BadRequestException(
              `Invalid suppliers[${idx}].percentage: must be a finite number`
            );
          }
        }
        return next;
      });
    }

    // Coerce invoiceItems numeric fields if present
    if (Array.isArray(value.invoiceItems)) {
      value.invoiceItems = value.invoiceItems.map((it: any, idx: number) => {
        const next: any = { ...it };
        if (next.Quantity !== undefined) {
          if (typeof next.Quantity !== 'number') {
            const p = Number(String(next.Quantity).trim());
            if (Number.isNaN(p)) {
              throw new BadRequestException(
                `Invalid invoiceItems[${idx}].Quantity: expected a number`
              );
            }
            next.Quantity = p;
          }
        }
        if (next.UnitPrice !== undefined) {
          if (typeof next.UnitPrice !== 'number') {
            const raw = String(next.UnitPrice).trim();
            const normalized = raw.replace(',', '.');
            const p = Number(normalized);
            if (Number.isNaN(p)) {
              throw new BadRequestException(
                `Invalid invoiceItems[${idx}].UnitPrice: expected a number`
              );
            }
            next.UnitPrice = p;
          }
        }
        return next;
      });
    }

    // Sanitize customerCivilId: allow number or numeric string; set undefined otherwise
    if (value.customerCivilId !== undefined) {
      if (typeof value.customerCivilId === 'object') {
        value.customerCivilId = undefined;
      } else if (typeof value.customerCivilId !== 'number') {
        const s = String(value.customerCivilId).trim();
        if (s === '') {
          value.customerCivilId = undefined;
        } else if (/^\d+$/.test(s)) {
          value.customerCivilId = Number(s);
        } else {
          // keep as non-empty string
          value.customerCivilId = s;
        }
      }
    }

    return value;
  }
}
