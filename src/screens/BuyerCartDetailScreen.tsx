import {useState} from 'react';
import {
  ArrowLeft,
  Minus,
  Plus,
  ShoppingBag,
  Zap,
} from 'lucide-react';
import {FruitItem, Language, Pushcart} from '../types';
import {FRUIT_NAMES, TRANSLATIONS} from '../i18n';
import {formatTimer} from '../data/seedData';
import {FruitThumb} from '../components/FruitThumb';

interface BuyerCartDetailScreenProps {
  language: Language;
  cart: Pushcart;
  onBack: () => void;
  onReserve: (cart: Pushcart, item: FruitItem, qtyKg: number) => void;
  onSendOffer: (
    cart: Pushcart,
    item: FruitItem,
    qtyKg: number,
    offerPricePerKg: number,
  ) => void;
}

export function BuyerCartDetailScreen({
  language,
  cart,
  onBack,
  onReserve,
  onSendOffer,
}: BuyerCartDetailScreenProps) {
  const t = TRANSLATIONS[language];
  const initialItem =
    cart.items.find((i) => i.stockKg > 0) ?? cart.items[0];
  const [selectedFruitId, setSelectedFruitId] = useState(initialItem.id);
  const [qtyKg, setQtyKg] = useState(1);

  const selectedItem =
    cart.items.find((i) => i.id === selectedFruitId) ?? cart.items[0];
  const maxQty = Math.max(1, selectedItem.stockKg);
  const safeQty = Math.min(qtyKg, maxQty);

  const offer1Price = Math.max(
    selectedItem.floorPricePerKg,
    Math.round(selectedItem.pricePerKg * 0.88),
  );
  const offer2Price = Math.max(
    Math.max(1, Math.round(selectedItem.floorPricePerKg * 0.92)),
    Math.round(selectedItem.pricePerKg * 0.8),
  );
  const offer1Pct = Math.round(
    ((selectedItem.pricePerKg - offer1Price) / selectedItem.pricePerKg) * 100,
  );
  const offer2Pct = Math.round(
    ((selectedItem.pricePerKg - offer2Price) / selectedItem.pricePerKg) * 100,
  );

  const handleSelectFruit = (item: FruitItem) => {
    setSelectedFruitId(item.id);
    setQtyKg(1);
  };

  return (
    <div className="min-h-screen bg-surface-ground flex flex-col">
      {/* Contextual Header */}
      <header className="bg-surface-card border-b border-outline-subtle px-4 py-3 sticky top-0 z-20">
        <div className="max-w-5xl mx-auto flex items-center gap-3">
          <button
            type="button"
            onClick={onBack}
            aria-label="Back to live map"
            className="w-11 h-11 rounded-full bg-surface-ground border border-outline-subtle text-on-surface flex items-center justify-center shrink-0 hover:bg-surface-subtle transition-colors cursor-pointer"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>
          <div className="flex-1 min-w-0">
            <h1 className="font-headline text-[18px] font-bold text-on-surface truncate">
              {cart.name}
            </h1>
            <p className="text-[13px] font-medium text-on-surface-muted tabular-nums mt-0.5">
              {cart.distanceKm} km · {cart.walkMin} {t.minWalk} ·{' '}
              <span className={cart.isOpen ? 'text-primary font-semibold' : 'text-crisp-red font-semibold'}>
                {cart.isOpen ? t.openNow : t.cartClosed}
              </span>
            </p>
          </div>
        </div>
      </header>

      {/* Flash Clearance Active Banner */}
      {cart.isFlashDeal && (
        <div className="bg-flash-deal-coral-container border-b border-flash-deal-coral px-4 py-2.5">
          <div className="max-w-5xl mx-auto flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Zap className="w-5 h-5 text-flash-deal-coral fill-flash-deal-coral shrink-0" />
              <span className="text-[15px] font-semibold text-on-flash-deal-coral-container">
                {t.flashClearanceActive}
              </span>
            </div>
            <span className="px-3 py-1 rounded-full bg-surface-card border border-flash-deal-coral text-on-flash-deal-coral-container text-[13px] font-semibold tabular-nums whitespace-nowrap">
              {formatTimer(cart.flashSecondsLeft)} {t.left}
            </span>
          </div>
        </div>
      )}

      {/* Main Content Grid (Stacks on mobile matching Stitch, 2-column on desktop) */}
      <main className="flex-1 w-full max-w-5xl mx-auto flex flex-col lg:grid lg:grid-cols-12 lg:gap-8 lg:px-6 lg:py-8 justify-between">
        {/* Fruit Stock List */}
        <section
          aria-label="Available fruits on cart"
          className="px-4 py-4 lg:p-0 lg:col-span-7 flex flex-col gap-3"
        >
          {cart.items.map((item) => {
            const isSelected = item.id === selectedItem.id;
            const outOfStock = item.stockKg <= 0;
            return (
              <button
                key={item.id}
                type="button"
                disabled={outOfStock}
                onClick={() => handleSelectFruit(item)}
                className={`w-full text-left bg-surface-card rounded-2xl p-3.5 shadow-sm flex items-center gap-3.5 transition-all cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${
                  isSelected
                    ? 'border-2 border-primary'
                    : 'border border-outline-subtle hover:border-primary/50'
                }`}
              >
                <FruitThumb
                  fruitKey={item.key}
                  alt={FRUIT_NAMES[item.key][language]}
                  className="w-16 h-16 rounded-xl shrink-0"
                />
                <div className="flex-1 min-w-0">
                  <h2 className="text-[16px] font-semibold text-on-surface truncate">
                    {FRUIT_NAMES[item.key][language]}
                  </h2>
                  <p className="text-[13px] font-medium text-on-surface-muted tabular-nums mt-0.5">
                    {outOfStock
                      ? 'Sold out'
                      : `${item.stockKg} kg ${t.remaining}`}
                  </p>
                </div>
                <div className="text-right shrink-0">
                  {item.originalPricePerKg &&
                    item.originalPricePerKg > item.pricePerKg && (
                      <span className="text-xs font-semibold text-on-surface-muted line-through tabular-nums block">
                        ₹{item.originalPricePerKg}/kg
                      </span>
                    )}
                  <span
                    className={`font-price text-[22px] font-extrabold tabular-nums ${
                      isSelected ? 'text-primary' : 'text-on-surface'
                    }`}
                  >
                    ₹{item.pricePerKg}/kg
                  </span>
                </div>
              </button>
            );
          })}
        </section>

        {/* Bottom 1-Tap Bargain Action Sheet (Sticky panel on desktop) */}
        <section
          aria-label="Reserve or make a quick offer"
          className="lg:col-span-5 lg:self-start lg:sticky lg:top-24 bg-surface-card rounded-t-3xl lg:rounded-3xl border-t lg:border border-outline-subtle shadow-xl lg:shadow-sm px-4 pt-4 pb-24 lg:p-6 flex flex-col gap-4 mt-2 lg:mt-0"
        >
          <div className="flex items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="text-xs font-semibold text-on-surface-muted">
                {t.selectedFruit}
              </p>
              <h3 className="font-headline text-[18px] font-bold text-on-surface truncate">
                {FRUIT_NAMES[selectedItem.key][language]}
              </h3>
            </div>

            {/* Quantity Stepper */}
            <div
              role="group"
              aria-label="Select weight in kg"
              className="inline-flex items-center gap-1 bg-surface-subtle p-1 rounded-xl border border-outline-subtle shrink-0"
            >
              <button
                type="button"
                aria-label="Decrease kg"
                disabled={safeQty <= 1}
                onClick={() => setQtyKg((q) => Math.max(1, q - 1))}
                className="w-11 h-11 rounded-lg bg-surface-card border border-outline-subtle text-on-surface inline-flex items-center justify-center active:scale-95 transition-transform disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
              >
                <Minus className="w-4 h-4" />
              </button>
              <span className="w-14 text-center font-headline text-[17px] font-bold text-on-surface tabular-nums whitespace-nowrap">
                {safeQty} kg
              </span>
              <button
                type="button"
                aria-label="Increase kg"
                disabled={safeQty >= maxQty}
                onClick={() => setQtyKg((q) => Math.min(maxQty, q + 1))}
                className="w-11 h-11 rounded-lg bg-fresh-leaf-green-container border border-primary text-on-fresh-leaf-green-container inline-flex items-center justify-center active:scale-95 transition-transform disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
              >
                <Plus className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Primary Reserve Button */}
          <button
            type="button"
            disabled={selectedItem.stockKg <= 0}
            onClick={() => onReserve(cart, selectedItem, safeQty)}
            className="w-full min-h-12 px-5 py-3 rounded-xl bg-primary text-on-primary text-[15px] font-semibold inline-flex items-center justify-center gap-2 shadow-sm hover:bg-fresh-leaf-green active:scale-[0.98] transition-all tabular-nums disabled:opacity-50 cursor-pointer disabled:cursor-not-allowed"
          >
            <ShoppingBag className="w-5 h-5" />
            <span>
              {t.reserveAt} {safeQty} kg at ₹{selectedItem.pricePerKg}/kg · ₹
              {safeQty * selectedItem.pricePerKg}
            </span>
          </button>

          {/* Structured 1-Tap Quick Offer Presets */}
          <div className="flex flex-col gap-2">
            <span className="text-xs font-semibold text-on-surface-muted text-center">
              {t.makeQuickOffer}
            </span>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                disabled={selectedItem.stockKg <= 0}
                onClick={() =>
                  onSendOffer(cart, selectedItem, safeQty, offer1Price)
                }
                className="min-h-12 px-3 py-2 rounded-full bg-mango-amber-container text-on-mango-amber-container border border-mango-amber text-[13px] font-semibold inline-flex items-center justify-center tabular-nums hover:bg-mango-amber/25 active:scale-[0.98] transition-all disabled:opacity-50 cursor-pointer whitespace-nowrap"
              >
                {t.offerLabel} ₹{offer1Price}/kg (-{offer1Pct}%)
              </button>
              <button
                type="button"
                disabled={selectedItem.stockKg <= 0}
                onClick={() =>
                  onSendOffer(cart, selectedItem, safeQty, offer2Price)
                }
                className="min-h-12 px-3 py-2 rounded-full bg-flash-deal-coral-container text-on-flash-deal-coral-container border border-flash-deal-coral text-[13px] font-semibold inline-flex items-center justify-center tabular-nums hover:bg-flash-deal-coral/20 active:scale-[0.98] transition-all disabled:opacity-50 cursor-pointer whitespace-nowrap"
              >
                {t.offerLabel} ₹{offer2Price}/kg (-{offer2Pct}%)
              </button>
            </div>
          </div>
        </section>
      </main>
    </div>
  );
}
