/**
 * Partial and full refunds (#124) and subscriptions the subscriber cancels themselves (#125):
 * core's refunds (stored before the provider is asked, once per refund, partial → full), refunds
 * made at the provider (dashboard) arriving by webhook, the refund notice, and cancel / resume
 * at the end of the period.
 */
import { like } from "drizzle-orm";
import Stripe from "stripe";
import {
	afterAll,
	afterEach,
	beforeEach,
	describe,
	expect,
	it,
	vi,
} from "vitest";
import { db } from "~/core/db/connection";
import {
	applyRefund,
	handlePaymentWebhook,
	PaymentActionError,
	type PaymentInfo,
	payments,
	refundPayment,
	setPaymentProvider,
} from "~/core/payments/payments";
import { paymentsService } from "~/core/payments/payments.service";
import type { PaymentProvider } from "~/core/payments/provider";
import { payments as paymentsTable } from "~/core/payments/schema";
import { createStripeProvider } from "~/core/payments/stripe-provider";
import { handlerCalls } from "~/core/scheduler/schema";
import { createTestUser } from "./helpers";

const WEBHOOK_SECRET = "whsec_unit_refunds";
const stripe = createStripeProvider({
	secretKey: "sk_test_dummy",
	webhookSecret: WEBHOOK_SECRET,
});

let refundCount = 0;
function fakeProvider(overrides: Partial<PaymentProvider> = {}) {
	return {
		id: "stripe",
		createCheckout: vi.fn(async () => ({
			providerRef: `cs_${crypto.randomUUID()}`,
			url: "https://pay.example/checkout",
		})),
		// Real signature check and event mapping, so webhooks go through the Stripe adapter.
		verifyWebhook: (body: string, headers: Headers) =>
			stripe.verifyWebhook(body, headers),
		refund: vi.fn(async () => ({
			refundId: `re_${++refundCount}_${Date.now()}`,
		})),
		cancelSubscription: vi.fn(async () => ({
			endsAt: new Date("2027-01-31T00:00:00Z"),
		})),
		resumeSubscription: vi.fn(async () => {}),
		processingFee: vi.fn(async () => 85),
		expireCheckout: vi.fn(async () => true),
		...overrides,
	} satisfies PaymentProvider;
}

const cleanups: Array<() => void> = [];
function user() {
	const u = createTestUser();
	cleanups.push(u.cleanup);
	return u.userId;
}

async function paidPayment(
	overrides: Partial<Parameters<typeof paymentsService.insert>[0]> = {},
) {
	const payment = await paymentsService.insert({
		moduleId: "shop",
		kind: "order",
		refId: crypto.randomUUID(),
		userId: user(),
		mode: "payment",
		provider: "stripe",
		providerRef: `cs_${crypto.randomUUID()}`,
		amount: 3000,
		currency: "eur",
		lines: [{ label: "Ticket", amount: 1000, quantity: 3 }],
		expiresAt: new Date(Date.now() + 3600_000).toISOString(),
		...overrides,
	});
	const status = overrides.mode === "subscription" ? "active" : "paid";
	await paymentsService.transition(
		payment.id,
		"pending",
		{
			status,
			providerPaymentRef: `pi_${payment.id}`,
			paidAt: new Date().toISOString(),
		},
		new Date(),
	);
	return (await paymentsService.getById(payment.id)) as NonNullable<
		Awaited<ReturnType<typeof paymentsService.getById>>
	>;
}

function signed(event: Record<string, unknown>) {
	const body = JSON.stringify(event);
	return {
		body,
		headers: new Headers({
			"stripe-signature": Stripe.webhooks.generateTestHeaderString({
				payload: body,
				secret: WEBHOOK_SECRET,
			}),
		}),
	};
}

function refundEvent(
	paymentId: string,
	refund: { id: string; amount: number; metadata?: Record<string, string> },
) {
	return signed({
		id: `evt_${crypto.randomUUID()}`,
		object: "event",
		type: "refund.created",
		data: {
			object: {
				object: "refund",
				status: "succeeded",
				payment_intent: `pi_${paymentId}`,
				metadata: {},
				...refund,
			},
		},
	});
}

const callsOf = (paymentId: string) =>
	db
		.select()
		.from(handlerCalls)
		.where(like(handlerCalls.dedupeKey, `payment:${paymentId}:%`));

const refundCalls = async (paymentId: string) =>
	(await callsOf(paymentId))
		.filter((c) => c.hook === "onRefunded")
		.map((c) => ({
			owner: c.owner,
			payload: c.payload as unknown as PaymentInfo,
		}));

beforeEach(() => setPaymentProvider(fakeProvider()));
afterEach(() => setPaymentProvider(undefined));
afterAll(async () => {
	// Each test file has its own database copy: these are only this file's rows.
	await db.delete(paymentsTable);
	for (const fn of cleanups.splice(0)) fn();
});

