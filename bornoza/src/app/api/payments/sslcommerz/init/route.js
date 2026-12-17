import { assertCourseObjectId } from "@/lib/courseHelpers";
import { hasStudentPremiumAccess } from "@/lib/courseUtils";
import { AppError } from "@/lib/errors";
import { handleRouteError, ok, requireStudent } from "@/lib/routeAuth";
import {
  buildPublicOrigin,
  generateSslCommerzTranId,
  getSslCommerzConfig,
  initiateSslCommerzSession,
  resolveCourseCheckoutAmount,
} from "@/lib/sslcommerz";
import Course from "@/models/Course";
import CoursePurchase from "@/models/CoursePurchase";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 30;

async function initCourseSslCommerzPayment({ userDoc, courseId, cusPhone = "", origin = "" }) {
  const oid = assertCourseObjectId(courseId, "courseId");
  const course = await Course.findOne({ _id: oid, isPublished: true }).lean();
  if (!course) {
    throw new AppError(404, "COURSE_NOT_FOUND", "Published course not found.");
  }
  if (!course.isPremium) {
    throw new AppError(400, "COURSE_IS_FREE", "This course is free and does not require payment.");
  }

  const alreadyHasGlobal = hasStudentPremiumAccess(userDoc);
  const existingPaid = await CoursePurchase.exists({
    userId: userDoc.firebaseUid,
    courseId: oid,
    status: "paid",
  });
  if (alreadyHasGlobal || existingPaid) {
    throw new AppError(409, "ALREADY_PURCHASED", "You already have full access to this premium course.");
  }

  const config = getSslCommerzConfig();
  if (!config.configured) {
    throw new AppError(
      503,
      "PAYMENT_GATEWAY_NOT_CONFIGURED",
      "SSLCOMMERZ payment gateway is not configured on the server. Set SSLCOMMERZ_STORE_ID and SSLCOMMERZ_STORE_PASSWORD."
    );
  }
  if (!origin) {
    throw new AppError(500, "ORIGIN_UNAVAILABLE", "Server callback URL could not be resolved.");
  }

  const amount = resolveCourseCheckoutAmount(course, config.defaultPrice);
  const currency = config.currency;
  const tranId = generateSslCommerzTranId(String(course._id));
  const cleanPhone = String(cusPhone || "").replace(/[^0-9+]/g, "").slice(0, 20) || "01700000000";

  const purchase = await CoursePurchase.create({
    userId: userDoc.firebaseUid,
    userObjectId: userDoc._id,
    courseId: course._id,
    courseTitle: course.title,
    tranId,
    gateway: "sslcommerz",
    status: "pending",
    amount,
    currency,
  });

  const callbackBase = `${origin}/api/payments/sslcommerz/callback`;
  const successUrl = `${callbackBase}?outcome=success&tran_id=${encodeURIComponent(tranId)}`;
  const failUrl = `${callbackBase}?outcome=fail&tran_id=${encodeURIComponent(tranId)}`;
  const cancelUrl = `${callbackBase}?outcome=cancel&tran_id=${encodeURIComponent(tranId)}`;
  const ipnUrl = `${origin}/api/payments/sslcommerz/ipn`;

  try {
    const session = await initiateSslCommerzSession({
      config,
      payload: {
        store_id: config.storeId,
        store_passwd: config.storePassword,
        total_amount: amount.toFixed(2),
        currency,
        tran_id: tranId,
        success_url: successUrl,
        fail_url: failUrl,
        cancel_url: cancelUrl,
        ipn_url: ipnUrl,
        shipping_method: "NO",
        num_of_item: "1",
        product_name: String(course.title || "Premium English Course").slice(0, 100),
        product_category: String(course.category || "Education").slice(0, 50),
        product_profile: "non-physical-goods",
        cus_name: String(userDoc.name || "Student").slice(0, 50),
        cus_email: String(userDoc.email || "student@englishai.app").slice(0, 50),
        cus_add1: "Dhaka",
        cus_city: "Dhaka",
        cus_postcode: "1200",
        cus_country: "Bangladesh",
        cus_phone: cleanPhone,
        value_a: String(course._id),
        value_b: userDoc.firebaseUid,
      },
    });

    await CoursePurchase.updateOne(
      { _id: purchase._id },
      { $set: { sessionKey: session.sessionKey, gatewayUrl: session.gatewayUrl } }
    );

    return {
      purchaseId: String(purchase._id),
      tranId,
      courseId: String(course._id),
      courseTitle: course.title,
      amount,
      currency,
      gatewayUrl: session.gatewayUrl,
      isSandbox: config.isSandbox,
    };
  } catch (err) {
    await CoursePurchase.updateOne(
      { _id: purchase._id },
      {
        $set: {
          status: "failed",
          failureReason: String(err?.message || "Gateway init failed").slice(0, 350),
        },
      }
    );
    throw new AppError(502, "PAYMENT_INIT_FAILED", err?.message || "Unable to initiate SSLCOMMERZ payment.");
  }
}

export async function POST(req, context) {
  try {
    const auth = await requireStudent(req, { limit: 20 });
    if (auth.error) return auth.error;
    const { user } = { ...(context || {}), user: auth.user, decoded: auth.decoded };
    const body = await req.json().catch(() => ({}));
    const origin = buildPublicOrigin(req);
    const data = await initCourseSslCommerzPayment({
      userDoc: user,
      courseId: body?.courseId,
      cusPhone: body?.cusPhone || "",
      origin,
    });
    return ok(data, 201);
  } catch (error) {
    return handleRouteError("POST /api/payments/sslcommerz/init ERROR:", error, "Request failed.");
  }
}
