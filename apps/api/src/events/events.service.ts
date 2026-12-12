import { BeforeApplicationShutdown, Injectable } from '@nestjs/common';
import { filter, Observable, Subject } from 'rxjs';

export type PortalEventType =
  | 'account.activated'
  | 'account.status_changed'
  | 'payment.succeeded'
  | 'payment.failed'
  | 'execution.created'
  | 'automation.updated'
  | 'ticket.updated'
  | 'whatsapp.updated'
  | 'organization.created';

export interface PortalEvent {
  /** Organización afectada. Los admins ven todo. */
  orgId: string;
  type: PortalEventType;
  data: Record<string, unknown>;
}

/** Bus en memoria para un proceso. Con más de una instancia de la API, cambiar por Redis pub/sub. */
@Injectable()
export class EventsService implements BeforeApplicationShutdown {
  private readonly bus = new Subject<PortalEvent>();

  publish(event: PortalEvent) {
    this.bus.next(event);
  }

  forOrg(orgId: string): Observable<PortalEvent> {
    return this.bus.pipe(filter((e) => e.orgId === orgId));
  }

  forAdmin(): Observable<PortalEvent> {
    return this.bus.asObservable();
  }

  /** Cierra los streams abiertos para que el apagado no quede esperando conexiones SSE. */
  beforeApplicationShutdown() {
    this.bus.complete();
  }
}
