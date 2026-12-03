
"use client";

import { useEffect, useState } from "react";
import { onAuthStateChanged } from "firebase/auth";
import {
  collection,
  doc,
  getDoc,
  onSnapshot,
  query,
  where,
} from "firebase/firestore";
import { auth, db } from "@/lib/firebase";

type Subscription = {
  studentCount?: number;
  annualFee?: number;
  termFee?: number;
  termsPerYear?: number;
  paymentOption?: "annual" | "termly";
  totalPaid?: number;
  outstandingBalance?: number;
  status?: "pending" | "partially_paid" | "paid";
  noticeSent?: boolean;
};

export default function Home() {
  const [schoolId, setSchoolId] = useState("");
  const [counts, setCounts] = useState({
    students: 0,
    teachers: 0,
    classes: 0,
    subjects: 0,
  });
 const [academicYear, setAcademicYear] = useState("");


const [subscription, setSubscription] = useState<Subscription | null>(null);
  const [loading, setLoading] = useState(true);

  // Get the logged-in user's school
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (user) => {
      if (!user) {
        setSchoolId("");
        setLoading(false);
        return;
      }

      try {
        const userSnap = await getDoc(doc(db, "users", user.uid));

        if (userSnap.exists()) {
          setSchoolId(userSnap.data().schoolId || "");
        } else {
          setLoading(false);
        }
      } catch (error) {
        console.error("Error loading school profile:", error);
        setLoading(false);
      }
    });

    return () => unsubscribe();
  }, []);

  // Live dashboard updates
  useEffect(() => {
    if (!schoolId) return;


    const schoolRef = (name: string) =>
      collection(db, "schools", schoolId, name);

    const unsubscribers = [
      onSnapshot(schoolRef("students"), (snapshot) => {
        setCounts((prev) => ({
          ...prev,
          students: snapshot.size,
        }));
      }),

      onSnapshot(schoolRef("teachers"), (snapshot) => {
        setCounts((prev) => ({
          ...prev,
          teachers: snapshot.size,
        }));
      }),

      onSnapshot(schoolRef("classes"), (snapshot) => {
        setCounts((prev) => ({
          ...prev,
          classes: snapshot.size,
        }));
      }),

      onSnapshot(schoolRef("subjects"), (snapshot) => {
        setCounts((prev) => ({
          ...prev,
          subjects: snapshot.size,
        }));
        setLoading(false);
      }),

      onSnapshot(
        query(
          schoolRef("academicYears"),
          where("isActive", "==", true)
        ),
        (snapshot) => {
          if (!snapshot.empty) {
            setAcademicYear(
              snapshot.docs[0].data().name || "Active academic year"
            );
          } else {
            setAcademicYear("");
          }
              }
      ),

      onSnapshot(
        doc(db, "schools", schoolId, "settings", "subscription"),
        (snapshot) => {
          setSubscription(snapshot.exists() ? snapshot.data() : null);
        }
      ),
    ];

    return () => unsubscribers.forEach((unsubscribe) => unsubscribe());
  }, [schoolId]);

  const cards = [
    {
      label: "Total Students",
      value: counts.students,
      note: "Registered students",
      icon: "♙",
    },
    {
      label: "Teachers",
      value: counts.teachers,
      note: "Registered teachers",
      icon: "♧",
    },
    {
      label: "Classes",
      value: counts.classes,
      note: "Configured classes",
      icon: "▦",
    },
    {
      label: "Subjects",
      value: counts.subjects,
      note: "Configured subjects",
      icon: "▤",
    },
  ];

  return (
    <div className="mx-auto max-w-[1500px]">
      <div className="mb-7 flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[#152440] sm:text-3xl">
            School overview
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Welcome back. Here&apos;s what&apos;s happening in your school.
          </p>
        </div>

        <a
          href="/dashboard/students"
          className="rounded-xl bg-blue-600 px-5 py-3 text-center text-sm font-semibold text-white shadow-lg shadow-blue-600/20 transition hover:bg-blue-700"
        >
          + Add new student
        </a>
      </div>

      <div className="mb-7 grid grid-cols-2 gap-3 xl:grid-cols-4">
        {cards.map((item) => (
          <div
            key={item.label}
            className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm sm:p-5"
          >
            <div className="flex items-center justify-between">
              <p className="text-xs font-medium text-slate-500 sm:text-sm">
                {item.label}
              </p>
              <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-blue-50 text-lg text-blue-600">
                {item.icon}
              </span>
            </div>
            <p className="mt-4 text-2xl font-bold tracking-tight text-[#152440] sm:text-3xl">
              {loading ? "—" : item.value}
            </p>
            <p className="mt-1 text-[11px] text-slate-400 sm:text-xs">
              {item.note}
            </p>
          </div>
        ))}
      </div>

{subscription?.noticeSent && (
<section className="mb-7 rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm sm:p-6">
  <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
    <div>
      <h3 className="font-bold text-[#152440]">
        School Subscription
      </h3>
      <p className="mt-1 text-xs text-slate-500">
        Your school&apos;s annual subscription and payment status
      </p>
    </div>

    <span className={`w-fit rounded-full px-3 py-1.5 text-xs font-semibold ${
      subscription?.status === "paid"
        ? "bg-blue-50 text-blue-700"
        : subscription?.status === "partially_paid"
        ? "bg-amber-50 text-amber-700"
        : "bg-red-50 text-red-700"
    }`}>
      {subscription
        ? String(subscription.status || "pending").replace("_", " ")
        : "Awaiting notice"}
    </span>
  </div>


{subscription?.noticeSent && (
  <section className="relative mb-7 overflow-hidden rounded-2xl border border-amber-400/40 bg-gradient-to-br from-[#101827] via-[#172944] to-[#080d18] p-4 shadow-xl shadow-slate-900/15 sm:p-5">
    {/* Gold accent */}
    <div className="absolute left-0 top-0 h-full w-1 bg-gradient-to-b from-amber-300 via-yellow-500 to-amber-700" />
    <div className="pointer-events-none absolute -right-16 -top-20 h-48 w-48 rounded-full bg-blue-400/10 blur-3xl" />

    <div className="relative">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-[10px] font-bold uppercase tracking-[0.22em] text-amber-300">
            ScholarFlow · Platform Subscription
          </p>
          <h3 className="mt-1 text-lg font-bold text-white">
            School Subscription
          </h3>
        </div>

        <span
          className={`rounded-lg border px-4 py-2 text-xs font-extrabold uppercase tracking-wider shadow-lg ${
            subscription.status === "paid"
              ? "border-blue-300/40 bg-blue-500/20 text-blue-200 shadow-blue-500/10"
              : subscription.status === "partially_paid"
              ? "border-amber-300/50 bg-amber-400/20 text-amber-200 shadow-amber-500/10"
              : "border-red-400/50 bg-red-500/20 text-red-200 shadow-red-500/10"
          }`}
        >
          {String(subscription.status || "pending").replace("_", " ")}
        </span>
      </div>

      <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4">
        {[
          {
            label: "Registered students",
            value: String(subscription.studentCount ?? 0),
          },
          {
            label: "Annual subscription",
            value: `${Number(subscription.annualFee || 0).toLocaleString()} FCFA`,
          },
          {
            label: "Per-term amount",
            value: `${Number(subscription.termFee || 0).toLocaleString()} FCFA`,
          },
          {
            label: "Amount paid",
            value: `${Number(subscription.totalPaid || 0).toLocaleString()} FCFA`,
          },
        ].map((item) => (
          <div
            key={item.label}
            className="rounded-xl border border-white/10 bg-white/[0.06] px-3 py-3"
          >
            <p className="text-[10px] font-medium text-slate-400">
              {item.label}
            </p>
            <p className="mt-1 text-base font-bold text-white sm:text-lg">
              {item.value}
            </p>
          </div>
        ))}
      </div>

      <div className="mt-3 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-300/25 bg-black/20 px-4 py-3">
        <div>
          <p className="text-[10px] font-bold uppercase tracking-wider text-amber-300">
            Outstanding balance
          </p>
          <p className="mt-1 text-2xl font-extrabold tracking-tight text-white">
            {Number(
              subscription.outstandingBalance ??
              Math.max(
                0,
                Number(subscription.annualFee || 0) -
                  Number(subscription.totalPaid || 0)
              )
            ).toLocaleString()}{" "}
            <span className="text-sm font-semibold text-amber-200">FCFA</span>
          </p>
        </div>

        <div className="text-left sm:text-right">
          <p className="text-[10px] text-slate-400">Payment plan</p>
          <p className="mt-1 text-sm font-semibold text-white">
            {subscription.paymentOption === "annual"
              ? "Full annual payment"
              : "Term-by-term payment"}
          </p>
        </div>
      </div>

      <p className="mt-3 text-[10px] text-slate-400">
        Payment records are updated by the ScholarFlow platform administrator.
      </p>
    </div>
  </section>
)}

</section>
)}
      <div className="mb-7 grid gap-5 xl:grid-cols-[1.6fr_1fr]">
        <section className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm sm:p-6">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="font-bold text-[#152440]">Academic session</h3>
              <p className="mt-1 text-xs text-slate-500">
                Current school calendar
              </p>
            </div>
            <span className={`rounded-full px-3 py-1.5 text-xs font-semibold ${
              academicYear
                ? "bg-green-50 text-green-700"
                : "bg-slate-100 text-slate-500"
            }`}>
              {academicYear ? "Active" : "Not configured"}
            </span>
          </div>

          <div className="mt-6 rounded-xl bg-[#f4f7fc] p-4 sm:p-5">
            <p className="text-xs font-medium text-slate-500">
              Academic year
            </p>
            <p className="mt-1 text-xl font-bold text-[#152440]">
              {academicYear || "Not configured"}
            </p>
            <p className="mt-2 text-sm text-slate-500">
              {academicYear
                ? "Your active academic year is currently in use."
                : "Set up the academic year and terms in Academic Calendar."}
            </p>
            <a
              href="/dashboard/academic-calendar"
              className="mt-4 inline-block text-sm font-semibold text-blue-600 hover:text-blue-700"
            >
              Manage academic calendar →
            </a>
          </div>
        </section>

        <section className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm sm:p-6">
          <h3 className="font-bold text-[#152440]">Quick actions</h3>
          <p className="mt-1 text-xs text-slate-500">
            Common administrative tasks
          </p>

          <div className="mt-5 space-y-2">
            {[
              ["＋", "Register a student", "/dashboard/students"],
              ["♧", "Manage teachers", "/dashboard/teachers"],
              ["▦", "Manage classes", "/dashboard/classes"],
              ["⚙", "Academic settings", "/dashboard/settings"],
            ].map(([icon, label, href]) => (
              <a
                key={label}
                href={href}
                className="flex w-full items-center gap-3 rounded-xl border border-slate-100 p-3 text-sm font-medium transition hover:border-blue-200 hover:bg-blue-50"
              >
                <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-slate-100 text-blue-700">
                  {icon}
                </span>
                {label}
                <span className="ml-auto text-slate-400">→</span>
              </a>
            ))}
          </div>
        </section>
      </div>

      <section className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm sm:p-6">
        <div className="flex flex-col justify-between gap-2 sm:flex-row sm:items-center">
          <div>
            <h3 className="font-bold text-[#152440]">
              Class performance overview
            </h3>
            <p className="mt-1 text-xs text-slate-500">
              Results will appear here when marks are entered and processed.
            </p>
          </div>
          <a
            href="/dashboard/results"
            className="text-left text-xs font-semibold text-blue-600 sm:text-right"
          >
            View all results →
          </a>
        </div>

        <div className="py-12 text-center">
          <p className="text-sm font-medium text-slate-600">
            No results available yet
          </p>
          <p className="mt-1 text-xs text-slate-400">
            Class performance summaries will be calculated from recorded marks.
          </p>
        </div>
      </section>

      <footer className="py-7 text-center text-xs text-slate-400">
        ScholarFlow · School Results Management
      </footer>
    </div>
  );
}
