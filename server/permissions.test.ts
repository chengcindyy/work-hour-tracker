import { beforeEach, describe, expect, it, vi } from "vitest";
import type { TrpcContext } from "./_core/context";

vi.mock("./db");

import * as db from "./db";
import { appRouter } from "./routers";

const USER_ID = 1;
const OWN_SERVICE = 10;
const OTHER_SERVICE = 20;
const OWN_SHOP = 100;
const OTHER_SHOP = 200;
const WORKER_ID = 5;

function caller() {
  return appRouter.createCaller({
    user: { id: USER_ID },
    req: {},
    res: {},
  } as unknown as TrpcContext);
}

const notFound = { code: "NOT_FOUND" };

beforeEach(() => {
  vi.resetAllMocks();
  // Every service type exists, but only OWN_SERVICE belongs to the user
  vi.mocked(db.getServiceTypeById).mockImplementation(
    async id => ({ id, hourlyPay: "30.00" }) as any
  );
  vi.mocked(db.getServiceTypeByIdForUser).mockImplementation(
    async (id, userId) =>
      id === OWN_SERVICE && userId === USER_ID ? ({ id } as any) : undefined
  );
  vi.mocked(db.getShopByIdForUser).mockImplementation(async id =>
    id === OWN_SHOP
      ? ({ id, payType: "commission", shopCommissionRate: "0.4" } as any)
      : undefined
  );
});

describe("service type ownership", () => {
  it("lets users read, update and delete their own", async () => {
    const id = { serviceTypeId: OWN_SERVICE };
    expect(await caller().serviceTypes.get(id)).toMatchObject({
      id: OWN_SERVICE,
    });
    await caller().serviceTypes.update({ ...id, hourlyPay: 35 });
    vi.mocked(db.deleteServiceType).mockResolvedValue("deactivated");
    expect(await caller().serviceTypes.delete(id)).toEqual({
      success: true,
      result: "deactivated",
    });
    expect(db.updateServiceType).toHaveBeenCalledOnce();
    expect(db.deleteServiceType).toHaveBeenCalledWith(OWN_SERVICE);
  });

  it("hides and protects other users' service types", async () => {
    const id = { serviceTypeId: OTHER_SERVICE };
    expect(await caller().serviceTypes.get(id)).toBeNull();
    await expect(
      caller().serviceTypes.update({ ...id, hourlyPay: 1 })
    ).rejects.toMatchObject(notFound);
    await expect(caller().serviceTypes.delete(id)).rejects.toMatchObject(
      notFound
    );
    expect(db.updateServiceType).not.toHaveBeenCalled();
    expect(db.deleteServiceType).not.toHaveBeenCalled();
  });
});

describe("deleting shops", () => {
  const input = { shopId: OWN_SHOP, workerId: WORKER_ID };

  it("deletes shops without work records", async () => {
    vi.mocked(db.getShopById).mockResolvedValue({ id: OWN_SHOP } as any);
    vi.mocked(db.deleteShop).mockResolvedValue(true);
    expect(await caller().shops.delete(input)).toEqual({ success: true });
    expect(db.deleteShop).toHaveBeenCalledWith(OWN_SHOP, USER_ID, WORKER_ID);
  });

  it("refuses to delete shops with work records", async () => {
    vi.mocked(db.getShopById).mockResolvedValue({ id: OWN_SHOP } as any);
    vi.mocked(db.deleteShop).mockResolvedValue(false);
    await expect(caller().shops.delete(input)).rejects.toMatchObject({
      code: "CONFLICT",
    });
  });

  it("does not touch another user's shop", async () => {
    vi.mocked(db.getShopById).mockResolvedValue(undefined);
    await expect(caller().shops.delete(input)).rejects.toMatchObject(notFound);
    expect(db.deleteShop).not.toHaveBeenCalled();
  });
});

describe("creating work records", () => {
  const base = {
    workerId: WORKER_ID,
    shopId: OWN_SHOP,
    workDate: "2026-03-10",
  };

  it("checks the service types of hourly records", async () => {
    vi.mocked(db.getShopById).mockResolvedValue({ payType: "hourly" } as any);
    const lineItem = (serviceTypeId: number) => ({
      ...base,
      lineItems: [{ serviceTypeId, hours: 2 }],
    });
    await expect(
      caller().workRecords.create(lineItem(OTHER_SERVICE))
    ).rejects.toMatchObject(notFound);
    expect(db.createWorkRecord).not.toHaveBeenCalled();
    await caller().workRecords.create(lineItem(OWN_SERVICE));
    expect(db.createWorkRecord).toHaveBeenCalledOnce();
  });

  it("checks the service type of commission records", async () => {
    vi.mocked(db.getShopById).mockResolvedValue({
      payType: "commission",
      shopCommissionRate: "0.4",
    } as any);
    const input = { ...base, serviceAmount: 100 };
    await expect(
      caller().workRecords.create({ ...input, serviceTypeId: OTHER_SERVICE })
    ).rejects.toMatchObject(notFound);
    expect(db.createWorkRecord).not.toHaveBeenCalled();
    await caller().workRecords.create({ ...input, serviceTypeId: OWN_SERVICE });
    expect(db.createWorkRecord).toHaveBeenCalledOnce();
  });
});

describe("updating work records", () => {
  // Refers to a shop and service that can no longer be looked up for the user
  const saved = {
    id: 1,
    shopId: 999,
    serviceTypeId: null,
    serviceAmount: null,
    lineItems: [{ serviceTypeId: 888, hours: 2, hourlyPay: 30 }],
  };

  beforeEach(() => {
    vi.mocked(db.getWorkRecordById).mockResolvedValue(saved as any);
  });

  it("still allows editing with the saved shop and services", async () => {
    await caller().workRecords.update({
      recordId: 1,
      shopId: 999,
      lineItems: [{ serviceTypeId: 888, hours: 3 }],
    });
    expect(db.updateWorkRecord).toHaveBeenCalledOnce();
  });

  it("allows switching to the user's own shop and service", async () => {
    await caller().workRecords.update({
      recordId: 1,
      shopId: OWN_SHOP,
      lineItems: [{ serviceTypeId: OWN_SERVICE, hours: 3 }],
    });
    expect(db.updateWorkRecord).toHaveBeenCalledOnce();
  });

  it("rejects switching to another user's shop or service", async () => {
    await expect(
      caller().workRecords.update({ recordId: 1, shopId: OTHER_SHOP })
    ).rejects.toMatchObject(notFound);
    await expect(
      caller().workRecords.update({
        recordId: 1,
        lineItems: [{ serviceTypeId: OTHER_SERVICE, hours: 1 }],
      })
    ).rejects.toMatchObject(notFound);
    await expect(
      caller().workRecords.update({ recordId: 1, serviceTypeId: OTHER_SERVICE })
    ).rejects.toMatchObject(notFound);
    expect(db.updateWorkRecord).not.toHaveBeenCalled();
  });
});
