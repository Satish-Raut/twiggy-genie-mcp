import React, { useState } from 'react';
import { LogOut, MapPin, Shield, X } from 'lucide-react';
import { ALLERGEN_OPTIONS, api, CITIES, type DietType, type UserProfile } from '../api';

interface ProfileDrawerProps {
  user: UserProfile;
  onClose: () => void;
  onUpdated: (user: UserProfile) => void;
  onLogout: () => void;
}

export const ProfileDrawer: React.FC<ProfileDrawerProps> = ({ user, onClose, onUpdated, onLogout }) => {
  const [city, setCity] = useState(user.city);
  const [address, setAddress] = useState(user.address);
  const [diet, setDiet] = useState<DietType>(user.diet);
  const [allergens, setAllergens] = useState<string[]>(user.allergens);
  const [budget, setBudget] = useState(user.default_budget);
  const [saving, setSaving] = useState(false);

  const toggle = (a: string) =>
    setAllergens((prev) => (prev.includes(a) ? prev.filter((x) => x !== a) : [...prev, a]));

  const save = async () => {
    setSaving(true);
    try {
      const res = await api.updateProfile({ city, address, diet, allergens, default_budget: budget });
      onUpdated(res.user);
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-black/30 backdrop-blur-[2px]">
      <div className="w-full max-w-md h-full bg-white border-l border-zinc-200 shadow-2xl p-6 flex flex-col justify-between overflow-y-auto custom-scroll">
        <div>
          <div className="flex items-center justify-between mb-6">
            <div>
              <h3 className="font-display text-xl font-bold text-zinc-900">Your Profile</h3>
              <p className="text-[13px] text-zinc-500">{user.email}</p>
            </div>
            <button onClick={onClose} className="p-2 rounded-xl hover:bg-zinc-100 text-zinc-500">
              <X className="w-5 h-5" />
            </button>
          </div>

          <div className="space-y-5">
            <div>
              <label className="text-[13px] font-semibold text-zinc-700 mb-1.5 flex items-center gap-1.5">
                <MapPin className="w-4 h-4 text-orange-600" /> City
              </label>
              <select
                value={city}
                onChange={(e) => setCity(e.target.value)}
                className="w-full rounded-xl bg-zinc-50 border border-zinc-200 px-3.5 py-2.5 text-[14px] text-zinc-900"
              >
                {CITIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-[13px] font-semibold text-zinc-700 mb-1.5">Delivery Address</label>
              <textarea
                rows={2}
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                className="w-full rounded-xl bg-zinc-50 border border-zinc-200 px-3.5 py-2.5 text-[14px] text-zinc-900 focus:outline-none focus:bg-white focus:border-orange-500"
              />
            </div>

            <div>
              <label className="text-[13px] font-semibold text-zinc-700 mb-1.5 flex items-center gap-1.5">
                <Shield className="w-4 h-4 text-emerald-600" /> Diet Preference
              </label>
              <div className="grid grid-cols-4 gap-2">
                {(['veg', 'jain', 'eggetarian', 'nonveg'] as DietType[]).map((d) => (
                  <button
                    key={d}
                    type="button"
                    onClick={() => setDiet(d)}
                    className={`py-2 rounded-xl border text-[13px] font-semibold capitalize transition ${
                      diet === d
                        ? 'border-orange-600 bg-orange-50 text-orange-700'
                        : 'border-zinc-200 bg-zinc-50 text-zinc-600'
                    }`}
                  >
                    {d === 'eggetarian' ? 'Egg' : d}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="block text-[13px] font-semibold text-zinc-700 mb-1.5">Blocked Allergens</label>
              <div className="flex flex-wrap gap-2">
                {ALLERGEN_OPTIONS.map((a) => (
                  <button
                    key={a}
                    type="button"
                    onClick={() => toggle(a)}
                    className={`px-3 py-1.5 rounded-full border text-[13px] font-medium transition ${
                      allergens.includes(a)
                        ? 'border-red-500 bg-red-50 text-red-700'
                        : 'border-zinc-200 bg-zinc-50 text-zinc-600'
                    }`}
                  >
                    {a.replace('_', ' ')}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="block text-[13px] font-semibold text-zinc-700 mb-1.5">
                Default Budget: <span className="text-zinc-900">₹{budget}</span>
              </label>
              <input
                type="range"
                min={150}
                max={3500}
                step={50}
                value={budget}
                onChange={(e) => setBudget(Number(e.target.value))}
                className="w-full accent-orange-600"
              />
            </div>
          </div>
        </div>

        <div className="space-y-3 pt-6 border-t border-zinc-200 mt-6">
          <button
            onClick={save}
            disabled={saving}
            className="w-full brand-btn py-3 rounded-xl text-[14px] font-semibold"
          >
            {saving ? 'Saving...' : 'Save Preferences'}
          </button>
          <button
            onClick={onLogout}
            className="w-full py-2.5 rounded-xl bg-zinc-100 hover:bg-red-50 text-[13px] font-semibold text-zinc-600 hover:text-red-700 flex items-center justify-center gap-2 transition"
          >
            <LogOut className="w-4 h-4" /> Sign out
          </button>
        </div>
      </div>
    </div>
  );
};
