
import { NextRequest, NextResponse } from "next/server";
import { FieldValue } from "firebase-admin/firestore";
import { adminAuth, adminDb } from "@/lib/firebase-admin";

export const runtime = "nodejs";

async function verifySuperAdmin(request: NextRequest) {
  const authorization = request.headers.get("authorization");

  if (!authorization?.startsWith("Bearer ")) {
    throw new Error("UNAUTHORIZED");
  }

  const decoded = await adminAuth.verifyIdToken(
    authorization.substring(7)
  );

  if (
    !process.env.SUPER_ADMIN_UID ||
    decoded.uid !== process.env.SUPER_ADMIN_UID
  ) {
    throw new Error("FORBIDDEN");
  }

  return decoded.uid;
}

function authError(error: unknown) {
  const message = error instanceof Error ? error.message : "";

  if (message === "UNAUTHORIZED") {
    return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  }

  if (message === "FORBIDDEN") {
    return NextResponse.json({ error: "Super Admin access required." }, { status: 403 });
  }

  return null;
}

export async function GET(request: NextRequest) {
  try {
    await verifySuperAdmin(request);

    const schoolId = request.nextUrl.searchParams.get("schoolId");

   const [schoolsSnapshot, pricingSnapshot] = await Promise.all([
  adminDb.collection("schools").get(),
  adminDb.collection("platformSettings").doc("subscription").get(),
]);

const schools = schoolsSnapshot.docs
  .map((schoolDoc) => {
    const data = schoolDoc.data();

    return {
      id: schoolDoc.id,
      schoolName: data.schoolName || data.name || schoolDoc.id,
      town: data.town || "",
    };
  })
  .sort((a, b) => a.schoolName.localeCompare(b.schoolName));

    let subscription = null;

    if (schoolId) {
      const schoolRef = adminDb.collection("schools").doc(schoolId);

      const [schoolSnapshot, studentsSnapshot, subscriptionSnapshot] =
        await Promise.all([
          schoolRef.get(),
          schoolRef.collection("students").get(),
          schoolRef.collection("settings").doc("subscription").get(),
        ]);

      if (!schoolSnapshot.exists) {
        return NextResponse.json({ error: "School not found." }, { status: 404 });
      }

      subscription = {
        ...subscriptionSnapshot.data(),
        studentCount: studentsSnapshot.size,
      };
    }

    return NextResponse.json({
      schools,
      pricing: pricingSnapshot.exists ? pricingSnapshot.data() : {
        annualPricePerStudent: 500,
        termsPerYear: 4,
      },
      subscription,
    });
  } catch (error) {
    const response = authError(error);
    if (response) return response;

    console.error("Subscription fetch error:", error);
    return NextResponse.json({ error: "Unable to load subscription information." }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  try {
    const adminUid = await verifySuperAdmin(request);
    const body = await request.json();

    if (body.action === "save-pricing") {
      const price = Number(body.annualPricePerStudent);
      const terms = Number(body.termsPerYear);

      if (!Number.isFinite(price) || price < 0 || !Number.isInteger(terms) || terms < 1 || terms > 4) {
        return NextResponse.json({ error: "Enter a valid price and term count." }, { status: 400 });
      }

      await adminDb.collection("platformSettings").doc("subscription").set({
        annualPricePerStudent: price,
        termsPerYear: terms,
        updatedAt: FieldValue.serverTimestamp(),
        updatedBy: adminUid,
      }, { merge: true });

      return NextResponse.json({ success: true });
    }

    const schoolId = String(body.schoolId || "").trim();

    if (!schoolId) {
      return NextResponse.json({ error: "Select a school." }, { status: 400 });
    }

    const schoolRef = adminDb.collection("schools").doc(schoolId);
    const schoolSnapshot = await schoolRef.get();

    if (!schoolSnapshot.exists) {
      return NextResponse.json({ error: "School not found." }, { status: 404 });
    }

    const subscriptionRef = schoolRef.collection("settings").doc("subscription");

    if (body.action === "send" || body.action === "update") {
      const pricingSnapshot = await adminDb.collection("platformSettings").doc("subscription").get();
      const pricing = pricingSnapshot.data();

      if (!pricing || !Number.isFinite(Number(pricing.annualPricePerStudent))) {
        return NextResponse.json({ error: "Configure subscription pricing first." }, { status: 400 });
      }

      const studentsSnapshot = await schoolRef.collection("students").get();
      const studentCount = studentsSnapshot.size;
      const termsPerYear = Number(pricing.termsPerYear || 4);
      const annualPricePerStudent = Number(pricing.annualPricePerStudent);
      const annualFee = studentCount * annualPricePerStudent;

      await subscriptionRef.set({
        schoolId,
        studentCount,
        annualPricePerStudent,
        annualFee,
        termsPerYear,
        termFee: Math.ceil(annualFee / termsPerYear),
        paymentOption: body.paymentOption === "termly" ? "termly" : "annual",
        status: "pending",
        noticeSent: true,
        sentAt: FieldValue.serverTimestamp(),
        updatedAt: FieldValue.serverTimestamp(),
        updatedBy: adminUid,
      }, { merge: true });

      return NextResponse.json({ success: true, studentCount, annualFee });
    }

  
if (body.action === "mark-paid") {
  const amount = Number(body.amount);
  const paymentLabel = String(body.paymentLabel || "").trim();

  if (!Number.isFinite(amount) || amount <= 0 || !paymentLabel) {
    return NextResponse.json(
      { error: "Enter a valid payment amount and payment period." },
      { status: 400 }
    );
  }

  let updatedBalance = 0;

  await adminDb.runTransaction(async (transaction) => {
    const snapshot = await transaction.get(subscriptionRef);

    if (!snapshot.exists) {
      throw new Error("SUBSCRIPTION_NOT_FOUND");
    }

    const existing = snapshot.data()!;
    const payments = Array.isArray(existing.payments)
      ? existing.payments
      : [];

    const annualFee = Number(existing.annualFee || 0);
    const alreadyPaid = payments.reduce(
      (total: number, payment: { amount?: number }) =>
        total + Number(payment.amount || 0),
      0
    );

    const outstanding = Math.max(0, annualFee - alreadyPaid);

    if (amount > outstanding) {
      throw new Error("PAYMENT_EXCEEDS_BALANCE");
    }

    const newTotalPaid = alreadyPaid + amount;
    updatedBalance = Math.max(0, annualFee - newTotalPaid);

    transaction.set(
      subscriptionRef,
      {
        payments: [
          ...payments,
          {
            amount,
            paymentLabel,
            paidAt: new Date().toISOString(),
            recordedBy: adminUid,
          },
        ],
        totalPaid: newTotalPaid,
        outstandingBalance: updatedBalance,
        status: updatedBalance === 0 ? "paid" : "partially_paid",
        updatedAt: FieldValue.serverTimestamp(),
        updatedBy: adminUid,
      },
      { merge: true }
    );
  });

  return NextResponse.json({
    success: true,
    status: updatedBalance === 0 ? "paid" : "partially_paid",
    outstandingBalance: updatedBalance,
  });
}

    return NextResponse.json({ error: "Unknown subscription action." }, { status: 400 });
  } catch (error) {
    const response = authError(error);
    if (response) return response;

    if (error instanceof Error && error.message === "SUBSCRIPTION_NOT_FOUND") {
      return NextResponse.json({ error: "Send a subscription notice before recording payment." }, { status: 400 });
    }
   if (error instanceof Error && error.message === "PAYMENT_EXCEEDS_BALANCE") {
  return NextResponse.json(
    { error: "Payment exceeds the school's outstanding balance." },
    { status: 400 }
  );
}
    console.error("Subscription update error:", error);
    return NextResponse.json({ error: "Unable to update subscription." }, { status: 500 });
  }
}
