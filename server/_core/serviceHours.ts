/**
 * Hours per service type, used for the "hours by service" column in stats.
 */

export type ServiceHoursEntry = {
  /** null when a legacy record has hours but no service type */
  serviceTypeId: number | null;
  /** null when the service type could not be resolved */
  name: string | null;
  hours: number;
};

type RecordLike = {
  serviceTypeId?: number | null;
  hours?: unknown;
  lineItems?: {
    serviceTypeId: number;
    hours: number;
    serviceTypeName?: string;
  }[];
};

function toNumber(value: unknown): number {
  const n = typeof value === "number" ? value : parseFloat(String(value));
  return Number.isFinite(n) ? n : 0;
}

/**
 * Hours a single work record contributes to each service type.
 * Hourly records use their line items; commission and legacy records use the
 * record's own service type and hours. Records without hours contribute nothing.
 */
export function getRecordServiceHours(record: RecordLike): ServiceHoursEntry[] {
  if (record.lineItems && record.lineItems.length > 0) {
    return record.lineItems
      .map(li => ({
        serviceTypeId: li.serviceTypeId,
        name: li.serviceTypeName ?? null,
        hours: toNumber(li.hours),
      }))
      .filter(entry => entry.hours > 0);
  }

  const hours = record.hours == null ? 0 : toNumber(record.hours);
  if (hours <= 0) return [];
  return [
    {
      serviceTypeId: record.serviceTypeId ?? null,
      name: null,
      hours,
    },
  ];
}

/** Accumulates hours by service type and returns them sorted by name. */
export class ServiceHoursTotals {
  private totals = new Map<number | null, ServiceHoursEntry>();

  add(entries: ServiceHoursEntry[]): void {
    for (const entry of entries) {
      const current = this.totals.get(entry.serviceTypeId);
      if (current) {
        current.hours += entry.hours;
        current.name = current.name ?? entry.name;
      } else {
        this.totals.set(entry.serviceTypeId, { ...entry });
      }
    }
  }

  /** Service type ids that still need a name looked up */
  unnamedIds(): number[] {
    return Array.from(this.totals.values())
      .filter(e => e.name == null && e.serviceTypeId != null)
      .map(e => e.serviceTypeId as number);
  }

  setName(serviceTypeId: number, name: string): void {
    const entry = this.totals.get(serviceTypeId);
    if (entry) entry.name = name;
  }

  toArray(): ServiceHoursEntry[] {
    return Array.from(this.totals.values()).sort((a, b) => {
      if (a.name == null) return 1;
      if (b.name == null) return -1;
      return a.name.localeCompare(b.name);
    });
  }
}
