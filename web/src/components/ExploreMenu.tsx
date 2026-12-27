import React, { useEffect, useState } from 'react';
import { ArrowLeft, Clock, Flame, Plus, Search, ShieldAlert, ShieldCheck, Star } from 'lucide-react';
import { api, type CartView, type Dish, type Restaurant } from '../api';

interface ExploreMenuProps {
  city: string;
  onCartChange: (cart: CartView) => void;
}

export const ExploreMenu: React.FC<ExploreMenuProps> = ({ city, onCartChange }) => {
  const [restaurants, setRestaurants] = useState<Restaurant[]>([]);
  const [selected, setSelected] = useState<Restaurant | null>(null);
  const [dishes, setDishes] = useState<Dish[]>([]);
  const [filteredUnsafe, setFilteredUnsafe] = useState(0);
  const [safeOnly, setSafeOnly] = useState(false);
  const [query, setQuery] = useState('');
  const [openOnly, setOpenOnly] = useState(false);
  const [toast, setToast] = useState<{ msg: string; error?: boolean } | null>(null);

  const showToast = (msg: string, error = false) => {
    setToast({ msg, error });
    setTimeout(() => setToast(null), 3500);
  };

  useEffect(() => {
    api
      .restaurants({
        city,
        ...(query ? { query } : {}),
        ...(openOnly ? { open_only: 'true' } : {}),
      })
      .then((res) => setRestaurants(res.restaurants))
      .catch(() => {});
  }, [city, query, openOnly]);

  const openMenu = async (rest: Restaurant, onlySafe = safeOnly) => {
    setSelected(rest);
    const res = await api.menu(rest.id, onlySafe);
    setDishes(res.dishes);
    setFilteredUnsafe(res.filtered_out_unsafe);
  };

  const handleAdd = async (dish: Dish) => {
    try {
      const cart = await api.addToCart(dish.id, 1, 'add');
      onCartChange(cart);
      showToast(`Added ${dish.name} to cart`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Blocked by safety filter', true);
    }
  };

  return (
    <div className="space-y-4">
      {toast && (
        <div
          className={`fixed bottom-6 left-1/2 -translate-x-1/2 z-50 px-5 py-3 rounded-xl border text-[14px] font-semibold shadow-lg ${
            toast.error
              ? 'bg-red-50 border-red-300 text-red-800'
              : 'bg-emerald-50 border-emerald-300 text-emerald-800'
          }`}
        >
          {toast.msg}
        </div>
      )}

      {!selected ? (
        <>
          <div className="flex flex-wrap items-center gap-3">
            <div className="relative flex-1 min-w-[220px]">
              <Search className="w-4 h-4 text-zinc-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={`Search restaurants or cuisines in ${city}...`}
                className="w-full pl-10 pr-4 py-3 rounded-xl bg-white border border-zinc-200 text-[15px] text-zinc-900 placeholder:text-zinc-400 focus:outline-none focus:border-orange-500 focus:ring-2 focus:ring-orange-100 shadow-sm"
              />
            </div>
            <label className="flex items-center gap-2 px-4 py-3 rounded-xl bg-white border border-zinc-200 text-[14px] font-medium text-zinc-700 cursor-pointer shadow-sm">
              <input
                type="checkbox"
                checked={openOnly}
                onChange={(e) => setOpenOnly(e.target.checked)}
                className="accent-orange-600 w-4 h-4"
              />
              Open now
            </label>
          </div>

          <div className="grid sm:grid-cols-2 gap-3.5">
            {restaurants.map((r) => (
              <button
                key={r.id}
                onClick={() => openMenu(r)}
                className="surface-card rounded-2xl p-5 text-left hover:border-orange-300 transition group"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-display text-[16px] font-bold text-zinc-900 group-hover:text-orange-600 transition">
                        {r.name}
                      </span>
                      <span className="text-[12px] font-mono text-zinc-400">{r.id}</span>
                    </div>
                    <p className="text-[14px] text-zinc-500 mt-0.5">{r.cuisine}</p>
                  </div>
                  <div className="flex flex-col items-end gap-1.5">
                    <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-lg bg-emerald-600 text-white text-[13px] font-semibold">
                      <Star className="w-3.5 h-3.5 fill-current" /> {r.rating}
                    </span>
                    {!r.is_open && (
                      <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-red-100 text-red-700">
                        CLOSED
                      </span>
                    )}
                  </div>
                </div>

                <p className="text-[13px] text-zinc-500 line-clamp-2 mt-2.5">{r.description}</p>

                <div className="flex items-center justify-between mt-3.5 pt-3 border-t border-zinc-100 text-[13px] text-zinc-600 font-medium">
                  <span className="flex items-center gap-1.5">
                    <Clock className="w-4 h-4 text-orange-600" /> ~{r.eta_minutes} mins • {r.distance_km} km
                  </span>
                  {r.has_injection_flag && (
                    <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-amber-800 bg-amber-100 px-2.5 py-0.5 rounded-full">
                      <ShieldAlert className="w-3.5 h-3.5" /> Sanitized
                    </span>
                  )}
                </div>
              </button>
            ))}
          </div>
        </>
      ) : (
        <div className="space-y-4">
          <div className="surface-card rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <button
                onClick={() => setSelected(null)}
                className="p-2.5 rounded-xl bg-zinc-100 hover:bg-zinc-200 text-zinc-700 transition"
              >
                <ArrowLeft className="w-4 h-4" />
              </button>
              <div>
                <div className="flex items-center gap-2">
                  <h3 className="font-display text-lg font-bold text-zinc-900">{selected.name}</h3>
                  {!selected.is_open && (
                    <span className="text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-red-100 text-red-700">
                      CLOSED — Orders Disabled
                    </span>
                  )}
                </div>
                <p className="text-[13px] text-zinc-500">
                  {selected.cuisine} • ~{selected.eta_minutes} min • {filteredUnsafe} dish(es) flagged for your profile
                </p>
              </div>
            </div>
            <label className="flex items-center gap-2 text-[14px] font-medium text-zinc-700 bg-zinc-50 px-3.5 py-2 rounded-xl border border-zinc-200 cursor-pointer">
              <input
                type="checkbox"
                checked={safeOnly}
                onChange={(e) => {
                  setSafeOnly(e.target.checked);
                  openMenu(selected, e.target.checked);
                }}
                className="accent-emerald-600 w-4 h-4"
              />
              Safe dishes only
            </label>
          </div>

          <div className="grid sm:grid-cols-2 gap-3.5">
            {dishes.map((d) => {
              const safe = Boolean(d.diet_ok && d.allergen_safe);
              return (
                <div
                  key={d.id}
                  className={`surface-card rounded-2xl p-4 flex flex-col justify-between gap-3 ${
                    !safe ? 'bg-zinc-50/90 border-red-200' : ''
                  }`}
                >
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="flex items-center gap-2">
                          <span
                            className={`w-3 h-3 rounded-sm border shrink-0 ${
                              d.veg_type === 'veg'
                                ? 'border-emerald-600 bg-emerald-600'
                                : d.veg_type === 'egg'
                                  ? 'border-amber-500 bg-amber-500'
                                  : 'border-red-600 bg-red-600'
                            }`}
                          />
                          <span className="text-[15px] font-semibold text-zinc-900">{d.name}</span>
                        </div>
                        <div className="flex flex-wrap items-center gap-1.5 mt-2">
                          {d.jain_friendly && (
                            <span className="text-[12px] px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 font-medium">
                              Jain
                            </span>
                          )}
                          <span className="text-[12px] px-2 py-0.5 rounded-full bg-orange-100 text-orange-700 inline-flex items-center gap-1 font-medium">
                            <Flame className="w-3 h-3" /> {d.spice_level}/5
                          </span>
                          <span className="text-[12px] text-zinc-500">{d.prep_minutes}m prep</span>
                          {d.allergens.map((a) => (
                            <span key={a} className="text-[12px] px-2 py-0.5 rounded-full bg-zinc-100 text-zinc-600">
                              {a.replace('_', ' ')}
                            </span>
                          ))}
                        </div>
                      </div>
                      <span className="font-display text-[16px] font-bold text-zinc-900">₹{d.price}</span>
                    </div>

                    {!safe && d.blocked_reasons && d.blocked_reasons.length > 0 && (
                      <div className="mt-3 rounded-xl bg-red-50 border border-red-200 px-3 py-2 text-[13px] text-red-700 flex items-start gap-2">
                        <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" />
                        <span>{d.blocked_reasons.join('; ')}</span>
                      </div>
                    )}
                  </div>

                  <div className="flex items-center justify-between pt-3 border-t border-zinc-100">
                    {safe ? (
                      <span className="text-[13px] text-emerald-700 inline-flex items-center gap-1.5 font-medium">
                        <ShieldCheck className="w-4 h-4" /> Safe for you
                      </span>
                    ) : (
                      <span className="text-[13px] text-red-600 font-medium">Blocked by profile</span>
                    )}
                    <button
                      onClick={() => handleAdd(d)}
                      className={`px-4 py-2 rounded-xl text-[13px] font-semibold inline-flex items-center gap-1.5 transition ${
                        safe && selected.is_open
                          ? 'brand-btn'
                          : 'bg-zinc-100 hover:bg-zinc-200 text-zinc-600'
                      }`}
                    >
                      <Plus className="w-4 h-4" /> Add
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
};
