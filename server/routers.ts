import {
  COOKIE_NAME,
  USER_PREFERENCE_CURRENCIES,
  USER_PREFERENCE_UI_LOCALES,
} from "@shared/const";
import { SUPPORTED_USER_TIME_ZONES } from "@shared/timeZones";
import { getSessionCookieOptions } from "./_core/cookies";
import { systemRouter } from "./_core/systemRouter";
import { publicProcedure, protectedProcedure, router } from "./_core/trpc";
import { z } from "zod";
import {
  getUserWorkers,
  createWorker,
  updateWorker,
  archiveWorker,
  assertWorkerBelongsToUser,
  getUserShops,
  getShopById,
  getShopByIdForUser,
  createShop,
  updateShop,
  deleteShop,
  getShopServiceTypes,
  getServiceTypeById,
  getServiceTypeByIdForUser,
  createServiceType,
  updateServiceType,
  deleteServiceType,
  getUserWorkRecords,
  getWorkRecordById,
  createWorkRecord,
  updateWorkRecord,
  deleteWorkRecord,
  getMonthlyStats,
  getYearMonthlyTotals,
  getTimelineStats,
  getStatsForDateRange,
  getNotificationSettings,
  upsertNotificationSettings,
  savePushSubscription,
  getUserPreferencesForUser,
  updateUserPreferences,
} from "./db";
import { getSettlementPeriods } from "./_core/settlementUtils";
import { ENV } from "./_core/env";
import {
  buildAppOrigin,
  cancelReminderJob,
  isQStashReminderConfigured,
  isLoopbackAppOrigin,
  publishReminderJob,
} from "./_core/reminderJobs";
import { rescheduleUserPushReminders } from "./_core/rescheduleReminders";
import { TRPCError } from "@trpc/server";

function toPublicNotificationSettings(
  settings:
    | {
        isEnabled: boolean;
        reminderTime: string;
        reminderDays: string;
        createdAt: Date;
        updatedAt: Date;
      }
    | undefined
) {
  if (!settings) return undefined;
  return {
    isEnabled: settings.isEnabled,
    reminderTime: settings.reminderTime,
    reminderDays: settings.reminderDays,
    createdAt: settings.createdAt,
    updatedAt: settings.updatedAt,
  };
}

/** Same error for missing and not owned, so ids of other accounts aren't revealed */
async function requireOwnServiceType(serviceTypeId: number, userId: number) {
  const serviceType = await getServiceTypeByIdForUser(serviceTypeId, userId);
  if (!serviceType) {
    throw new TRPCError({
      code: "NOT_FOUND",
      message: "Service type not found",
    });
  }
  return serviceType;
}

