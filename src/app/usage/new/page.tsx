'use client';

import React, { useState, useEffect, useMemo } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { api } from '@/lib/api';
import { StockLocation, InternalUsage } from '@/lib/types';
import { formatCurrency, formatDate, addMonthsPreservingDay } from '@/lib/utils';
import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import {
  Music2,
  ArrowLeft,
  Check,
  Shield,
  Tag,
  Calendar,
  CheckCircle2,
  AlertTriangle,
  User,
  CreditCard,
  Layers,
  Sparkles,
} from 'lucide-react';

// Only these 5 accessories are shown in the checklist
const BUNDLED_ACCESSORIES = [
  'Padded Gig Bag',
  'Pick',
  'Sustain Pedal',
  'Keyboard Stand',
  'Keyboard Bag',
];

export default function NewRentalPage() {
  const router = useRouter();

  // Locations (only thing needed from API — no product catalog calls)
  const [locations, setLocations] = useState<StockLocation[]>([]);
  const [isLoadingData, setIsLoadingData] = useState(true);

  // 1. Customer
  const [assignedPerson, setAssignedPerson] = useState('');
  const [assignedPersonContact, setAssignedPersonContact] = useState('');
  const [customerEmail, setCustomerEmail] = useState('');

  // 2. Instrument — always manually entered, fully separate from product catalog
  const [adHocName, setAdHocName] = useState('');         // Instrument
  const [adHocModel, setAdHocModel] = useState('');        // Model Number
  const [adHocColour, setAdHocColour] = useState('');      // Colour
  const [adHocCode, setAdHocCode] = useState('');          // Code
  const [issueCondition, setIssueCondition] = useState<'NEW' | 'MINT' | 'GOOD' | 'FAIR'>('GOOD');

  // 3. Rental Plan & Dates
  const [startDateInput, setStartDateInput] = useState<string>(() => {
    const now = new Date();
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
  });
  const [lockInPeriodMonths, setLockInPeriodMonths] = useState<number>(3);
  const [monthlyRent, setMonthlyRent] = useState<number>(0);
  const [securityDeposit, setSecurityDeposit] = useState<number>(0);
  const [depositMode, setDepositMode] = useState<boolean>(false);
  const [depositPaymentMethod, setDepositPaymentMethod] = useState<'CASH' | 'UPI' | 'CARD' | 'BANK_TRANSFER'>('UPI');
  const [depositTransactionRef, setDepositTransactionRef] = useState<string>('');

  // 4. Accessories & Remarks — none pre-checked
  const [includedAccessories, setIncludedAccessories] = useState<string[]>([]);
  const [customAccessory, setCustomAccessory] = useState('');
  const [notes, setNotes] = useState('');

  // Status
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [formError, setFormError] = useState('');
  const [formSuccess, setFormSuccess] = useState('');

  // Load only location (no product catalog)
  useEffect(() => {
    const load = async () => {
      setIsLoadingData(true);
      try {
        const locRes = await api.get<{ locations: StockLocation[] }>('/meta/locations');
        setLocations(locRes.locations || []);
      } catch (err: any) {
        console.error('Failed to load locations:', err);
      } finally {
        setIsLoadingData(false);
      }
    };
    load();
  }, []);

  // Date calculations
  const baseStartDate = useMemo(() => {
    if (!startDateInput) return new Date();
    const parsed = new Date(startDateInput + 'T10:00:00');
    return isNaN(parsed.getTime()) ? new Date() : parsed;
  }, [startDateInput]);

  const dueDayOfMonth = baseStartDate.getDate();

  const returnDeadlineDate = useMemo(() => {
    return addMonthsPreservingDay(baseStartDate, lockInPeriodMonths);
  }, [baseStartDate, lockInPeriodMonths]);

  const upcomingSchedulePreview = useMemo(() => {
    const schedule = [];
    for (let m = 1; m <= lockInPeriodMonths; m++) {
      const d = addMonthsPreservingDay(baseStartDate, m);
      schedule.push({ month: m, dueDate: d, monthName: d.toLocaleString('en-US', { month: 'short', year: 'numeric' }) });
    }
    return schedule;
  }, [baseStartDate, lockInPeriodMonths]);

  // Accessory toggle
  const toggleAccessory = (acc: string) => {
    setIncludedAccessories((prev) => prev.includes(acc) ? prev.filter((a) => a !== acc) : [...prev, acc]);
  };

  const addCustomAccessoryPill = () => {
    const trimmed = customAccessory.trim();
    if (trimmed && !includedAccessories.includes(trimmed)) {
      setIncludedAccessories((prev) => [...prev, trimmed]);
      setCustomAccessory('');
    }
  };

  const totalCommitment = lockInPeriodMonths * monthlyRent;
  const initialPaymentDue = depositMode ? securityDeposit : securityDeposit + monthlyRent;

  // Submit
  const handleCreateRental = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');
    setFormSuccess('');
    setIsSubmitting(true);

    try {
      if (!adHocName.trim()) {
        throw new Error('Instrument name is required.');
      }
      if (!assignedPerson.trim()) {
        throw new Error('Customer full name is required.');
      }
      if (!customerEmail.trim()) {
        throw new Error('Customer email is required for monthly rental invoices and due reminders.');
      }
      if (securityDeposit > 0 && !depositTransactionRef.trim()) {
        throw new Error('Please enter a receipt reference number for the security deposit.');
      }

      // Build instrument label — combine all fields that were filled in
      const instrumentLabel = [adHocName.trim(), adHocModel.trim(), adHocColour.trim()]
        .filter(Boolean)
        .join(' — ');

      const res = await api.post<{ success: boolean; data: { usage: InternalUsage } }>('/usage', {
        purpose: 'CLASS',
        assignedPerson: assignedPerson.trim(),
        assignedPersonContact: assignedPersonContact.trim() || undefined,
        customerEmail: customerEmail.trim().toLowerCase(),
        location: locations[0]?._id,
        startDate: baseStartDate.toISOString(),
        expectedReturnDate: returnDeadlineDate.toISOString(),
        isRental: true,
        lockInPeriodMonths,
        securityDeposit: Number(securityDeposit) || 0,
        depositTransactionRef: depositTransactionRef.trim() || undefined,
        depositMode,
        depositPaymentMethod,
        monthlyRent: Number(monthlyRent) || 0,
        includedAccessories,
        notes: notes.trim() || undefined,
        items: [
          {
            // No product ID — instrument is completely isolated from store stock/catalog
            adHocInstrumentName: instrumentLabel || adHocName.trim(),
            adHocInstrumentBrand: adHocCode.trim() || undefined,   // Code stored in brand field
            adHocInstrumentSerial: adHocModel.trim() || undefined,  // Model stored in serial field
            quantityIssued: 1,
            issueCondition,
          },
        ],
      });

      const created: InternalUsage | undefined = (res as any)?.usage || (res as any)?.data?.usage || (res as any);

      setFormSuccess(`Rental agreement #${created?.issueReference || ''} created successfully! Redirecting...`);
      setTimeout(() => { router.push('/usage'); }, 1000);
    } catch (err: any) {
      // Surface Zod validation details if present (backend returns details array on 400)
      const details = err?.details as Array<{ field: string; message: string }> | undefined;
      const detailMsg = details?.length
        ? `Validation: ${details.map((d) => `${d.field} — ${d.message}`).join('; ')}`
        : null;
      setFormError(detailMsg || err.message || 'Failed to create instrument rental agreement.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="space-y-6 pb-16 max-w-6xl mx-auto">
      {/* Breadcrumb */}
      <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-3">
        <Link href="/usage" className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500 hover:text-slate-900 dark:hover:text-white transition-colors">
          <ArrowLeft className="h-4 w-4" />
          <span>Back to Rentals &amp; Loans List</span>
        </Link>
        <span className="text-xs font-bold text-amber-500 bg-amber-500/10 px-2.5 py-1 rounded-full">
          New Customer Rental
        </span>
      </div>

      {formError && (
        <div className="p-3.5 rounded-xl bg-red-500/10 border border-red-500/20 text-red-600 dark:text-red-400 text-xs font-semibold flex items-center gap-2.5">
          <AlertTriangle className="h-4 w-4 shrink-0" />
          <span>{formError}</span>
        </div>
      )}

      {formSuccess && (
        <div className="p-3.5 rounded-xl bg-emerald-500/10 border border-emerald-500/20 text-emerald-600 dark:text-emerald-400 text-xs font-semibold flex items-center gap-2.5">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{formSuccess}</span>
        </div>
      )}

      <form onSubmit={handleCreateRental} className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left Column */}
        <div className="lg:col-span-7 space-y-5">

          {/* 1. Customer Details */}
          <Card className="shadow-sm border-slate-200 dark:border-slate-800">
            <CardHeader className="pb-3 border-b border-slate-100 dark:border-slate-800/80">
              <CardTitle className="text-xs font-bold uppercase tracking-wider text-slate-800 dark:text-slate-200 flex items-center gap-2">
                <User className="h-4 w-4 text-amber-500" />
                <span>1. Customer &amp; Renter Information</span>
              </CardTitle>
            </CardHeader>
            <CardContent className="pt-4 space-y-3.5">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <Input
                  label="Customer Full Name *"
                  required
                  placeholder="e.g. Rohan Deshmukh"
                  value={assignedPerson}
                  onChange={(e) => setAssignedPerson(e.target.value)}
                />
                <Input
                  label="Phone Number"
                  placeholder="+91 98765 43210"
                  value={assignedPersonContact}
                  onChange={(e) => setAssignedPersonContact(e.target.value)}
                />
              </div>
              <Input
                label="Customer Email (for monthly invoices & payment reminders) *"
                type="email"
                required
                placeholder="rohan@example.com"
                value={customerEmail}
                onChange={(e) => setCustomerEmail(e.target.value)}
              />
            </CardContent>
          </Card>

          {/* 2. Instrument Details */}
          <Card className="shadow-sm border-slate-200 dark:border-slate-800">
            <CardHeader className="pb-3 border-b border-slate-100 dark:border-slate-800/80">
              <CardTitle className="text-xs font-bold uppercase tracking-wider text-slate-800 dark:text-slate-200 flex items-center gap-2">
                <Music2 className="h-4 w-4 text-amber-500" />
                <span>2. Instrument Details</span>
              </CardTitle>
            </CardHeader>
            <CardContent className="pt-4 space-y-3.5">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                {/* Row 1 */}
                <Input
                  label="Instrument *"
                  placeholder="e.g. Keyboard"
                  value={adHocName}
                  onChange={(e) => setAdHocName(e.target.value)}
                />
                <Input
                  label="Model Number"
                  placeholder="e.g. PSR-E373"
                  value={adHocModel}
                  onChange={(e) => setAdHocModel(e.target.value)}
                />
                {/* Row 2 */}
                <Input
                  label="Colour"
                  placeholder="e.g. Black"
                  value={adHocColour}
                  onChange={(e) => setAdHocColour(e.target.value)}
                />
                <Input
                  label="Code"
                  placeholder="e.g. YMH-KB-001"
                  value={adHocCode}
                  onChange={(e) => setAdHocCode(e.target.value)}
                />
              </div>

              {/* Condition */}
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                  Condition at Issue
                </label>
                <select
                  value={issueCondition}
                  onChange={(e) => setIssueCondition(e.target.value as any)}
                  className="w-full h-10 px-3 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white"
                >
                  <option value="NEW">Brand New</option>
                  <option value="MINT">Like New (Mint)</option>
                  <option value="GOOD">Good (Tested &amp; Calibrated)</option>
                  <option value="FAIR">Fair (Minor cosmetic wear)</option>
                </select>
              </div>
            </CardContent>
          </Card>

          {/* 3. Rental Plan & Due Date Schedule */}
          <Card className="shadow-sm border-slate-200 dark:border-slate-800">
            <CardHeader className="pb-3 border-b border-slate-100 dark:border-slate-800/80">
              <CardTitle className="text-xs font-bold uppercase tracking-wider text-slate-800 dark:text-slate-200 flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Calendar className="h-4 w-4 text-amber-500" />
                  <span>3. Plan, Dates &amp; Payment Due Dates</span>
                </div>
                <span className="text-[11px] font-bold text-amber-500">
                  Due on every {dueDayOfMonth}th
                </span>
              </CardTitle>
            </CardHeader>
            <CardContent className="pt-4 space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Agreement Start Date
                  </label>
                  <input
                    type="date"
                    required
                    value={startDateInput}
                    onChange={(e) => setStartDateInput(e.target.value)}
                    className="w-full h-10 px-3 text-xs font-bold rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white"
                  />
                  <span className="text-[10px] text-amber-600 dark:text-amber-400 font-semibold block mt-1">
                    ⚡ Future rent installments will be due on the <strong>{dueDayOfMonth}th</strong> of each month.
                  </span>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Tenure Duration
                  </label>
                  <div className="grid grid-cols-4 gap-1">
                    {[1, 3, 6, 12].map((m) => (
                      <button
                        type="button"
                        key={m}
                        onClick={() => setLockInPeriodMonths(m)}
                        className={`py-2 rounded-lg text-xs font-bold border transition-all ${
                          lockInPeriodMonths === m
                            ? 'bg-amber-500 text-slate-950 border-amber-500 shadow-sm'
                            : 'bg-white dark:bg-slate-950 border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 hover:border-amber-400'
                        }`}
                      >
                        {m}M
                      </button>
                    ))}
                  </div>
                  <span className="text-[10px] text-slate-400 block mt-1">
                    Ends on: <strong className="text-slate-700 dark:text-slate-300">{formatDate(returnDeadlineDate)}</strong>
                  </span>
                </div>
              </div>

              {/* Monthly Rent & Deposit */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-1">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Monthly Rent (₹) *
                  </label>
                  <input
                    type="number"
                    min="0"
                    required
                    placeholder="e.g. 1500"
                    value={monthlyRent || ''}
                    onChange={(e) => setMonthlyRent(parseFloat(e.target.value) || 0)}
                    className="w-full h-10 px-3 text-sm font-bold font-mono text-amber-500 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-right"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Security Deposit (₹)
                  </label>
                  <input
                    type="number"
                    min="0"
                    placeholder="e.g. 5000"
                    value={securityDeposit || ''}
                    onChange={(e) => setSecurityDeposit(parseFloat(e.target.value) || 0)}
                    className="w-full h-10 px-3 text-sm font-bold font-mono text-indigo-500 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-right"
                  />
                </div>
              </div>

              {/* Deposit Handling */}
              {securityDeposit > 0 && (
                <div className="p-3.5 rounded-xl border border-indigo-200 dark:border-indigo-900/50 bg-indigo-50/50 dark:bg-indigo-950/20 space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-indigo-700 dark:text-indigo-300 flex items-center gap-1.5">
                      <Shield className="h-4 w-4" />
                      <span>Deposit Deduction Mode</span>
                    </span>
                    <button
                      type="button"
                      onClick={() => setDepositMode(!depositMode)}
                      className={`relative inline-flex h-5 w-9 items-center rounded-full transition-colors ${depositMode ? 'bg-indigo-600' : 'bg-slate-300 dark:bg-slate-700'}`}
                    >
                      <span className={`inline-block h-3.5 w-3.5 transform rounded-full bg-white transition-transform ${depositMode ? 'translate-x-4' : 'translate-x-1'}`} />
                    </button>
                  </div>
                  <p className="text-[11px] text-slate-600 dark:text-slate-400">
                    {depositMode ? (
                      <span className="text-indigo-600 dark:text-indigo-400 font-semibold">
                        Auto-Deduct Active: Monthly rent ({formatCurrency(monthlyRent)}/mo) will be automatically deducted from this deposit.
                      </span>
                    ) : (
                      <span>Standard Mode: Deposit is held safely and refunded upon instrument return. Customer pays monthly rent directly.</span>
                    )}
                  </p>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-indigo-100 dark:border-indigo-900/40">
                    <div>
                      <label className="block text-[10px] font-bold text-slate-600 dark:text-slate-400 mb-1 uppercase tracking-wider">
                        Deposit Payment Method
                      </label>
                      <select
                        value={depositPaymentMethod}
                        onChange={(e) => setDepositPaymentMethod(e.target.value as any)}
                        className="w-full h-8 px-2 text-xs font-bold rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
                      >
                        <option value="UPI">UPI (GPay / PhonePe / Paytm)</option>
                        <option value="CASH">Cash at Store Counter</option>
                        <option value="CARD">Debit / Credit Card</option>
                        <option value="BANK_TRANSFER">Bank IMPS / NEFT</option>
                      </select>
                    </div>
                    <div>
                      <div className="flex justify-between items-center mb-1">
                        <label className="text-[10px] font-bold text-slate-600 dark:text-slate-400 uppercase tracking-wider">
                          Receipt / Txn Ref *
                        </label>
                        <button
                          type="button"
                          onClick={() => setDepositTransactionRef(`DEP-${Date.now().toString().slice(-6)}`)}
                          className="text-[10px] font-bold text-indigo-600 dark:text-indigo-400 hover:underline"
                        >
                          + Auto Gen
                        </button>
                      </div>
                      <input
                        type="text"
                        required={securityDeposit > 0}
                        placeholder="e.g. UPI-988371 or CASH-01"
                        value={depositTransactionRef}
                        onChange={(e) => setDepositTransactionRef(e.target.value)}
                        className="w-full h-8 px-2.5 text-xs font-mono font-bold rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
                      />
                    </div>
                  </div>
                </div>
              )}
            </CardContent>
          </Card>

          {/* 4. Bundled Accessories Checklist */}
          <Card className="shadow-sm border-slate-200 dark:border-slate-800">
            <CardHeader className="pb-3 border-b border-slate-100 dark:border-slate-800/80">
              <CardTitle className="text-xs font-bold uppercase tracking-wider text-slate-800 dark:text-slate-200 flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Tag className="h-4 w-4 text-indigo-500" />
                  <span>4. Bundled Accessories Checklist</span>
                </div>
                <span className="text-[11px] text-slate-400 font-normal">
                  {includedAccessories.length} included
                </span>
              </CardTitle>
            </CardHeader>
            <CardContent className="pt-4 space-y-3">
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                {BUNDLED_ACCESSORIES.map((acc) => {
                  const isChecked = includedAccessories.includes(acc);
                  return (
                    <div
                      key={acc}
                      onClick={() => toggleAccessory(acc)}
                      className={`flex items-center gap-2 p-2.5 rounded-lg border text-xs font-medium cursor-pointer transition-colors select-none ${
                        isChecked
                          ? 'border-indigo-600 bg-indigo-50/70 dark:bg-indigo-950/40 text-indigo-700 dark:text-indigo-300 font-semibold'
                          : 'border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400 hover:border-slate-300'
                      }`}
                    >
                      <div className={`w-4 h-4 rounded flex items-center justify-center border shrink-0 ${
                        isChecked
                          ? 'bg-indigo-600 border-indigo-600 text-white'
                          : 'border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950'
                      }`}>
                        {isChecked && <Check className="h-2.5 w-2.5" />}
                      </div>
                      <span>{acc}</span>
                    </div>
                  );
                })}
              </div>

              {/* Custom accessory */}
              <div className="flex gap-2 pt-1">
                <input
                  type="text"
                  placeholder="Add custom accessory (e.g. Sheet Stand, Spare Strings)..."
                  value={customAccessory}
                  onChange={(e) => setCustomAccessory(e.target.value)}
                  onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); addCustomAccessoryPill(); } }}
                  className="flex-1 h-8 px-3 text-xs rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
                />
                <Button type="button" variant="outline" size="sm" onClick={addCustomAccessoryPill} className="h-8 text-xs font-bold">
                  + Add
                </Button>
              </div>

              {/* Custom pills added beyond the checklist */}
              {includedAccessories.filter(a => !BUNDLED_ACCESSORIES.includes(a)).length > 0 && (
                <div className="flex flex-wrap gap-1.5 pt-1">
                  {includedAccessories.filter(a => !BUNDLED_ACCESSORIES.includes(a)).map((acc) => (
                    <span
                      key={acc}
                      onClick={() => toggleAccessory(acc)}
                      className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full border border-indigo-300 dark:border-indigo-700 bg-indigo-50 dark:bg-indigo-950/30 text-indigo-700 dark:text-indigo-300 text-[11px] font-semibold cursor-pointer hover:opacity-80"
                    >
                      {acc}
                      <span className="text-indigo-400 font-bold">×</span>
                    </span>
                  ))}
                </div>
              )}

              {/* Remarks */}
              <div className="pt-2">
                <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
                  Agreement Remarks / Special Instructions
                </label>
                <input
                  type="text"
                  placeholder="Optional notes or special conditions..."
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  className="w-full h-8 px-3 text-xs rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white font-medium"
                />
              </div>
            </CardContent>
          </Card>
        </div>

        {/* Right Column: Live Sticky Summary */}
        <div className="lg:col-span-5 sticky top-6 space-y-4">
          <Card className="border-amber-500/40 dark:border-amber-500/30 bg-amber-500/5 dark:bg-amber-950/20 shadow-md">
            <CardHeader className="pb-3 border-b border-amber-500/20">
              <CardTitle className="text-xs font-bold uppercase tracking-wider text-amber-700 dark:text-amber-400 flex items-center justify-between">
                <span>Agreement Summary</span>
                <Sparkles className="h-4 w-4 text-amber-500" />
              </CardTitle>
            </CardHeader>

            <CardContent className="pt-4 space-y-4 text-xs">
              {/* Customer & Instrument Snapshot */}
              <div className="space-y-2 p-3.5 rounded-xl bg-white/70 dark:bg-slate-900/70 border border-slate-200 dark:border-slate-800">
                <div className="flex justify-between items-baseline">
                  <span className="text-slate-500 text-[11px]">Renter:</span>
                  <strong className="text-slate-900 dark:text-white font-semibold">
                    {assignedPerson || '—'}
                  </strong>
                </div>
                <div className="flex justify-between items-baseline">
                  <span className="text-slate-500 text-[11px]">Instrument:</span>
                  <strong className="text-slate-900 dark:text-white font-semibold">
                    {adHocName || '—'}
                  </strong>
                </div>
                {adHocModel && (
                  <div className="flex justify-between items-baseline">
                    <span className="text-slate-500 text-[11px]">Model:</span>
                    <span className="font-mono text-amber-500 font-bold">{adHocModel}</span>
                  </div>
                )}
                {adHocColour && (
                  <div className="flex justify-between items-baseline">
                    <span className="text-slate-500 text-[11px]">Colour:</span>
                    <span className="text-slate-700 dark:text-slate-300 font-semibold">{adHocColour}</span>
                  </div>
                )}
                {adHocCode && (
                  <div className="flex justify-between items-baseline">
                    <span className="text-slate-500 text-[11px]">Code:</span>
                    <span className="font-mono text-slate-700 dark:text-slate-300 font-bold">{adHocCode}</span>
                  </div>
                )}
              </div>

              {/* Due Date Schedule */}
              <div className="space-y-1.5 p-3 rounded-xl bg-white/70 dark:bg-slate-900/70 border border-slate-200 dark:border-slate-800">
                <div className="flex justify-between text-slate-600 dark:text-slate-300">
                  <span>Start Date:</span>
                  <strong className="text-slate-900 dark:text-white">{formatDate(baseStartDate)}</strong>
                </div>
                <div className="flex justify-between text-slate-600 dark:text-slate-300">
                  <span>Monthly Due Day:</span>
                  <strong className="text-amber-500 font-bold">Every {dueDayOfMonth}th of month</strong>
                </div>
                <div className="flex justify-between text-slate-600 dark:text-slate-300">
                  <span>Return Deadline:</span>
                  <strong className="text-amber-500 font-mono font-bold">
                    {formatDate(returnDeadlineDate)} ({lockInPeriodMonths}M)
                  </strong>
                </div>
                <div className="pt-2 border-t border-slate-200 dark:border-slate-800">
                  <span className="text-[10px] uppercase font-bold text-slate-400 block mb-1">Scheduled Due Dates:</span>
                  <div className="space-y-0.5 font-mono text-[11px]">
                    {upcomingSchedulePreview.map((item) => (
                      <div key={item.month} className="flex justify-between text-slate-600 dark:text-slate-400">
                        <span>Month {item.month}:</span>
                        <strong className="text-slate-900 dark:text-white">{formatDate(item.dueDate)}</strong>
                      </div>
                    ))}
                  </div>
                </div>
              </div>

              {/* Pricing Breakdown */}
              <div className="p-3.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-2.5">
                <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                  Pricing &amp; Deposit Breakdown
                </div>

                <div className="flex justify-between items-center py-1.5 px-2.5 rounded-lg bg-indigo-50/70 dark:bg-indigo-950/40 border border-indigo-100 dark:border-indigo-900/50">
                  <div>
                    <span className="text-[11px] font-semibold text-indigo-900 dark:text-indigo-200 block">Security Deposit Taken</span>
                    <span className="text-[10px] text-indigo-600 dark:text-indigo-400">
                      {depositMode ? 'Auto-deduct balance' : 'Refundable safety deposit'}
                    </span>
                  </div>
                  <strong className="font-mono text-indigo-600 dark:text-indigo-400 font-black text-sm">
                    {formatCurrency(securityDeposit)}
                  </strong>
                </div>

                <div className="flex justify-between items-center py-1.5 px-2.5 rounded-lg bg-amber-50/70 dark:bg-amber-950/40 border border-amber-100 dark:border-amber-900/50">
                  <div>
                    <span className="text-[11px] font-semibold text-amber-900 dark:text-amber-200 block">Monthly Rent</span>
                    <span className="text-[10px] text-amber-600 dark:text-amber-400">Recurring monthly installment</span>
                  </div>
                  <strong className="font-mono text-amber-600 dark:text-amber-400 font-black text-sm">
                    {formatCurrency(monthlyRent)} / mo
                  </strong>
                </div>

                <div className="flex justify-between items-center text-slate-600 dark:text-slate-400 px-1 pt-1">
                  <span className="text-[11px]">Contract Commitment ({lockInPeriodMonths}M):</span>
                  <strong className="font-mono text-slate-900 dark:text-white font-semibold">{formatCurrency(totalCommitment)}</strong>
                </div>

                <div className="pt-2.5 border-t border-slate-200 dark:border-slate-800 flex justify-between items-baseline px-1">
                  <div>
                    <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500 block">Initial Due Today</span>
                    <span className="text-[10px] text-slate-400">
                      {depositMode ? 'Security Deposit covers rent' : 'Security Deposit + 1st Month Rent'}
                    </span>
                  </div>
                  <div className="text-xl font-black font-mono text-amber-500">
                    {formatCurrency(initialPaymentDue)}
                  </div>
                </div>
              </div>

              {/* Submit */}
              <div className="space-y-2 pt-1">
                <Button
                  type="submit"
                  variant="default"
                  isLoading={isSubmitting}
                  className="w-full h-11 font-bold text-sm bg-amber-500 hover:bg-amber-600 text-slate-950 shadow-md gap-2 cursor-pointer"
                >
                  <CheckCircle2 className="h-4 w-4" />
                  <span>Confirm &amp; Issue Agreement</span>
                </Button>
                <Link href="/usage" className="block text-center">
                  <Button type="button" variant="outline" className="w-full text-xs">
                    Cancel &amp; Return to List
                  </Button>
                </Link>
              </div>
            </CardContent>
          </Card>
        </div>
      </form>
    </div>
  );
}
