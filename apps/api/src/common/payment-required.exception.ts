import { HttpException } from '@nestjs/common';

/** 402: la cuenta existe pero no tiene el acceso pago habilitado. El front redirige según `status`. */
export class PaymentRequiredException extends HttpException {
  constructor(status: string) {
    super(
      { statusCode: 402, error: 'Payment Required', message: 'La cuenta no tiene acceso activo', status },
      402,
    );
  }
}
