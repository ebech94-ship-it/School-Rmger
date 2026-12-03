
"use client";

import { useEffect, useState } from "react";
import { onAuthStateChanged } from "firebase/auth";
import { auth } from "@/lib/firebase";

type School = {
  id: string;
  schoolName: string;
  town: string;
};

type Payment = {
  amount: number;
  paymentLabel: string;
  paidAt: string;
};

type Subscription = {
  studentCount?: number;
  annualPricePerStudent?: number;
  annualFee?: number;
  termsPerYear?: number;
  termFee?: number;
  paymentOption?: "annual" | "termly";
  status?: string;
  noticeSent?: boolean;
  payments?: Payment[];
};

const money = (amount: number) =>
  new Intl.NumberFormat("en-US").format(amount) + " FCFA";

export default function SubscriptionPage() {
  const [access, setAccess] = useState("checking");
  const [schools, setSchools] = useState<School[]>([]);
  const [schoolId, setSchoolId] = useState("");
  const [subscription, setSubscription] = useState<Subscription | null>(null);
  const [annualPrice, setAnnualPrice] = useState("500");
  const [terms, setTerms] = useState("4");
  const [paymentOption, setPaymentOption] = useState("termly");
  const [paymentLabel, setPaymentLabel] = useState("Term 1");
  const [paymentAmount, setPaymentAmount] = useState("");
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  async function apiRequest(method: "GET" | "POST", body?: object) {
    const user = auth.currentUser;
    if (!user) throw new Error("Please sign in again.");

    const token = await user.getIdToken();

    const response = await fetch(
      method === "GET"
        ? `/api/super-admin/subscriptions${schoolId ? `?schoolId=${schoolId}` : ""}`
        : "/api/super-admin/subscriptions",
      {
        method,
        headers: {
          Authorization: `Bearer ${token}`,
          ...(body ? { "Content-Type": "application/json" } : {}),
        },
        ...(body ? { body: JSON.stringify(body) } : {}),
      }
    );

    const data = await response.json();

    if (!response.ok) {
      throw new Error(data.error || "Request failed.");
    }

    return data;
  }

  async function loadData(selectedId = schoolId) {
    const user = auth.currentUser;
    if (!user) return;

    const token = await user.getIdToken();

    const response = await fetch(
      `/api/super-admin/subscriptions${selectedId ? `?schoolId=${selectedId}` : ""}`,
      { headers: { Authorization: `Bearer ${token}` } }
    );

    const data = await response.json();
    if (!response.ok) throw new Error(data.error || "Unable to load data.");

    setSchools(data.schools || []);
    setAnnualPrice(String(data.pricing?.annualPricePerStudent ?? 500));
    setTerms(String(data.pricing?.termsPerYear ?? 4));
    setSubscription(data.subscription || null);
  }

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (user) => {
      if (!user) {
        setAccess("denied");
        return;
      }

      try {
        const token = await user.getIdToken();
        const response = await fetch("/api/super-admin/check", {
          method: "POST",
          headers: { Authorization: `Bearer ${token}` },
        });
        const data = await response.json();

        if (!response.ok || data.authorized !== true) {
          setAccess("denied");
          return;
        }

        setAccess("allowed");

        const adminToken = await user.getIdToken();
        const schoolsResponse = await fetch("/api/super-admin/subscriptions", {
          headers: { Authorization: `Bearer ${adminToken}` },
        });
        const schoolsData = await schoolsResponse.json();

        if (!schoolsResponse.ok) {
          throw new Error(schoolsData.error || "Unable to load schools.");
        }

        setSchools(schoolsData.schools || []);
        setAnnualPrice(String(schoolsData.pricing?.annualPricePerStudent ?? 500));
        setTerms(String(schoolsData.pricing?.termsPerYear ?? 4));
      } catch (err) {
        setError(err instanceof Error ? err.message : "Unable to load page.");
        setAccess("denied");
      }
    });

    return () => unsubscribe();
  }, []);

  async function handleSchoolChange(id: string) {
    setSchoolId(id);
    setSubscription(null);
    setMessage("");
    setError("");

    try {
      const user = auth.currentUser;
      if (!user) return;

      const token = await user.getIdToken();
      const response = await fetch(
        `/api/super-admin/subscriptions?schoolId=${id}`,
        { headers: { Authorization: `Bearer ${token}` } }
      );
      const data = await response.json();

      if (!response.ok) throw new Error(data.error || "Unable to load school.");

      setSubscription(data.subscription || null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to load school.");
    }
  }

  async function performAction(body: object) {
    setLoading(true);
    setError("");
    setMessage("");

    try {
      await apiRequest("POST", body);
      await loadData(schoolId);
      setMessage("Subscription information updated successfully.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Action failed.");
    } finally {
      setLoading(false);
    }
  }

  const studentCount = subscription?.studentCount ?? 0;

const annualFee = subscription?.noticeSent
  ? subscription.annualFee ?? 0
  : studentCount * Number(annualPrice);

const termFee = subscription?.noticeSent
  ? subscription.termFee ?? 0
  : Math.ceil(annualFee / Number(terms));
  
  const paid = (subscription?.payments || []).reduce(
    (total, payment) => total + payment.amount,
    0
  );

  if (access === "checking") {
    return <main className="p-10 text-center">Verifying Super Admin access...</main>;
  }

  if (access === "denied") {
    return <main className="p-10 text-center text-red-700">Access denied. {error}</main>;
  }

  return (
    <main className="min-h-screen bg-slate-100 px-4 py-8 sm:px-8">
      <div className="mx-auto max-w-5xl space-y-6">
        <header>
          <p className="text-sm font-bold uppercase tracking-wide text-blue-700">
            GodSpeed Technologies
          </p>
          <h1 className="mt-1 text-3xl font-bold text-slate-900">
            Subscription Management
          </h1>
          <p className="mt-2 text-sm text-slate-500">
            Manage school subscription pricing, notices and external payments.
          </p>
        </header>

        <section className="rounded-2xl border bg-white p-5 shadow-sm">
          <h2 className="text-lg font-bold text-slate-900">Platform pricing</h2>
          <p className="mt-1 text-sm text-slate-500">
            Set the annual subscription price for each registered student.
          </p>

          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            <label className="text-sm font-semibold text-slate-700">
              Annual price per student (FCFA)
              <input
                type="number"
                min="0"
                value={annualPrice}
                onChange={(e) => setAnnualPrice(e.target.value)}
                className="mt-2 w-full rounded-lg border p-3"
              />
            </label>

            <label className="text-sm font-semibold text-slate-700">
              Terms per academic year
              <select
                value={terms}
                onChange={(e) => setTerms(e.target.value)}
                className="mt-2 w-full rounded-lg border p-3"
              >
                {[1, 2, 3, 4].map((number) => (
                  <option key={number} value={number}>{number}</option>
                ))}
              </select>
            </label>
          </div>

          <button
            disabled={loading}
            onClick={() =>
              performAction({
                action: "save-pricing",
                annualPricePerStudent: Number(annualPrice),
                termsPerYear: Number(terms),
              })
            }
            className="mt-4 rounded-lg bg-blue-800 px-5 py-3 text-sm font-bold text-white disabled:opacity-50"
          >
            Save Platform Pricing
          </button>
        </section>

        <section className="rounded-2xl border bg-white p-5 shadow-sm">
          <h2 className="text-lg font-bold text-slate-900">Select a school</h2>

          <select
            value={schoolId}
            onChange={(e) => handleSchoolChange(e.target.value)}
            className="mt-3 w-full rounded-lg border p-3"
          >
            <option value="">Choose a registered school</option>
            {schools.map((school) => (
              <option key={school.id} value={school.id}>
                {school.schoolName} {school.town ? `— ${school.town}` : ""}
              </option>
            ))}
          </select>
        </section>

        {schoolId && (
          <>
            <section className="rounded-2xl border bg-white p-5 shadow-sm">
              <h2 className="text-lg font-bold text-slate-900">
                School subscription
              </h2>

              <div className="mt-4 grid gap-3 sm:grid-cols-3">
                <div className="rounded-xl bg-slate-50 p-4">
                  <p className="text-xs text-slate-500">Registered students</p>
                  <p className="mt-1 text-2xl font-bold">{studentCount}</p>
                </div>
                <div className="rounded-xl bg-slate-50 p-4">
                  <p className="text-xs text-slate-500">Annual subscription</p>
                  <p className="mt-1 text-xl font-bold">{money(annualFee)}</p>
                </div>
                <div className="rounded-xl bg-slate-50 p-4">
                  <p className="text-xs text-slate-500">Per term</p>
                  <p className="mt-1 text-xl font-bold">{money(termFee)}</p>
                </div>
              </div>

              <label className="mt-5 block text-sm font-semibold text-slate-700">
                School payment option
                <select
                  value={paymentOption}
                  onChange={(e) => setPaymentOption(e.target.value)}
                  className="mt-2 w-full rounded-lg border p-3"
                >
                  <option value="termly">Pay term by term</option>
                  <option value="annual">Pay full annual subscription</option>
                </select>
              </label>

              <div className="mt-4 flex flex-wrap gap-3">
                <button
                  disabled={loading}
                  onClick={() =>
                    performAction({
                      action: subscription?.noticeSent ? "update" : "send",
                      schoolId,
                      paymentOption,
                    })
                  }
                  className="rounded-lg bg-blue-800 px-5 py-3 text-sm font-bold text-white disabled:opacity-50"
                >
                  {subscription?.noticeSent ? "Update Subscription" : "Send Subscription"}
                </button>
              </div>

              {subscription?.noticeSent && (
                <div className="mt-5 rounded-xl border border-blue-200 bg-blue-50 p-4 text-sm text-blue-900">
                  <p className="font-bold">Subscription notice sent to this school</p>
                  <p className="mt-1">
                    Payment option: {subscription.paymentOption === "annual" ? "Full annual" : "Per term"}
                  </p>
                  <p>
                    Status: {subscription.status || "Pending"}
                  </p>
                  <p>
                    Recorded payments: {money(paid)}
                  </p>
                  <p>
                    Outstanding balance: {money(Math.max(0, annualFee - paid))}
                  </p>
                </div>
              )}
            </section>

            {subscription?.noticeSent && (
              <section className="rounded-2xl border bg-white p-5 shadow-sm">
                <h2 className="text-lg font-bold text-slate-900">
                  Record external payment
                </h2>
                <p className="mt-1 text-sm text-slate-500">
                  Record a payment after the school has paid outside the platform.
                </p>

                <div className="mt-4 grid gap-4 sm:grid-cols-2">
                  <label className="text-sm font-semibold text-slate-700">
                    Payment period
                    <select
                      value={paymentLabel}
                      onChange={(e) => {
                        setPaymentLabel(e.target.value);
                        setPaymentAmount(
                          e.target.value === "Full year"
                            ? String(annualFee)
                            : String(termFee)
                        );
                      }}
                      className="mt-2 w-full rounded-lg border p-3"
                    >
                      <option>Term 1</option>
                      <option>Term 2</option>
                      <option>Term 3</option>
                      <option>Term 4</option>
                      <option>Full year</option>
                    </select>
                  </label>

                  <label className="text-sm font-semibold text-slate-700">
                    Amount received (FCFA)
                    <input
                      type="number"
                      min="1"
                      value={paymentAmount}
                      onChange={(e) => setPaymentAmount(e.target.value)}
                      placeholder="Enter amount received"
                      className="mt-2 w-full rounded-lg border p-3"
                    />
                  </label>
                </div>

                <button
                  disabled={loading}
                  onClick={() =>
                    performAction({
                      action: "mark-paid",
                      schoolId,
                      paymentLabel,
                      amount: Number(paymentAmount),
                    })
                  }
                  className="mt-4 rounded-lg bg-blue-800 px-5 py-3 text-sm font-bold text-white disabled:opacity-50"
                >
                  Record Payment as Paid
                </button>

                {(subscription.payments || []).length > 0 && (
                  <div className="mt-5">
                    <h3 className="font-bold text-slate-800">Payment history</h3>
                    <div className="mt-3 space-y-2">
                      {subscription.payments!.map((payment, index) => (
                        <div key={index} className="flex justify-between rounded-lg bg-slate-50 p-3 text-sm">
                          <span>{payment.paymentLabel}</span>
                          <strong>{money(payment.amount)}</strong>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </section>
            )}
          </>
        )}

        {message && (
          <p className="rounded-lg bg-green-50 p-3 text-sm text-green-800">{message}</p>
        )}
        {error && (
          <p className="rounded-lg bg-red-50 p-3 text-sm text-red-700">{error}</p>
        )}
      </div>
    </main>
  );
}
