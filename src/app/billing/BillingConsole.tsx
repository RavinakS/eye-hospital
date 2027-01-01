"use client";

import { useEffect, useRef, useState } from "react";
import { StatusBadge } from "@/components/StatusBadge";
import { ActionFeedback } from "@/components/ActionFeedback";

type Visit = any;
const rupees = (paise: number) => `₹${(paise / 100).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

export function BillingConsole() {
  const [queue, setQueue] = useState<Visit[]>([]);
  const [selectedId, setSelectedId] = useState("");
  const [visit, setVisit] = useState<Visit | null>(null);
  const [draft, setDraft] = useState<any>(null);
  const [discountPct, setDiscountPct] = useState(0);
  const [advanceAmount, setAdvanceAmount] = useState(0);
  const [advanceId, setAdvanceId] = useState("");
  const [availableAdvances, setAvailableAdvances] = useState<any[]>([]);
  const [payments, setPayments] = useState([{ mode: "CASH", amountPaise: 0, reference: "" }]);
  const [receiptForm, setReceiptForm] = useState({ amountPaise: 0, payor: "SELF", mode: "CASH", reference: "" });
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [draftLoading, setDraftLoading] = useState(false);
  const [advanceLoading, setAdvanceLoading] = useState(false);
  const [saveLoading, setSaveLoading] = useState(false);
  const draftLock = useRef(false);
  const advanceLock = useRef(false);
  const saveLock = useRef(false);

  async function refreshQueue() {
    const response = await fetch("/api/billing/queue");
    if (response.ok) setQueue((await response.json()).visits);
  }

  useEffect(() => {
    refreshQueue();
    const timer = window.setInterval(refreshQueue, 5000);
    return () => window.clearInterval(timer);
  }, []);

  async function loadVisit(visitId: string) {
    setSelectedId(visitId);
    setError("");
    setSuccess("");
    const response = await fetch(`/api/billing/bill/${visitId}`);
    if (!response.ok) {
      setError("Could not load billing details");
      return;
    }
    const body = await response.json();
    setVisit(body.visit);
    const latestDraft = body.visit.bills.find((bill: any) => bill.status === "DRAFT");
    setDraft(latestDraft || null);
    const advancesResponse = await fetch(`/api/billing/advances?visitId=${visitId}`);
    if (advancesResponse.ok) setAvailableAdvances((await advancesResponse.json()).receipts);
  }

  async function createDraft() {
    if (!selectedId || draftLock.current) return;
    draftLock.current = true;
    setDraftLoading(true);
    setError("");
    setSuccess("");
    const response = await fetch(`/api/billing/bill/${selectedId}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        idempotencyKey: draft?.idempotencyKey || crypto.randomUUID(),
        billId: draft?.id,
        discountPct,
        includedServiceIds: [],
        advanceReceiptId: advanceId || undefined,
        advanceAmountPaise: advanceAmount || undefined,
      }),
    });
    const body = await response.json();
    if (!response.ok) {
      setError(body.error || "Could not create draft");
      draftLock.current = false;
      setDraftLoading(false);
      return;
    }
    setDraft(body.bill);
    setSuccess("Draft bill saved without a bill number");
    draftLock.current = false;
    setDraftLoading(false);
  }

  async function createAdvance() {
    if (!selectedId || !visit || advanceLock.current) return;
    advanceLock.current = true;
    setAdvanceLoading(true);
    setError("");
    setSuccess("");
    const response = await fetch("/api/billing/advances", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        idempotencyKey: crypto.randomUUID(),
        visitId: selectedId,
        patientName: `${visit.patient.firstName} ${visit.patient.lastName || ""}`,
        amountPaise: receiptForm.amountPaise,
        payor: receiptForm.payor,
        mode: receiptForm.mode,
        reference: receiptForm.reference || undefined,
      }),
    });
    const body = await response.json();
    if (!response.ok) {
      setError(body.error || "Could not create advance receipt");
      advanceLock.current = false;
      setAdvanceLoading(false);
      return;
    }
    setSuccess(`Advance receipt ${body.receipt.receiptNumber} created`);
    await loadVisit(selectedId);
    advanceLock.current = false;
    setAdvanceLoading(false);
  }

  async function saveBill() {
    if (!draft || saveLock.current) return;
    saveLock.current = true;
    setSaveLoading(true);
    setError("");
    setSuccess("");
    const response = await fetch("/api/billing/save", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        idempotencyKey: draft.idempotencyKey || crypto.randomUUID(),
        billId: draft.id,
        advanceReceiptId: advanceId || undefined,
        advanceAmountPaise: advanceAmount || undefined,
        payments,
      }),
    });
    const body = await response.json();
    if (!response.ok) {
      setError(body.error || "Could not save bill");
      saveLock.current = false;
      setSaveLoading(false);
      return;
    }
    setSuccess(`Bill saved as ${body.bill.billNumber}`);
    setSelectedId("");
    setVisit(null);
    setDraft(null);
    setAdvanceAmount(0);
    setAdvanceId("");
    setAvailableAdvances([]);
    setPayments([{ mode: "CASH", amountPaise: 0, reference: "" }]);
    saveLock.current = false;
    setSaveLoading(false);
    await refreshQueue();
  }

  const subtotal = draft?.subtotalPaise || 0;
  const discount = draft?.discountPaise || 0;
  const total = draft?.totalPaise || 0;
  const payable = Math.max(0, total - advanceAmount);
  const paymentTotal = payments.reduce((sum, payment) => sum + Number(payment.amountPaise || 0), 0);

  useEffect(() => {
    if (total) setPayments((current) => current.map((payment, index) => index === 0 ? { ...payment, amountPaise: payable } : payment));
  }, [payable, total]);

  return (
    <main className="min-h-screen bg-slate-100">

      <div className="mx-auto grid max-w-[1500px] gap-5 px-5 py-5 lg:grid-cols-[280px_1fr]">
        <aside className="rounded-xl border border-slate-200 bg-white p-4">
          <div className="mb-3 flex justify-between"><h2 className="font-bold">BILLING queue</h2><span className="text-xs text-slate-500">{queue.length}</span></div>
          <div className="space-y-2">
            {queue.map((item) => (
              <button type="button" key={item.id} onClick={() => loadVisit(item.id)} className={`w-full rounded-lg border p-3 text-left ${selectedId === item.id ? "border-cyan-600 bg-cyan-50" : "border-slate-200"}`}>
                <p className="font-semibold">{item.patient.firstName} {item.patient.lastName || ""}</p>
                <p className="text-xs text-slate-500">{item.patient.uhid || item.patient.mrn}</p>
                <p className="mt-1 text-xs">Dr. {item.doctor?.name}</p>
                <p className="mt-1 text-xs text-slate-500">{item.investigations?.length || 0} investigations · {item.surgeryBookings?.length || 0} confirmed surgeries</p>
              </button>
            ))}
          </div>
        </aside>

        <section className="space-y-4">
          <ActionFeedback loading={draftLoading || advanceLoading || saveLoading} loadingText={saveLoading ? "Processing Payment..." : advanceLoading ? "Processing Advance..." : "Saving Draft..."} success={success} error={error} />
          {!visit && <div className="rounded-xl border border-slate-200 bg-white p-10 text-center text-slate-500">Select a patient from the BILLING queue.</div>}
          {visit && (
            <>
              <article className="rounded-xl border border-slate-200 bg-white p-5">
                <div className="flex flex-wrap justify-between gap-3"><div><p className="text-xs font-bold uppercase text-cyan-700">Patient</p><h2 className="text-xl font-bold">{visit.patient.firstName} {visit.patient.lastName || ""}</h2><p className="text-sm text-slate-600">{visit.patient.uhid || visit.patient.mrn} · {visit.patient.phone}</p></div><div className="text-right"><StatusBadge status={visit.stage} /><p className="mt-2 text-sm">Dr. {visit.doctor?.name}</p></div></div>
              </article>

              <article className="rounded-xl border border-slate-200 bg-white p-5">
                <h3 className="mb-3 font-bold">Billable orders</h3>
                <div className="grid gap-3 md:grid-cols-2">
                  <div><p className="text-xs font-semibold uppercase text-slate-500">Investigations</p>{visit.investigations.map((order: any) => <p key={order.id} className="mt-1 text-sm">{order.service.name} · {order.eye} · {order.status}</p>)}</div>
                  <div><p className="text-xs font-semibold uppercase text-slate-500">Confirmed surgery</p>{visit.surgeryBookings.map((booking: any) => <p key={booking.id} className="mt-1 text-sm">{booking.surgeryPackage.name} · {booking.bedCategory} · {booking.eye}</p>)}</div>
                </div>
              </article>

              <article className="rounded-xl border border-slate-200 bg-white p-5">
                <div className="mb-3 flex justify-between"><h3 className="font-bold">Bill draft</h3>{draft && <span className="text-sm text-slate-500">{draft.billNumber || "Draft - no bill number"}</span>}</div>
                <label className="text-sm">Discount %<input type="number" min="0" max="100" value={discountPct} onChange={(event) => setDiscountPct(Number(event.target.value))} className="mt-1 w-32 rounded border border-slate-300 px-3 py-2" /></label>
                <button type="button" onClick={createDraft} disabled={draftLoading} className="ml-3 rounded bg-cyan-700 px-4 py-2 text-sm font-semibold text-white disabled:cursor-not-allowed disabled:opacity-60">{draftLoading ? "Saving Draft..." : draft ? "Update draft" : "Create draft"}</button>
                {draft && <div className="mt-4 overflow-x-auto"><table className="w-full text-sm"><thead><tr className="border-b text-left"><th className="py-2">Description</th><th>Unit</th><th>Discount</th><th>Total</th></tr></thead><tbody>{draft.lines.map((line: any) => <tr key={line.id} className="border-b"><td className="py-2">{line.description}</td><td>{rupees(line.snapshotUnitPaise)}</td><td>{line.discountPct}%</td><td>{rupees(line.lineTotalPaise)}</td></tr>)}</tbody></table><div className="mt-3 grid gap-2 text-sm md:grid-cols-3"><p>Subtotal: <strong>{rupees(subtotal)}</strong></p><p>Discount: <strong>{rupees(discount)}</strong></p><p>Total: <strong>{rupees(total)}</strong></p></div></div>}
              </article>

              <article className="rounded-xl border border-slate-200 bg-white p-5">
                <h3 className="mb-3 font-bold">Advance receipt</h3>
                <div className="grid gap-2 md:grid-cols-4"><input type="number" min="1" value={receiptForm.amountPaise || ""} onChange={(event) => setReceiptForm({ ...receiptForm, amountPaise: Number(event.target.value) })} placeholder="Amount paise" className="rounded border border-slate-300 px-3 py-2" /><select value={receiptForm.payor} onChange={(event) => setReceiptForm({ ...receiptForm, payor: event.target.value })} className="rounded border border-slate-300 px-3 py-2"><option>SELF</option><option>INSURANCE</option><option>CORPORATE</option></select><select value={receiptForm.mode} onChange={(event) => setReceiptForm({ ...receiptForm, mode: event.target.value })} className="rounded border border-slate-300 px-3 py-2"><option>CASH</option><option>UPI</option><option>CARD</option><option>BANK_TRANSFER</option></select><button type="button" onClick={createAdvance} disabled={advanceLoading} className="rounded border border-cyan-700 px-3 py-2 font-semibold text-cyan-700 disabled:cursor-not-allowed disabled:opacity-60">{advanceLoading ? "Processing..." : "Create advance"}</button></div>
                <div className="mt-3 grid gap-2 md:grid-cols-2"><select value={advanceId} onChange={(event) => { setAdvanceId(event.target.value); setAdvanceAmount(0); }} className="rounded border border-slate-300 px-3 py-2"><option value="">No advance adjustment</option>{availableAdvances.filter((receipt) => receipt.status !== "USED").map((receipt) => <option key={receipt.id} value={receipt.id}>{receipt.receiptNumber} · {rupees(receipt.balancePaise)}</option>)}</select><input type="number" min="0" max={availableAdvances.find((receipt) => receipt.id === advanceId)?.balancePaise || 0} value={advanceAmount || ""} onChange={(event) => setAdvanceAmount(Number(event.target.value))} placeholder="Advance adjustment paise" className="rounded border border-slate-300 px-3 py-2" /></div>
              </article>

              {draft && <article className="rounded-xl border border-slate-200 bg-white p-5"><h3 className="mb-3 font-bold">Payments</h3><p className="mb-3 text-sm">Payable after advance: <strong>{rupees(payable)}</strong> · Payment total: <strong>{rupees(paymentTotal)}</strong></p>{payments.map((payment, index) => <div key={index} className="mb-2 grid gap-2 md:grid-cols-[1fr_2fr_auto]"><select value={payment.mode} onChange={(event) => setPayments((current) => current.map((item, i) => i === index ? { ...item, mode: event.target.value } : item))} className="rounded border border-slate-300 px-3 py-2"><option>CASH</option><option>UPI</option><option>CARD</option><option>BANK_TRANSFER</option></select><input type="number" value={payment.amountPaise || ""} onChange={(event) => setPayments((current) => current.map((item, i) => i === index ? { ...item, amountPaise: Number(event.target.value) } : item))} placeholder="Amount paise" className="rounded border border-slate-300 px-3 py-2" /><button type="button" onClick={() => setPayments((current) => current.filter((_, i) => i !== index))} className="text-sm text-red-600">Remove</button></div>)}<button type="button" onClick={() => setPayments((current) => [...current, { mode: "UPI", amountPaise: 0, reference: "" }])} className="mr-3 rounded border border-slate-300 px-3 py-2 text-sm">Add payment row</button><button type="button" onClick={saveBill} disabled={draft.status === "SAVED" || saveLoading} className="rounded bg-cyan-700 px-4 py-2.5 font-semibold text-white disabled:cursor-not-allowed disabled:opacity-50">{saveLoading ? "Processing Payment..." : "Save & Finalize Bill"}</button></article>}
            </>
          )}
        </section>
      </div>
    </main>
  );
}