export const appRouter = router({
  system: systemRouter,
  auth: router({
    me: publicProcedure.query(opts => opts.ctx.user),
    logout: publicProcedure.mutation(({ ctx }) => {
      const cookieOptions = getSessionCookieOptions(ctx.req);
      ctx.res.clearCookie(COOKIE_NAME, { ...cookieOptions, maxAge: -1 });
      return {
        success: true,
      } as const;
    }),
  }),

  // ============ Workers (members) ============
  workers: router({
    list: protectedProcedure.query(({ ctx }) => {
      return getUserWorkers(ctx.user.id);
    }),

    create: protectedProcedure
      .input(
        z.object({
          name: z.string().min(1, "Member name is required"),
        })
      )
      .mutation(({ ctx, input }) => {
        return createWorker(ctx.user.id, input.name);
      }),

    update: protectedProcedure
      .input(
        z.object({
          workerId: z.number(),
          name: z.string().min(1).optional(),
          isActive: z.boolean().optional(),
        })
      )
      .mutation(async ({ ctx, input }) => {
        await assertWorkerBelongsToUser(input.workerId, ctx.user.id);
        const updates: { name?: string; isActive?: boolean } = {};
        if (input.name !== undefined) updates.name = input.name;
        if (input.isActive !== undefined) updates.isActive = input.isActive;
        if (Object.keys(updates).length === 0) {
          throw new TRPCError({
            code: "BAD_REQUEST",
            message: "Provide a field to update (name or isActive)",
          });
        }
        return updateWorker(ctx.user.id, input.workerId, updates);
      }),

    archive: protectedProcedure
      .input(
        z.object({
          workerId: z.number(),
        })
      )
      .mutation(async ({ ctx, input }) => {
        await assertWorkerBelongsToUser(input.workerId, ctx.user.id);
        await archiveWorker(ctx.user.id, input.workerId);
        return { success: true as const };
      }),
  }),

  // ============ Shops ============
  shops: router({
    list: protectedProcedure
      .input(z.object({ workerId: z.number() }))
      .query(async ({ ctx, input }) => {
        await assertWorkerBelongsToUser(input.workerId, ctx.user.id);
        return getUserShops(ctx.user.id, input.workerId);
      }),

    get: protectedProcedure
      .input(z.object({ shopId: z.number(), workerId: z.number() }))
      .query(async ({ ctx, input }) => {
        await assertWorkerBelongsToUser(input.workerId, ctx.user.id);
        return getShopById(input.shopId, ctx.user.id, input.workerId);
      }),

    create: protectedProcedure
      .input(
        z.object({
          workerId: z.number(),
          name: z.string().min(1, "Shop name is required"),
          description: z.string().optional(),
          payType: z.enum(["hourly", "commission"]).default("hourly"),
          shopCommissionRate: z.number().min(0).max(1).optional(),
          settlementType: z
            .enum(["fixed_dates", "month_end", "cycle"])
            .nullable()
            .optional(),
          settlementDates: z.array(z.number().min(1).max(31)).optional(),
          settlementAnchorDate: z
            .string()
            .regex(/^\d{4}-\d{2}-\d{2}$/)
            .nullable()
            .optional(),
          settlementCycleDays: z.number().min(1).max(31).nullable().optional(),
        })
      )
      .mutation(async ({ ctx, input }) => {
        await assertWorkerBelongsToUser(input.workerId, ctx.user.id);
        if (
          input.payType === "commission" &&
          (input.shopCommissionRate == null ||
            input.shopCommissionRate < 0 ||
            input.shopCommissionRate > 1)
        ) {
          throw new TRPCError({
            code: "BAD_REQUEST",
            message: "Commission pay requires a shop commission rate (0–1)",
          });
        }
        if (
          input.settlementType === "fixed_dates" &&
          (!input.settlementDates || input.settlementDates.length === 0)
        ) {
          throw new TRPCError({
            code: "BAD_REQUEST",
            message: "Fixed-date settlement requires settlement days (1–31)",
          });
        }
        if (
          input.settlementType === "cycle" &&
          (!input.settlementAnchorDate || !input.settlementCycleDays)
        ) {
          throw new TRPCError({
            code: "BAD_REQUEST",
            message:
              "Cycle settlement requires an anchor date and cycle length",
          });
        }
        const settlement =
          input.settlementType != null
            ? {
                settlementType: input.settlementType,
                settlementDates:
                  input.settlementType === "fixed_dates"
                    ? (input.settlementDates ?? null)
                    : null,
                settlementAnchorDate:
                  input.settlementType === "cycle"
                    ? (input.settlementAnchorDate ?? null)
                    : null,
                settlementCycleDays:
                  input.settlementType === "cycle"
                    ? (input.settlementCycleDays ?? null)
                    : null,
              }
            : undefined;
        return createShop(
          ctx.user.id,
          input.workerId,
          input.name,
          input.description,
          input.payType,
          input.shopCommissionRate,
          settlement
        );
      }),

    update: protectedProcedure
      .input(
        z.object({
          shopId: z.number(),
          workerId: z.number(),
          name: z.string().min(1).optional(),
          description: z.string().optional(),
          isActive: z.boolean().optional(),
          payType: z.enum(["hourly", "commission"]).optional(),
          shopCommissionRate: z.number().min(0).max(1).optional(),
          settlementType: z
            .enum(["fixed_dates", "month_end", "cycle"])
            .nullable()
            .optional(),
          settlementDates: z
            .array(z.number().min(1).max(31))
            .nullable()
            .optional(),
          settlementAnchorDate: z
            .string()
            .regex(/^\d{4}-\d{2}-\d{2}$/)
            .nullable()
            .optional(),
          settlementCycleDays: z.number().min(1).max(31).nullable().optional(),
        })
      )
      .mutation(async ({ ctx, input }) => {
        await assertWorkerBelongsToUser(input.workerId, ctx.user.id);
        const shop = await getShopById(
          input.shopId,
          ctx.user.id,
          input.workerId
        );
        if (!shop) {
          throw new TRPCError({ code: "NOT_FOUND", message: "Shop not found" });
        }
        const targetPayType =
          input.payType ?? (shop as any).payType ?? "hourly";
        if (
          targetPayType === "commission" &&
          input.shopCommissionRate == null &&
          (shop as any).shopCommissionRate == null
        ) {
          throw new TRPCError({
            code: "BAD_REQUEST",
            message: "Commission pay requires a shop commission rate (0–1)",
          });
        }
        if (
          input.settlementType === "fixed_dates" &&
          (input.settlementDates == null || input.settlementDates.length === 0)
        ) {
          throw new TRPCError({
            code: "BAD_REQUEST",
            message: "Fixed-date settlement requires settlement days (1–31)",
          });
        }
        if (
          input.settlementType === "cycle" &&
          (input.settlementAnchorDate == null ||
            input.settlementCycleDays == null)
        ) {
          throw new TRPCError({
            code: "BAD_REQUEST",
            message:
              "Cycle settlement requires an anchor date and cycle length",
          });
        }

        const updates: Parameters<typeof updateShop>[3] = {
          name: input.name,
          description: input.description,
          isActive: input.isActive,
          payType: input.payType,
          shopCommissionRate: input.shopCommissionRate,
          settlementType: input.settlementType,
          settlementDates: input.settlementDates,
          settlementAnchorDate: input.settlementAnchorDate,
          settlementCycleDays: input.settlementCycleDays,
        };
        if (input.settlementType !== undefined) {
          if (input.settlementType === null) {
            updates.settlementDates = null;
            updates.settlementAnchorDate = null;
            updates.settlementCycleDays = null;
          } else if (input.settlementType === "fixed_dates") {
            updates.settlementAnchorDate = null;
            updates.settlementCycleDays = null;
          } else if (input.settlementType === "month_end") {
            updates.settlementDates = null;
            updates.settlementAnchorDate = null;
            updates.settlementCycleDays = null;
          } else if (input.settlementType === "cycle") {
            updates.settlementDates = null;
          }
        }
        return updateShop(input.shopId, ctx.user.id, input.workerId, updates);
      }),

    delete: protectedProcedure
      .input(z.object({ shopId: z.number(), workerId: z.number() }))
      .mutation(async ({ ctx, input }) => {
        await assertWorkerBelongsToUser(input.workerId, ctx.user.id);
        const shop = await getShopById(
          input.shopId,
          ctx.user.id,
          input.workerId
        );
        if (!shop) {
          throw new TRPCError({ code: "NOT_FOUND", message: "Shop not found" });
        }

        const deleted = await deleteShop(
          input.shopId,
          ctx.user.id,
          input.workerId
        );
        if (!deleted) {
          throw new TRPCError({
            code: "CONFLICT",
            message: "Shops with work records can only be deactivated",
          });
        }
        return { success: true };
      }),
  }),

  // ============ Service types ============
  serviceTypes: router({
    listByShop: protectedProcedure
      .input(
        z.object({
          shopId: z.number(),
          workerId: z.number(),
        })
      )
      .query(async ({ ctx, input }) => {
        await assertWorkerBelongsToUser(input.workerId, ctx.user.id);
        const shop = await getShopById(
          input.shopId,
          ctx.user.id,
          input.workerId
        );
        if (!shop) {
          throw new TRPCError({ code: "NOT_FOUND", message: "Shop not found" });
        }

        return getShopServiceTypes(input.shopId, input.workerId);
      }),

    get: protectedProcedure
      .input(z.object({ serviceTypeId: z.number() }))
      .query(async ({ ctx, input }) => {
        // null rather than undefined: a query result must not be undefined
        return (
          (await getServiceTypeByIdForUser(input.serviceTypeId, ctx.user.id)) ??
          null
        );
      }),

    create: protectedProcedure
      .input(
        z.object({
          shopId: z.number(),
          workerId: z.number(),
          name: z.string().min(1, "Service type name is required"),
          hourlyPay: z.number().min(0, "Hourly pay cannot be negative"),
          description: z.string().optional(),
        })
      )
      .mutation(async ({ ctx, input }) => {
        await assertWorkerBelongsToUser(input.workerId, ctx.user.id);

        const shop = await getShopById(
          input.shopId,
          ctx.user.id,
          input.workerId
        );
        if (!shop) {
          throw new TRPCError({ code: "NOT_FOUND", message: "Shop not found" });
        }
        const payType = (shop as any).payType ?? "hourly";
        if (payType === "hourly" && input.hourlyPay <= 0) {
          throw new TRPCError({
            code: "BAD_REQUEST",
            message: "Hourly pay must be greater than 0 for hourly shops",
          });
        }

        return createServiceType(
          input.shopId,
          input.workerId,
          input.name,
          input.hourlyPay,
          input.description
        );
      }),

    update: protectedProcedure
      .input(
        z.object({
          serviceTypeId: z.number(),
          name: z.string().min(1).optional(),
          hourlyPay: z.number().min(0).optional(),
          description: z.string().optional(),
          isActive: z.boolean().optional(),
        })
      )
      .mutation(async ({ ctx, input }) => {
        await requireOwnServiceType(input.serviceTypeId, ctx.user.id);
        if (input.hourlyPay !== undefined && input.hourlyPay < 0) {
          throw new TRPCError({
            code: "BAD_REQUEST",
            message: "Hourly pay cannot be negative",
          });
        }

        return updateServiceType(input.serviceTypeId, {
          name: input.name,
          hourlyPay: input.hourlyPay,
          description: input.description,
          isActive: input.isActive,
        });
      }),

    delete: protectedProcedure
      .input(z.object({ serviceTypeId: z.number() }))
      .mutation(async ({ ctx, input }) => {
        await requireOwnServiceType(input.serviceTypeId, ctx.user.id);

        const result = await deleteServiceType(input.serviceTypeId);
        return { success: true, result };
      }),
  }),

  // ============ Work records ============
  workRecords: router({
    list: protectedProcedure
      .input(
        z.object({
          workerId: z.number().optional(),
          startDate: z
            .string()
            .regex(/^\d{4}-\d{2}-\d{2}$/)
            .optional(),
          endDate: z
            .string()
            .regex(/^\d{4}-\d{2}-\d{2}$/)
            .optional(),
        })
      )
      .query(async ({ ctx, input }) => {
        const workerId = input.workerId;
        if (workerId !== undefined) {
          await assertWorkerBelongsToUser(workerId, ctx.user.id);
        }
        return getUserWorkRecords(
          ctx.user.id,
          workerId,
          input.startDate,
          input.endDate
        );
      }),

    get: protectedProcedure
      .input(z.object({ recordId: z.number() }))
      .query(({ ctx, input }) => {
        return getWorkRecordById(input.recordId, ctx.user.id);
      }),

    create: protectedProcedure
      .input(
        z.object({
          workerId: z.number(),
          shopId: z.number(),
          serviceTypeId: z.number().optional(),
          workDate: z
            .string()
            .regex(/^\d{4}-\d{2}-\d{2}$/, "Date must be in YYYY-MM-DD format"),
          hours: z.number().min(0).optional(),
          serviceAmount: z.number().positive().optional(),
          lineItems: z
            .array(
              z.object({
                serviceTypeId: z.number(),
                hours: z.number().positive(),
              })
            )
            .min(1, "Hourly pay requires at least one line item")
            .optional(),
          cashTips: z
            .number()
            .nonnegative("Cash tips cannot be negative")
            .default(0),
          cardTips: z
            .number()
            .nonnegative("Card tips cannot be negative")
            .default(0),
          notes: z.string().optional(),
        })
      )
      .mutation(async ({ ctx, input }) => {
        await assertWorkerBelongsToUser(input.workerId, ctx.user.id);

        const shop = await getShopById(
          input.shopId,
          ctx.user.id,
          input.workerId
        );
        if (!shop) {
          throw new TRPCError({ code: "NOT_FOUND", message: "Shop not found" });
        }

        const payType = (shop as any).payType ?? "hourly";

        if (payType === "hourly") {
          if (!input.lineItems || input.lineItems.length === 0) {
            throw new TRPCError({
              code: "BAD_REQUEST",
              message: "Hourly pay requires at least one line item",
            });
          }
          for (const item of input.lineItems) {
            await requireOwnServiceType(item.serviceTypeId, ctx.user.id);
          }
          return createWorkRecord(
            ctx.user.id,
            input.workerId,
            input.shopId,
            input.workDate,
            input.cashTips,
            input.cardTips,
            input.notes,
            { mode: "hourly", lineItems: input.lineItems }
          );
        } else {
          if (input.serviceAmount == null || input.serviceAmount <= 0) {
            throw new TRPCError({
              code: "BAD_REQUEST",
              message: "Commission pay requires the service total",
            });
          }
          if (input.serviceTypeId == null) {
            throw new TRPCError({
              code: "BAD_REQUEST",
              message: "Commission pay requires a service type",
            });
          }
          await requireOwnServiceType(input.serviceTypeId, ctx.user.id);
          const rate = parseFloat((shop as any).shopCommissionRate as any);
          if (isNaN(rate) || rate < 0 || rate > 1) {
            throw new TRPCError({
              code: "BAD_REQUEST",
              message: "Shop commission rate is invalid",
            });
          }
          return createWorkRecord(
            ctx.user.id,
            input.workerId,
            input.shopId,
            input.workDate,
            input.cashTips,
            input.cardTips,
            input.notes,
            {
              mode: "commission",
              serviceTypeId: input.serviceTypeId,
              serviceAmount: input.serviceAmount,
              shopCommissionRate: rate,
              hours:
                input.hours != null && input.hours >= 0
                  ? input.hours
                  : undefined,
            }
          );
        }
      }),

    update: protectedProcedure
      .input(
        z.object({
          recordId: z.number(),
          workerId: z.number().optional(),
          shopId: z.number().optional(),
          serviceTypeId: z.number().optional(),
          workDate: z
            .string()
            .regex(/^\d{4}-\d{2}-\d{2}$/, "Date must be in YYYY-MM-DD format")
            .optional(),
          hours: z.number().positive().optional(),
          serviceAmount: z.number().positive().optional(),
          lineItems: z
            .array(
              z.object({
                serviceTypeId: z.number(),
                hours: z.number().positive(),
              })
            )
            .min(1)
            .optional(),
          cashTips: z.number().nonnegative().optional(),
          cardTips: z.number().nonnegative().optional(),
          notes: z.string().optional(),
        })
      )
      .mutation(async ({ ctx, input }) => {
        const record = await getWorkRecordById(input.recordId, ctx.user.id);
        if (!record) {
          throw new TRPCError({
            code: "NOT_FOUND",
            message: "Work record not found",
          });
        }

        if (input.workerId !== undefined) {
          await assertWorkerBelongsToUser(input.workerId, ctx.user.id);
        }

        // Only check what changes: the form resends the record's saved shop and
        // services, which must stay editable even if they were deleted since
        if (input.shopId !== undefined && input.shopId !== record.shopId) {
          const shop = await getShopByIdForUser(input.shopId, ctx.user.id);
          if (!shop) {
            throw new TRPCError({
              code: "NOT_FOUND",
              message: "Shop not found",
            });
          }
        }
        const savedServiceTypeIds = new Set([
          record.serviceTypeId,
          ...(record.lineItems ?? []).map(li => li.serviceTypeId),
        ]);
        const inputServiceTypeIds = [
          ...(input.serviceTypeId !== undefined ? [input.serviceTypeId] : []),
          ...(input.lineItems ?? []).map(li => li.serviceTypeId),
        ];
        for (const id of inputServiceTypeIds) {
          if (!savedServiceTypeIds.has(id)) {
            await requireOwnServiceType(id, ctx.user.id);
          }
        }

        const updates: Parameters<typeof updateWorkRecord>[2] = {
          workerId: input.workerId,
          shopId: input.shopId,
          serviceTypeId: input.serviceTypeId,
          workDate: input.workDate,
          hours: input.hours,
          serviceAmount: input.serviceAmount,
          lineItems: input.lineItems,
          cashTips: input.cashTips,
          cardTips: input.cardTips,
          notes: input.notes,
        };

        const isCommissionRecord =
          record.serviceAmount != null &&
          parseFloat(record.serviceAmount as any) > 0;

        if (input.serviceAmount != null) {
          const shopId = input.shopId ?? record.shopId;
          const shop = await getShopByIdForUser(shopId, ctx.user.id);
          if (!shop)
            throw new TRPCError({
              code: "NOT_FOUND",
              message: "Shop not found",
            });
          const rate = parseFloat((shop as any).shopCommissionRate as any);
          if (isNaN(rate) || rate < 0 || rate > 1) {
            throw new TRPCError({
              code: "BAD_REQUEST",
              message: "Shop commission rate is invalid",
            });
          }
          updates.shopCommissionRate = rate;
        } else if (
          input.lineItems != null &&
          input.lineItems.length > 0 &&
          !isCommissionRecord
        ) {
          for (const item of input.lineItems) {
            const st = await getServiceTypeById(item.serviceTypeId);
            if (!st)
              throw new TRPCError({
                code: "NOT_FOUND",
                message: `Service type ${item.serviceTypeId} not found`,
              });
          }
        } else if (
          input.hours != null &&
          !isCommissionRecord &&
          !input.lineItems
        ) {
          let hourlyPay = input.serviceTypeId
            ? parseFloat(
                (await getServiceTypeById(input.serviceTypeId))
                  ?.hourlyPay as any
              )
            : parseFloat(record.hourlyPay as any);
          if (isNaN(hourlyPay)) hourlyPay = 0;
          updates.hourlyPay = hourlyPay;
        }

        return updateWorkRecord(input.recordId, ctx.user.id, updates);
      }),

    delete: protectedProcedure
      .input(z.object({ recordId: z.number() }))
      .mutation(async ({ ctx, input }) => {
        const record = await getWorkRecordById(input.recordId, ctx.user.id);
        if (!record) {
          throw new TRPCError({
            code: "NOT_FOUND",
            message: "Work record not found",
          });
        }

        await deleteWorkRecord(input.recordId, ctx.user.id);
        return { success: true };
      }),
  }),

  // ============ Stats ============
  stats: router({
    monthlyStats: protectedProcedure
      .input(
        z.object({
          workerId: z.number().optional(),
          year: z.number(),
          month: z.number().min(1).max(12),
          shopIds: z.array(z.number()).optional(),
        })
      )
      .query(({ ctx, input }) => {
        return getMonthlyStats(
          ctx.user.id,
          input.year,
          input.month,
          input.workerId,
          input.shopIds
        );
      }),

    yearMonthly: protectedProcedure
      .input(
        z.object({
          workerId: z.number().optional(),
          year: z.number(),
          shopIds: z.array(z.number()).optional(),
        })
      )
      .query(({ ctx, input }) => {
        return getYearMonthlyTotals(
          ctx.user.id,
          input.year,
          input.workerId,
          input.shopIds
        );
      }),

    timeline: protectedProcedure
      .input(
        z.object({
          workerId: z.number().optional(),
          period: z.enum(["week", "month", "year"]),
          anchorDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
          shopIds: z.array(z.number()).optional(),
        })
      )
      .query(async ({ ctx, input }) => {
        const prefs = await getUserPreferencesForUser(ctx.user.id);
        return getTimelineStats(
          ctx.user.id,
          input.period,
          input.anchorDate,
          input.workerId,
          input.shopIds,
          prefs.timeZone
        );
      }),

    settlementPeriods: protectedProcedure
      .input(
        z.object({
          shopId: z.number(),
          workerId: z.number(),
          year: z.number(),
        })
      )
      .query(async ({ ctx, input }) => {
        await assertWorkerBelongsToUser(input.workerId, ctx.user.id);
        const shop = await getShopById(
          input.shopId,
          ctx.user.id,
          input.workerId
        );
        if (!shop) {
          throw new TRPCError({ code: "NOT_FOUND", message: "Shop not found" });
        }
        const config = {
          settlementType: (shop as any).settlementType ?? null,
          settlementDates: (shop as any).settlementDates ?? null,
          settlementAnchorDate: (shop as any).settlementAnchorDate ?? null,
          settlementCycleDays:
            (shop as any).settlementCycleDays != null
              ? Number((shop as any).settlementCycleDays)
              : null,
        };
        const periods = getSettlementPeriods(config, input.year);
        const formatLocalDate = (d: Date) => {
          const y = d.getFullYear();
          const m = String(d.getMonth() + 1).padStart(2, "0");
          const day = String(d.getDate()).padStart(2, "0");
          return `${y}-${m}-${day}`;
        };
        return periods.map(p => ({
          startDate: formatLocalDate(p.startDate),
          endDate: formatLocalDate(p.endDate),
          label: p.label,
        }));
      }),

    byDateRange: protectedProcedure
      .input(
        z.object({
          workerId: z.number().optional(),
          startDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
          endDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
          shopIds: z.array(z.number()).optional(),
        })
      )
      .query(({ ctx, input }) => {
        if (input.startDate > input.endDate) {
          throw new TRPCError({
            code: "BAD_REQUEST",
            message: "Start date cannot be after end date",
          });
        }
        return getStatsForDateRange(
          ctx.user.id,
          input.startDate,
          input.endDate,
          input.workerId,
          input.shopIds
        );
      }),
  }),

  // ============ Account preferences (language, time zone, currency) ============
  userPreferences: router({
    get: protectedProcedure.query(({ ctx }) => {
      return getUserPreferencesForUser(ctx.user.id);
    }),

    update: protectedProcedure
      .input(
        z
          .object({
            uiLocale: z.enum(USER_PREFERENCE_UI_LOCALES).optional(),
            currencyCode: z.enum(USER_PREFERENCE_CURRENCIES).optional(),
            timeZone: z.enum(SUPPORTED_USER_TIME_ZONES).optional(),
            defaultWorkerId: z.number().nullable().optional(),
          })
          .refine(
            d =>
              d.uiLocale !== undefined ||
              d.currencyCode !== undefined ||
              d.timeZone !== undefined ||
              d.defaultWorkerId !== undefined,
            {
              message:
                "Provide at least one of uiLocale, currencyCode, timeZone, or defaultWorkerId",
            }
          )
      )
      .mutation(async ({ ctx, input }) => {
        if (input.defaultWorkerId != null) {
          await assertWorkerBelongsToUser(input.defaultWorkerId, ctx.user.id);
        }
        const previous = await getUserPreferencesForUser(ctx.user.id);
        const result = await updateUserPreferences(ctx.user.id, input);
        if (
          input.timeZone !== undefined &&
          input.timeZone !== previous.timeZone
        ) {
          await rescheduleUserPushReminders(ctx.user.id, ctx.req);
        }
        return result;
      }),
  }),

  // ============ Notification settings ============
  notifications: router({
    getSettings: protectedProcedure.query(({ ctx }) => {
      return getNotificationSettings(ctx.user.id).then(
        toPublicNotificationSettings
      );
    }),

    getVapidPublicKey: protectedProcedure.query(() => {
      return { publicKey: ENV.vapidPublicKey || null };
    }),

    savePushSubscription: protectedProcedure
      .input(
        z.object({
          endpoint: z.string().url(),
          keys: z.object({
            p256dh: z.string(),
            auth: z.string(),
          }),
        })
      )
      .mutation(({ ctx, input }) => {
        return savePushSubscription(ctx.user.id, input);
      }),

    updateSettings: protectedProcedure
      .input(
        z.object({
          isEnabled: z.boolean(),
          reminderTime: z
            .string()
            .regex(/^\d{2}:\d{2}$/, "Time must be in HH:mm format"),
          reminderDays: z.array(z.number().min(0).max(6)),
        })
      )
      .mutation(async ({ ctx, input }) => {
        const appOrigin = buildAppOrigin({
          protocol: ctx.req.protocol,
          host: ctx.req.get("host"),
        });
        const existing = await getNotificationSettings(ctx.user.id);
        const prefs = await getUserPreferencesForUser(ctx.user.id);
        const shouldUseQStash =
          isQStashReminderConfigured() &&
          !isLoopbackAppOrigin(appOrigin) &&
          Boolean(ENV.vapidPublicKey && ENV.vapidPrivateKey) &&
          input.isEnabled &&
          input.reminderDays.length > 0;

        let nextSchedule: {
          messageId: string;
          scheduleToken: string;
        } | null = null;

        try {
          if (shouldUseQStash) {
            nextSchedule = await publishReminderJob({
              appOrigin,
              userId: ctx.user.id,
              reminderTime: input.reminderTime,
              reminderDays: input.reminderDays,
              timeZone: prefs.timeZone,
            });
          }

          const saved = await upsertNotificationSettings(
            ctx.user.id,
            input.isEnabled,
            input.reminderTime,
            input.reminderDays,
            {
              reminderJobId: nextSchedule?.messageId ?? null,
              reminderScheduleToken: nextSchedule?.scheduleToken ?? null,
            }
          );

          if (
            existing?.reminderJobId &&
            existing.reminderJobId !== nextSchedule?.messageId
          ) {
            try {
              await cancelReminderJob(existing.reminderJobId);
            } catch (cancelError) {
              console.warn(
                "[Push] Failed to cancel previous reminder job",
                cancelError
              );
            }
          }

          return toPublicNotificationSettings(saved);
        } catch (error) {
          if (nextSchedule?.messageId) {
            try {
              await cancelReminderJob(nextSchedule.messageId);
            } catch (cancelError) {
              console.warn(
                "[Push] Failed to roll back reminder job",
                cancelError
              );
            }
          }
          throw error;
        }
      }),
  }),
});

export type AppRouter = typeof appRouter;
