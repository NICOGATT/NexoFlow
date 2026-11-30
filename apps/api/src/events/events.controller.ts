import { Controller, ForbiddenException, MessageEvent, Sse } from '@nestjs/common';
import { SkipThrottle } from '@nestjs/throttler';
import { interval, map, merge, Observable, startWith } from 'rxjs';
import { CurrentUser } from '../auth/auth.decorators.js';
import type { AuthUser } from '../auth/auth.types.js';
import { EventsService } from './events.service.js';

@Controller('events')
@SkipThrottle()
export class EventsController {
  constructor(private readonly events: EventsService) {}

  /**
   * Stream de eventos del usuario: un cliente solo recibe los de su organización.
   * El guard corre una vez, al abrir; el navegador reabre el stream al recargar y ahí se vuelve a validar.
   */
  @Sse('stream')
  stream(@CurrentUser() user: AuthUser): Observable<MessageEvent> {
    let source: Observable<{ type: string; data: unknown }>;
    if (user.role === 'ADMIN') {
      source = this.events.forAdmin().pipe(map((e) => ({ type: e.type, data: { ...e.data, orgId: e.orgId } })));
    } else if (user.organizationId) {
      source = this.events.forOrg(user.organizationId).pipe(map((e) => ({ type: e.type, data: e.data })));
    } else {
      throw new ForbiddenException();
    }

    const keepAlive = interval(25_000).pipe(map(() => ({ type: 'ping', data: {} })));
    return merge(source, keepAlive).pipe(
      startWith({ type: 'ready', data: {} }),
      map((e): MessageEvent => ({ type: e.type, data: e.data as object })),
    );
  }
}
