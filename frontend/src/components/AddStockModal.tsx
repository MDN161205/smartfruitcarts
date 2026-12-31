'use client';

import {type FormEvent, useState} from 'react';
import {Plus, X} from 'lucide-react';
import type {FruitKey, NearbyListing} from '@/lib/types';
import {FruitThumb} from './FruitThumb';

const FRUIT_DEFAULTS: Array<{
  key: FruitKey;
  label: string;
  variety: string;
  defaultPrice: number;
  defaultFloor: number;
}> = [
  {key: 'banana', label: 'Banana', variety: 'Yelakki Banana', defaultPrice: 40, defaultFloor: 30},
  {key: 'mango', label: 'Mango', variety: 'Banganapalli Mango', defaultPrice: 60, defaultFloor: 45},
  {key: 'apple', label: 'Apple', variety: 'Shimla Apple', defaultPrice: 120, defaultFloor: 95},
  {key: 'orange', label: 'Orange', variety: 'Nagpur Orange', defaultPrice: 50, defaultFloor: 38},
  {key: 'pomegranate', label: 'Pomegranate', variety: 'Ruby Pomegranate', defaultPrice: 110, defaultFloor: 85},
  {key: 'grapes', label: 'Grapes', variety: 'Thompson Grapes', defaultPrice: 70, defaultFloor: 55},
];

const QUICK_KG_OPTIONS = [5, 10, 15, 20, 30];

interface AddStockModalProps {
  existingListings: NearbyListing[];
  onClose: () => void;
  onSave: (payload: {
    fruitKey: FruitKey;
    name: string;
    stockKg: number;
    mode: 'add' | 'set';
    pricePerKg: number;
    floorPricePerKg: number;
  }) => Promise<void>;
}

