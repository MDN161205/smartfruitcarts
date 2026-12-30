import {useMemo, useState} from 'react';
import {
  Flame,
  LocateFixed,
  Search,
  Store,
  Zap,
  ChevronUp,
  ChevronDown,
  X,
} from 'lucide-react';
import {Language, Pushcart} from '../types';
import {FRUIT_NAMES, FRUIT_SHORT_NAMES, TRANSLATIONS} from '../i18n';

type CartFilter = 'all' | 'flash' | 'under1km';

interface BuyerMapScreenProps {
  language: Language;
  carts: Pushcart[];
  onSelectCart: (cartId: string) => void;
}

export function BuyerMapScreen({
  language,
  carts,
  onSelectCart,
}: BuyerMapScreenProps) {
  const t = TRANSLATIONS[language];
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<CartFilter>('all');
  const [highlightedCartId, setHighlightedCartId] = useState<string | null>(
    carts[0]?.id ?? null,
  );
  const [sheetExpanded, setSheetExpanded] = useState(true);
  const [locatedPing, setLocatedPing] = useState(false);

  const visibleCarts = useMemo(() => {
    const q = search.trim().toLowerCase();
    return carts.filter((cart) => {
      if (!cart.isOpen) return false;
      if (filter === 'flash' && !cart.isFlashDeal) return false;
      if (filter === 'under1km' && cart.distanceKm >= 1) return false;
      if (!q) return true;
      const matchesCart =
        cart.name.toLowerCase().includes(q) ||
        cart.locationLabel.toLowerCase().includes(q);
      const matchesFruit = cart.items.some(
        (item) =>
          item.stockKg > 0 &&
          (item.name.toLowerCase().includes(q) ||
            item.shortName.toLowerCase().includes(q) ||
            FRUIT_NAMES[item.key][language].toLowerCase().includes(q)),
      );
      return matchesCart || matchesFruit;
    });
  }, [carts, filter, search, language]);

  const handleRecenter = () => {
    setLocatedPing(true);
    setTimeout(() => setLocatedPing(false), 1200);
  };

  return (
    <div className="min-h-screen bg-surface-ground flex flex-col lg:grid lg:grid-cols-12">
      {/* Left / Main Map Area */}
      <div className="flex flex-col lg:col-span-7 xl:col-span-8 lg:h-screen lg:sticky lg:top-0">
        {/* Top Search Bar & Filter Chips */}
        <header className="relative z-20 px-4 pt-4 pb-3 bg-surface-card border-b border-outline-subtle flex flex-col gap-3">
          <div className="flex items-center gap-2">
            <div className="flex-1 flex items-center gap-2 min-h-12 px-3 rounded-xl bg-surface-ground border border-outline-subtle focus-within:border-primary focus-within:ring-2 focus-within:ring-primary/15">
              <Search className="w-5 h-5 text-on-surface-muted shrink-0" />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder={t.searchPlaceholder}
                aria-label="Search fruits nearby"
                className="w-full bg-transparent border-0 p-0 text-[15px] text-on-surface placeholder:text-on-surface-muted focus:outline-none"
              />
              {search && (
                <button
                  type="button"
                  onClick={() => setSearch('')}
                  aria-label="Clear search"
                  className="p-1 text-on-surface-muted hover:text-on-surface cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
            </div>
            <button
              type="button"
              onClick={handleRecenter}
              aria-label="Current location"
              className={`w-12 h-12 rounded-xl flex items-center justify-center shrink-0 transition-colors cursor-pointer ${
                locatedPing
                  ? 'bg-primary text-on-primary'
                  : 'bg-fresh-leaf-green-container text-primary hover:bg-primary/15'
              }`}
            >
              <LocateFixed className="w-5 h-5" />
            </button>
          </div>

          {/* Horizontal Filter Chips */}
          <div className="flex items-center gap-2 overflow-x-auto pb-0.5 no-scrollbar">
            <button
              type="button"
              aria-pressed={filter === 'all'}
              onClick={() => setFilter('all')}
              className={`min-h-11 px-4 rounded-full text-[13px] font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                filter === 'all'
                  ? 'bg-primary text-on-primary shadow-sm'
                  : 'bg-surface-card border border-outline-subtle text-on-surface hover:bg-surface-subtle'
              }`}
            >
              {t.allCarts}
            </button>
            <button
              type="button"
              aria-pressed={filter === 'flash'}
              onClick={() => setFilter('flash')}
              className={`min-h-11 px-4 rounded-full text-[13px] font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                filter === 'flash'
                  ? 'bg-flash-deal-coral text-on-primary shadow-sm border border-flash-deal-coral'
                  : 'bg-flash-deal-coral-container text-on-flash-deal-coral-container border border-flash-deal-coral hover:bg-flash-deal-coral/15'
              }`}
            >
              <Flame className="w-4 h-4" />
              <span>{t.eveningFlashDeals}</span>
            </button>
            <button
              type="button"
              aria-pressed={filter === 'under1km'}
              onClick={() => setFilter('under1km')}
              className={`min-h-11 px-4 rounded-full text-[13px] font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                filter === 'under1km'
                  ? 'bg-primary text-on-primary shadow-sm border border-primary'
                  : 'bg-surface-card border border-outline-subtle text-on-surface hover:bg-surface-subtle'
              }`}
            >
              {t.under1Km}
            </button>
          </div>
        </header>

        {/* Interactive Hyperlocal Pushcart Map */}
        <section
          aria-label="Live pushcart map"
          className="relative flex-1 min-h-[290px] lg:min-h-0 bg-[#EEF2F6] overflow-hidden"
        >
          {/* Crisp Neighborhood Street Grid SVG */}
          <svg
            className="w-full h-full block"
            viewBox="0 0 390 320"
            preserveAspectRatio="xMidYMid slice"
            aria-hidden="true"
          >
            <rect width="390" height="320" fill="#EEF2F6" />
            {/* Subtle city blocks */}
            <rect x="148" y="18" width="128" height="92" rx="10" fill="#E6ECF2" />
            <rect x="200" y="150" width="76" height="82" rx="10" fill="#E6ECF2" />
            <rect x="24" y="158" width="126" height="66" rx="10" fill="#E6ECF2" />
            <rect x="308" y="18" width="66" height="88" rx="10" fill="#E6ECF2" />
            <rect x="302" y="142" width="72" height="92" rx="10" fill="#E6ECF2" />
            <rect x="24" y="258" width="132" height="46" rx="10" fill="#E6ECF2" />
            {/* Gandhi Park */}
            <rect x="24" y="22" width="110" height="88" rx="16" fill="#DCFCE7" />
            <path d="M40 94 Q68 58 118 82" stroke="#BBF7D0" strokeWidth="6" fill="none" strokeLinecap="round" />
            <text
              x="44"
              y="66"
              fill="#006E2D"
              fontFamily="DM Sans, sans-serif"
              fontSize="11"
              fontWeight="700"
            >
              Gandhi Park
            </text>
            {/* Minor lanes */}
            <path d="M0 190 L165 186" stroke="#FFFFFF" strokeWidth="5" opacity="0.85" />
            <path d="M235 0 L240 130" stroke="#FFFFFF" strokeWidth="5" opacity="0.85" />
            {/* Main Roads */}
            <path
              d="M0 140 L390 120"
              stroke="#FFFFFF"
              strokeWidth="15"
              strokeLinecap="round"
            />
            <path
              d="M0 242 L390 250"
              stroke="#FFFFFF"
              strokeWidth="11"
              strokeLinecap="round"
            />
            <path
              d="M165 0 L185 320"
              stroke="#FFFFFF"
              strokeWidth="15"
              strokeLinecap="round"
            />
            <path
              d="M300 0 L285 320"
              stroke="#FFFFFF"
              strokeWidth="11"
              strokeLinecap="round"
            />
            {/* Road Labels */}
            <text
              x="36"
              y="138"
              fill="#475569"
              fontFamily="DM Sans, sans-serif"
              fontSize="10"
              fontWeight="600"
            >
              Bus Stand Road
            </text>
            <text
              x="198"
              y="248"
              fill="#475569"
              fontFamily="DM Sans, sans-serif"
              fontSize="10"
              fontWeight="600"
            >
              Market Cross
            </text>
          </svg>

          {/* User Current Location Marker */}
          <div
            className="absolute flex items-center justify-center -translate-x-1/2 -translate-y-1/2 pointer-events-none"
            style={{left: '48%', top: '53%'}}
            aria-label="Your location"
          >
            <span
              className={`w-10 h-10 rounded-full bg-fresh-leaf-green-container flex items-center justify-center ${
                locatedPing ? 'animate-soft-pulse' : 'opacity-80'
              }`}
            />
            <span className="absolute w-4 h-4 rounded-full bg-primary border-2 border-on-primary shadow-sm" />
          </div>

          {/* Interactive Pushcart Pins */}
          {visibleCarts.map((cart) => {
            const featured =
              cart.items.find((i) => i.key === cart.featuredFruitKey) ??
              cart.items[0];
            const isSelected = highlightedCartId === cart.id;
            const leftPct = `${(cart.mapX / 390) * 100}%`;
            const topPct = `${(cart.mapY / 320) * 100}%`;

            return (
              <button
                key={cart.id}
                type="button"
                onClick={() => {
                  setHighlightedCartId(cart.id);
                  if (isSelected) {
                    onSelectCart(cart.id);
                  }
                }}
                style={{left: leftPct, top: topPct}}
                aria-label={`${cart.name}, ${featured.name} ${featured.pricePerKg} rupees per kg`}
                className={`absolute -translate-x-1/2 -translate-y-full flex flex-col items-center gap-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary rounded-xl transition-transform cursor-pointer ${
                  isSelected ? 'z-20 scale-110' : 'z-10 hover:scale-105'
                }`}
              >
                <span
                  className={`px-2.5 py-0.5 rounded-full text-[13px] font-bold font-price tabular-nums shadow-md inline-flex items-center gap-1 whitespace-nowrap ${
                    cart.isFlashDeal
                      ? 'bg-flash-deal-coral-container text-on-flash-deal-coral-container border-2 border-flash-deal-coral'
                      : isSelected
                        ? 'bg-surface-card border-2 border-primary text-on-surface'
                        : 'bg-surface-card border border-outline text-on-surface'
                  }`}
                >
                  {cart.isFlashDeal && (
                    <Flame className="w-3.5 h-3.5 text-flash-deal-coral" />
                  )}
                  ₹{featured.pricePerKg}/kg
                </span>
                <span
                  className={`w-11 h-11 rounded-full shadow-lg flex items-center justify-center border-2 border-on-primary ${
                    cart.isFlashDeal
                      ? 'bg-mango-amber text-on-mango-amber-container'
                      : isSelected
                        ? 'bg-primary text-on-primary'
                        : 'bg-fresh-leaf-green text-on-primary'
                  }`}
                >
                  <Store className="w-5 h-5" />
                </span>
              </button>
            );
          })}

          {visibleCarts.length === 0 && (
            <div className="absolute inset-0 flex items-center justify-center p-4 bg-surface-ground/70 backdrop-blur-[1px]">
              <div className="bg-surface-card border border-outline-subtle rounded-2xl px-5 py-4 text-center shadow-sm max-w-xs">
                <p className="font-headline text-base font-bold text-on-surface">
                  No open carts match your filter
                </p>
                <p className="text-sm text-on-surface-muted mt-1">
                  Try clearing your search or switching back to All Carts.
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setSearch('');
                    setFilter('all');
                  }}
                  className="mt-3 min-h-11 px-4 rounded-xl bg-primary text-on-primary text-sm font-semibold cursor-pointer"
                >
                  Show All Carts
                </button>
              </div>
            </div>
          )}
        </section>
      </div>

      {/* Bottom Sheet (Mobile) / Right Docked Feed (Desktop) */}
      <section
        aria-label="Nearby pushcarts"
        className="relative z-20 lg:col-span-5 xl:col-span-4 bg-surface-card rounded-t-3xl lg:rounded-none border-t lg:border-t-0 lg:border-l border-outline-subtle shadow-xl lg:shadow-none px-4 pt-2 pb-24 lg:pb-8 lg:pt-6 flex flex-col gap-3.5 -mt-4 lg:mt-0 lg:h-screen lg:overflow-y-auto"
      >
        {/* Drag / Collapse Handle (mobile only) */}
        <button
          type="button"
          onClick={() => setSheetExpanded((prev) => !prev)}
          aria-label={sheetExpanded ? 'Collapse cart list' : 'Expand cart list'}
          className="lg:hidden flex flex-col items-center gap-1 py-1 cursor-pointer"
        >
          <span className="w-10 h-1.5 rounded-full bg-outline" />
          <span className="text-[11px] font-semibold text-on-surface-muted inline-flex items-center gap-0.5">
            {sheetExpanded ? (
              <>
                <ChevronDown className="w-3.5 h-3.5" /> Hide list
              </>
            ) : (
              <>
                <ChevronUp className="w-3.5 h-3.5" /> Show carts
              </>
            )}
          </span>
        </button>

        <div className="flex items-center justify-between gap-2 px-0.5">
          <h2 className="font-headline text-[18px] font-bold text-on-surface">
            {visibleCarts.length} {t.pushcartsNearby}
          </h2>
          <span className="text-xs font-semibold text-primary">
            {t.liveStock}
          </span>
        </div>

        <div
          className={`${sheetExpanded ? 'flex' : 'hidden'} lg:flex flex-col gap-3`}
        >
            {visibleCarts.map((cart, index) => {
              const isHighlighted = highlightedCartId === cart.id;
              return (
                <article
                  key={cart.id}
                  onClick={() => setHighlightedCartId(cart.id)}
                  className={`bg-surface-ground rounded-2xl p-4 flex flex-col gap-3 transition-colors cursor-pointer ${
                    cart.isFlashDeal
                      ? isHighlighted
                        ? 'border-2 border-flash-deal-coral'
                        : 'border border-flash-deal-coral'
                      : isHighlighted
                        ? 'border-2 border-primary'
                        : 'border border-outline-subtle hover:border-primary/40'
                  }`}
                >
                  <header className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <h3 className="text-[16px] font-semibold text-on-surface leading-snug">
                        {cart.name}
                      </h3>
                      <p className="text-[13px] font-medium text-on-surface-muted tabular-nums mt-0.5">
                        {cart.distanceKm} {t.kmAway} · {cart.walkMin} {t.minWalk}
                      </p>
                    </div>
                    {cart.isFlashDeal ? (
                      <span
                        role="status"
                        className="px-2.5 py-1 rounded-full bg-flash-deal-coral-container text-on-flash-deal-coral-container text-xs font-semibold inline-flex items-center gap-1 shrink-0 whitespace-nowrap"
                      >
                        <Zap className="w-3.5 h-3.5 text-flash-deal-coral fill-flash-deal-coral" />
                        {t.flashDeal}
                      </span>
                    ) : (
                      <span
                        role="status"
                        className="px-2.5 py-1 rounded-full bg-fresh-leaf-green-container text-on-fresh-leaf-green-container text-xs font-semibold inline-flex items-center gap-1.5 shrink-0 whitespace-nowrap"
                      >
                        {t.openNow}
                      </span>
                    )}
                  </header>

                  <div className="flex items-center gap-2 overflow-x-auto no-scrollbar">
                    {cart.items.slice(0, 3).map((item, itemIdx) => (
                      <span
                        key={item.id}
                        className={`px-3 py-1 rounded-full text-[13px] font-semibold tabular-nums whitespace-nowrap shrink-0 ${
                          cart.isFlashDeal && itemIdx === 0
                            ? 'bg-mango-amber-container text-on-mango-amber-container'
                            : 'bg-surface-card border border-outline-subtle text-on-surface'
                        }`}
                      >
                        {FRUIT_SHORT_NAMES[item.key][language]} {item.stockKg}kg · ₹
                        {item.pricePerKg}/kg
                      </span>
                    ))}
                  </div>

                  <footer>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onSelectCart(cart.id);
                      }}
                      className={`w-full min-h-12 px-6 rounded-xl text-[15px] font-semibold inline-flex items-center justify-center transition-all active:scale-[0.98] cursor-pointer ${
                        index === 0 || isHighlighted
                          ? 'bg-primary text-on-primary shadow-sm hover:bg-fresh-leaf-green'
                          : 'bg-surface-card border border-outline text-on-surface hover:bg-surface-subtle'
                      }`}
                    >
                      {t.viewCart}
                    </button>
                  </footer>
                </article>
              );
            })}
        </div>
      </section>
    </div>
  );
}