describe("refunds", () => {
	it("refunds part, then the rest: partly refunded, then refunded, one call per refund", async () => {
		const provider = fakeProvider();
		setPaymentProvider(provider);
		const payment = await paidPayment();

		const first = await refundPayment(payment.id, {
			amount: 1000,
			data: { items: [{ itemId: "a", quantity: 1 }] },
			requestedBy: payment.userId,
		});
		expect(provider.refund).toHaveBeenCalledWith(
			expect.objectContaining({ providerPaymentRef: `pi_${payment.id}` }),
			{ amount: 1000, paymentId: payment.id, refundId: first.refundId },
		);
		let row = await paymentsService.getById(payment.id);
		expect(row).toMatchObject({
			status: "partially_refunded",
			refundedAmount: 1000,
		});
		expect(
			await payments.refundableAmount({ module: "shop" }, payment.id),
		).toBe(2000);

		// Without an amount: all that is left.
		await refundPayment(payment.id);
		row = await paymentsService.getById(payment.id);
		expect(row).toMatchObject({ status: "refunded", refundedAmount: 3000 });

		const calls = await refundCalls(payment.id);
		const shop = calls.filter((c) => c.owner === "shop");
		expect(shop.map((c) => c.payload.refund)).toEqual([
			{
				id: first.refundId,
				amount: 1000,
				full: false,
				keptFee: 0,
				data: { items: [{ itemId: "a", quantity: 1 }] },
			},
			expect.objectContaining({ amount: 2000, full: true, data: null }),
		]);
		// Core's refund notice for each.
		expect(calls.filter((c) => c.owner === "core")).toHaveLength(2);
		await expect(refundPayment(payment.id)).rejects.toBeInstanceOf(
			PaymentActionError,
		);
	});

	it("refunds everything left minus the provider's processing fee", async () => {
		const provider = fakeProvider();
		setPaymentProvider(provider);
		const payment = await paidPayment();
		await refundPayment(payment.id, { amount: 1000 });

		const { refundId } = await refundPayment(payment.id, { keepFee: true });
		expect(provider.processingFee).toHaveBeenCalledWith(
			expect.objectContaining({ providerPaymentRef: `pi_${payment.id}` }),
		);
		expect(provider.refund).toHaveBeenLastCalledWith(expect.anything(), {
			amount: 2000 - 85,
			paymentId: payment.id,
			refundId,
		});
		expect(await paymentsService.getRefund(refundId)).toMatchObject({
			amount: 1915,
			keptFee: 85,
			status: "done",
		});
		// The fee stays paid.
		expect(await paymentsService.getById(payment.id)).toMatchObject({
			status: "partially_refunded",
			refundedAmount: 2915,
		});
		const shop = (await refundCalls(payment.id)).filter(
			(c) => c.owner === "shop",
		);
		expect(shop.at(-1)?.payload.refund).toMatchObject({
			amount: 1915,
			full: false,
			keptFee: 85,
		});

		// Nothing is refunded when the fee is not less than what is left.
		await expect(
			refundPayment(payment.id, { keepFee: true }),
		).rejects.toBeInstanceOf(PaymentActionError);
		expect(provider.refund).toHaveBeenCalledTimes(2);
	});

	it("rejects amounts above what is left, other modules' payments and unpaid payments", async () => {
		const payment = await paidPayment();
		await expect(
			refundPayment(payment.id, { amount: 3001 }),
		).rejects.toBeInstanceOf(PaymentActionError);
		await expect(
			refundPayment(payment.id, { amount: 0 }),
		).rejects.toBeInstanceOf(PaymentActionError);
		await expect(
			payments.refund({ module: "events" }, payment.id, {
				requestedBy: payment.userId,
			}),
		).rejects.toBeInstanceOf(PaymentActionError);
		const pending = await paymentsService.insert({
			moduleId: "shop",
			kind: "order",
			refId: crypto.randomUUID(),
			userId: payment.userId,
			mode: "payment",
			provider: "stripe",
			amount: 500,
			currency: "eur",
			lines: [{ label: "x", amount: 500, quantity: 1 }],
		});
		await expect(refundPayment(pending.id)).rejects.toBeInstanceOf(
			PaymentActionError,
		);
		expect((await paymentsService.getById(payment.id))?.refundedAmount).toBe(0);
	});

	it("keeps nothing of a refund the provider refused", async () => {
		setPaymentProvider(
			fakeProvider({
				refund: vi.fn(async () => {
					throw new Error("card_declined");
				}),
			}),
		);
		const payment = await paidPayment();
		await expect(refundPayment(payment.id, { amount: 500 })).rejects.toThrow(
			"card_declined",
		);
		const [refund] = await paymentsService.refundsOf(payment.id);
		expect(refund.status).toBe("failed");
		expect(
			await payments.refundableAmount({ module: "shop" }, payment.id),
		).toBe(3000);
	});

	it("applies core's refund once when the provider's webhook arrives first, with the module's data", async () => {
		const payment = await paidPayment();
		let providerRefundId = "";
		setPaymentProvider(
			fakeProvider({
				refund: vi.fn(async (_p, request) => {
					providerRefundId = `re_first_${request.refundId}`;
					// The webhook overtakes the API answer.
					const event = refundEvent(payment.id, {
						id: providerRefundId,
						amount: request.amount,
						metadata: { paymentId: payment.id, refundId: request.refundId },
					});
					await handlePaymentWebhook("stripe", event.body, event.headers);
					return { refundId: providerRefundId };
				}),
			}),
		);
		await refundPayment(payment.id, {
			amount: 1000,
			data: { items: [{ itemId: "b", quantity: 1 }] },
		});
		const shop = (await refundCalls(payment.id)).filter(
			(c) => c.owner === "shop",
		);
		expect(shop).toHaveLength(1);
		expect(shop[0].payload.refund?.data).toEqual({
			items: [{ itemId: "b", quantity: 1 }],
		});
		const [refund] = await paymentsService.refundsOf(payment.id);
		expect(refund).toMatchObject({ status: "done", providerRefundId });
	});

	it("records a partial refund made at the provider (dashboard) once, without data", async () => {
		const payment = await paidPayment();
		const event = refundEvent(payment.id, {
			id: `re_dash_${payment.id}`,
			amount: 700,
		});
		for (let i = 0; i < 2; i++)
			expect(
				(await handlePaymentWebhook("stripe", event.body, event.headers))
					.status,
			).toBe(200);
		expect(await paymentsService.getById(payment.id)).toMatchObject({
			status: "partially_refunded",
			refundedAmount: 700,
		});
		const shop = (await refundCalls(payment.id)).filter(
			(c) => c.owner === "shop",
		);
		expect(shop.map((c) => c.payload.refund)).toEqual([
			expect.objectContaining({ amount: 700, full: false, data: null }),
		]);
		// The rest from the dashboard too: refunded in full.
		const rest = refundEvent(payment.id, {
			id: `re_dash2_${payment.id}`,
			amount: 2300,
		});
		await handlePaymentWebhook("stripe", rest.body, rest.headers);
		expect((await paymentsService.getById(payment.id))?.status).toBe(
			"refunded",
		);
	});

	it("ignores a refund of a payment that is not paid", async () => {
		const payment = await paymentsService.insert({
			moduleId: "shop",
			kind: "order",
			refId: crypto.randomUUID(),
			userId: user(),
			mode: "payment",
			provider: "stripe",
			amount: 500,
			currency: "eur",
			lines: [{ label: "x", amount: 500, quantity: 1 }],
		});
		const refund = await paymentsService.insertRefund(
			{ paymentId: payment.id, amount: 500, status: "requested" },
			new Date(),
		);
		expect(
			await applyRefund(payment, refund, { providerEventId: null }),
		).toEqual({ applied: false, reason: "refunded not allowed from pending" });
	});
});