export function AddStockModal({existingListings, onClose, onSave}: AddStockModalProps) {
  const first = FRUIT_DEFAULTS[0];
  const [fruitKey, setFruitKey] = useState<FruitKey>(first.key);
  const [name, setName] = useState(first.variety);
  const [qtyKg, setQtyKg] = useState<number>(10);
  const [mode, setMode] = useState<'add' | 'set'>('add');
  const [pricePerKg, setPricePerKg] = useState<number>(first.defaultPrice);
  const [floorPricePerKg, setFloorPricePerKg] = useState<number>(first.defaultFloor);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  const existing = existingListings.find((l) => l.fruitKey === fruitKey);
  const projectedStock =
    mode === 'add' ? Number(((existing?.stockKg ?? 0) + Math.max(0, qtyKg)).toFixed(1)) : Math.max(0, qtyKg);

  const selectFruit = (key: FruitKey) => {
    setFruitKey(key);
    setError('');
    const current = existingListings.find((l) => l.fruitKey === key);
    const meta = FRUIT_DEFAULTS.find((f) => f.key === key) ?? first;
    setName(current?.name ?? meta.variety);
    setPricePerKg(current?.pricePerKg ?? meta.defaultPrice);
    setFloorPricePerKg(current?.floorPricePerKg ?? meta.defaultFloor);
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!Number.isFinite(qtyKg) || qtyKg <= 0) {
      setError('Enter a valid quantity in kg (greater than 0).');
      return;
    }
    if (!Number.isFinite(floorPricePerKg) || floorPricePerKg <= 0) {
      setError('Enter a valid floor price (₹/kg).');
      return;
    }
    if (!Number.isFinite(pricePerKg) || pricePerKg < floorPricePerKg) {
      setError(`Selling price (₹${pricePerKg}) cannot be below floor price (₹${floorPricePerKg}).`);
      return;
    }

    setError('');
    setSaving(true);
    try {
      await onSave({
        fruitKey,
        name: name.trim() || first.variety,
        stockKg: qtyKg,
        mode,
        pricePerKg: Math.round(pricePerKg),
        floorPricePerKg: Math.round(floorPricePerKg),
      });
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-on-surface/60 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Add or restock fruit quantity"
    >
      <form
        onSubmit={(e) => void handleSubmit(e)}
        className="w-full max-w-md bg-surface-card rounded-t-3xl sm:rounded-3xl p-5 shadow-2xl space-y-4 max-h-[92vh] overflow-y-auto"
      >
        <div className="flex items-center justify-between gap-2">
          <div>
            <h2 className="font-headline text-xl font-extrabold text-on-surface">
              Add / Restock Fruit
            </h2>
            <p className="text-xs text-on-surface-muted">
              Set the kg you bought today — buyers see this live as remaining stock.
            </p>
          </div>
          <button
            type="button"
            aria-label="Close modal"
            onClick={onClose}
            className="w-10 h-10 rounded-full bg-surface-subtle flex items-center justify-center cursor-pointer shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Visual Fruit Picker */}
        <div className="grid grid-cols-3 gap-2">
          {FRUIT_DEFAULTS.map((f) => {
            const active = fruitKey === f.key;
            const current = existingListings.find((l) => l.fruitKey === f.key);
            return (
              <button
                key={f.key}
                type="button"
                onClick={() => selectFruit(f.key)}
                className={`rounded-2xl p-2 flex flex-col items-center gap-1 border-2 transition-colors cursor-pointer ${
                  active
                    ? 'border-primary bg-fresh-leaf-green-tint'
                    : 'border-outline-subtle bg-surface-ground hover:border-primary/40'
                }`}
              >
                <FruitThumb fruitKey={f.key} alt={f.label} className="w-10 h-10 rounded-xl" />
                <span className="text-xs font-extrabold text-on-surface">{f.label}</span>
                <span className="text-[10px] font-semibold text-on-surface-muted tabular-nums">
                  Now: {current?.stockKg ?? 0} kg
                </span>
              </button>
            );
          })}
        </div>

        {/* Add vs Set Exact toggle */}
        <div className="grid grid-cols-2 gap-1 bg-surface-subtle p-1 rounded-full">
          <button
            type="button"
            onClick={() => setMode('add')}
            className={`min-h-10 rounded-full text-xs font-bold cursor-pointer ${
              mode === 'add' ? 'bg-primary text-white shadow-xs' : 'text-on-surface-muted'
            }`}
          >
            + Add to Stock
          </button>
          <button
            type="button"
            onClick={() => setMode('set')}
            className={`min-h-10 rounded-full text-xs font-bold cursor-pointer ${
              mode === 'set' ? 'bg-primary text-white shadow-xs' : 'text-on-surface-muted'
            }`}
          >
            Set Exact kg
          </button>
        </div>

        {/* Quantity Input + Quick Tap Pills */}
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <label htmlFor="stock-qty-input" className="text-xs font-bold text-on-surface">
              Quantity (kg)
            </label>
            <span className="text-xs font-bold text-primary tabular-nums">
              New remaining: {projectedStock} kg
            </span>
          </div>
          <input
            id="stock-qty-input"
            type="number"
            min={0.5}
            max={500}
            step={0.5}
            value={qtyKg}
            onChange={(e) => setQtyKg(Number(e.target.value))}
            className="w-full min-h-12 px-4 rounded-xl bg-surface-ground border border-outline font-headline text-xl font-extrabold text-on-surface tabular-nums focus:outline-none focus:border-primary"
          />
          <div className="flex flex-wrap gap-1.5">
            {QUICK_KG_OPTIONS.map((kg) => (
              <button
                key={kg}
                type="button"
                onClick={() => setQtyKg(kg)}
                className={`min-h-9 px-3 rounded-full text-xs font-bold border cursor-pointer tabular-nums ${
                  qtyKg === kg
                    ? 'bg-fresh-leaf-green-container border-primary text-primary'
                    : 'bg-surface-card border-outline-subtle text-on-surface'
                }`}
              >
                {kg} kg
              </button>
            ))}
          </div>
        </div>

        {/* Variety Name */}
        <label className="block space-y-1">
          <span className="text-xs font-bold text-on-surface">Fruit / Variety Name</span>
          <input
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            maxLength={120}
            className="w-full min-h-11 px-3.5 rounded-xl bg-surface-ground border border-outline text-sm font-semibold focus:outline-none focus:border-primary"
          />
        </label>

        {/* Price & Floor Price */}
        <div className="grid grid-cols-2 gap-2.5">
          <label className="block space-y-1">
            <span className="text-xs font-bold text-on-surface">Selling Price (₹/kg)</span>
            <input
              type="number"
              min={1}
              max={5000}
              value={pricePerKg}
              onChange={(e) => setPricePerKg(Number(e.target.value))}
              className="w-full min-h-11 px-3 rounded-xl bg-surface-ground border border-outline text-base font-extrabold text-primary tabular-nums"
            />
          </label>
          <label className="block space-y-1">
            <span className="text-xs font-bold text-on-surface">Floor / Cost (₹/kg)</span>
            <input
              type="number"
              min={1}
              max={5000}
              value={floorPricePerKg}
              onChange={(e) => setFloorPricePerKg(Number(e.target.value))}
              className="w-full min-h-11 px-3 rounded-xl bg-surface-ground border border-outline text-base font-extrabold text-on-surface tabular-nums"
            />
          </label>
        </div>

        {error && (
          <p className="text-xs font-semibold text-crisp-red" role="alert">
            {error}
          </p>
        )}

        <button
          type="submit"
          disabled={saving}
          className="w-full min-h-13 rounded-2xl bg-primary text-white font-headline text-sm font-extrabold inline-flex items-center justify-center gap-2 hover:bg-fresh-leaf-green disabled:opacity-60 cursor-pointer shadow-sm"
        >
          <Plus className="w-4 h-4" />
          <span>
            {saving
              ? 'Saving…'
              : mode === 'add'
                ? `Add ${qtyKg} kg (${projectedStock} kg total)`
                : `Set Remaining to ${projectedStock} kg`}
          </span>
        </button>
      </form>
    </div>
  );
}
