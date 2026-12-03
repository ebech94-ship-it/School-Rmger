
import { NextRequest, NextResponse } from "next/server";
import {
  FieldValue,
  Timestamp,
} from "firebase-admin/firestore";
import { adminDb } from "@/lib/firebase-admin";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const analyticsRef = adminDb.collection("websiteAnalytics").doc("stats");
const visitorsRef = adminDb
  .collection("websiteAnalytics")
  .doc("visitors")
  .collection("sessions");

function response(data: object, status = 200) {
  return NextResponse.json(data, {
    status,
    headers: { "Cache-Control": "no-store" },
  });
}

export async function GET() {
  try {
    const schoolsSnapshot = await adminDb
      .collection("schools")
      .where("status", "==", "active")
      .get();

    const schoolCounts = await Promise.all(
      schoolsSnapshot.docs.map(async (school) => {
        const [students, teachers] = await Promise.all([
          school.ref.collection("students").count().get(),
          school.ref
            .collection("teachers")
            .where("status", "==", "active")
            .count()
            .get(),
        ]);

        return {
          students: students.data().count,
          teachers: teachers.data().count,
        };
      })
    );

    const [analytics, onlineSnapshot] = await Promise.all([
      analyticsRef.get(),
      visitorsRef
        .where(
          "lastSeenAt",
          ">",
          Timestamp.fromMillis(Date.now() - 2 * 60 * 1000)
        )
        .count()
        .get(),
    ]);

    return response({
      schools: schoolsSnapshot.size,
      students: schoolCounts.reduce((sum, item) => sum + item.students, 0),
      teachers: schoolCounts.reduce((sum, item) => sum + item.teachers, 0),
      visits: analytics.data()?.totalVisits ?? 0,
      online: onlineSnapshot.data().count,
    });
  } catch (error) {
    console.error("Public platform statistics error:", error);
    return response({ error: "Unable to load platform statistics." }, 500);
  }
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const visitorId = String(body.visitorId || "");
    const event = body.event;

    if (
      !/^[0-9a-f-]{36}$/i.test(visitorId) ||
      !["visit", "heartbeat"].includes(event)
    ) {
      return response({ error: "Invalid visitor data." }, 400);
    }

    const visitorRef = visitorsRef.doc(visitorId);

    await adminDb.runTransaction(async (transaction) => {
      const visitor = await transaction.get(visitorRef);

      transaction.set(
        visitorRef,
        {
          lastSeenAt: FieldValue.serverTimestamp(),
          ...(visitor.exists
            ? {}
            : { firstSeenAt: FieldValue.serverTimestamp() }),
        },
        { merge: true }
      );

      if (event === "visit" && !visitor.exists) {
        transaction.set(
          analyticsRef,
          { totalVisits: FieldValue.increment(1) },
          { merge: true }
        );
      }
    });

    return response({ success: true });
  } catch (error) {
    console.error("Visitor tracking error:", error);
    return response({ error: "Unable to record visit." }, 500);
  }
}