describe("subscriptions canceled by the subscriber", () => {
	it("cancels at the end of the period, resumes, and refuses other people's", async () => {
		const provider = fakeProvider();
		setPaymentProvider(provider);
		const payment = await paidPayment({
			moduleId: "club",
			kind: "fee",
			mode: "subscription",
		});
		expect(payment.status).toBe("active");

		await expect(
			payments.cancelOwnSubscription({ module: "club" }, payment.id, user()),
		).rejects.toBeInstanceOf(PaymentActionError);
		await expect(
			payments.cancelOwnSubscription(
				{ module: "other" },
				payment.id,
				payment.userId,
			),
		).rejects.toBeInstanceOf(PaymentActionError);

		const { endsAt } = await payments.cancelOwnSubscription(
			{ module: "club" },
			payment.id,
			payment.userId,
		);
		expect(provider.cancelSubscription).toHaveBeenCalledWith(
			expect.objectContaining({ id: payment.id }),
			{ atPeriodEnd: true },
		);
		expect(endsAt).toBe("2027-01-31T00:00:00.000Z");
		// Still running until then; the owner sees when it ends.
		expect(
			await payments.statusForOwner(payment.id, payment.userId),
		).toMatchObject({ status: "active", cancelAt: endsAt });

		await payments.resumeOwnSubscription(
			{ module: "club" },
			payment.id,
			payment.userId,
		);
		expect(provider.resumeSubscription).toHaveBeenCalledTimes(1);
		expect((await paymentsService.getById(payment.id))?.cancelAt).toBeNull();
	});
});
