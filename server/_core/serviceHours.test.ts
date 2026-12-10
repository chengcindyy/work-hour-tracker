import { describe, expect, it } from "vitest";
import { getRecordServiceHours, ServiceHoursTotals } from "./serviceHours";

describe("getRecordServiceHours", () => {
  it("uses line items for hourly records", () => {
    expect(
      getRecordServiceHours({
        serviceTypeId: null,
        hours: null,
        lineItems: [
          { serviceTypeId: 1, hours: 2.5, serviceTypeName: "Body" },
          { serviceTypeId: 2, hours: 2, serviceTypeName: "Foot" },
        ],
      })
    ).toEqual([
      { serviceTypeId: 1, name: "Body", hours: 2.5 },
      { serviceTypeId: 2, name: "Foot", hours: 2 },
    ]);
  });

  it("uses the record's own service type when there are no line items", () => {
    expect(getRecordServiceHours({ serviceTypeId: 3, hours: "2.75" })).toEqual([
      { serviceTypeId: 3, name: null, hours: 2.75 },
    ]);
  });

  it("ignores records and line items without hours", () => {
    expect(getRecordServiceHours({ serviceTypeId: 3, hours: null })).toEqual(
      []
    );
    expect(
      getRecordServiceHours({
        lineItems: [{ serviceTypeId: 1, hours: 0, serviceTypeName: "Body" }],
      })
    ).toEqual([]);
  });
});

describe("ServiceHoursTotals", () => {
  it("sums hours per service type and sorts by name", () => {
    const totals = new ServiceHoursTotals();
    totals.add([
      { serviceTypeId: 2, name: "Foot", hours: 2 },
      { serviceTypeId: 1, name: "Body", hours: 2.5 },
    ]);
    totals.add([{ serviceTypeId: 2, name: "Foot", hours: 1.5 }]);
    expect(totals.toArray()).toEqual([
      { serviceTypeId: 1, name: "Body", hours: 2.5 },
      { serviceTypeId: 2, name: "Foot", hours: 3.5 },
    ]);
  });

  it("reports unnamed service types so names can be looked up", () => {
    const totals = new ServiceHoursTotals();
    totals.add([
      { serviceTypeId: 5, name: null, hours: 1 },
      { serviceTypeId: null, name: null, hours: 2 },
    ]);
    expect(totals.unnamedIds()).toEqual([5]);
    totals.setName(5, "All");
    expect(totals.toArray()).toEqual([
      { serviceTypeId: 5, name: "All", hours: 1 },
      { serviceTypeId: null, name: null, hours: 2 },
    ]);
  });
});
