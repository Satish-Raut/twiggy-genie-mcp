import React, { useState } from 'react';
import { ArrowLeft, Flame, ShieldCheck, UserCheck } from 'lucide-react';
import { ALLERGEN_OPTIONS, api, CITIES, setToken, type DietType, type UserProfile } from '../api';

interface AuthModalProps {
  onAuth: (user: UserProfile) => void;
  initialMode?: 'signup' | 'login';
  onClose?: () => void;
}

const DIETS: Array<{ value: DietType; label: string; activeClass: string }> = [
  { value: 'veg', label: 'Veg', activeClass: 'border-emerald-600 bg-emerald-50 text-emerald-800' },
  { value: 'jain', label: 'Jain', activeClass: 'border-amber-600 bg-amber-50 text-amber-800' },
  { value: 'eggetarian', label: 'Egg', activeClass: 'border-yellow-600 bg-yellow-50 text-yellow-800' },
  { value: 'nonveg', label: 'Non-Veg', activeClass: 'border-red-600 bg-red-50 text-red-800' },
];

export const AuthModal: React.FC<AuthModalProps> = ({ onAuth, initialMode = 'signup', onClose }) => {
  const [mode, setMode] = useState<'signup' | 'login'>(initialMode);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [city, setCity] = useState('Bengaluru');
  const [diet, setDiet] = useState<DietType>('veg');
  const [allergens, setAllergens] = useState<string[]>(['peanut']);
  const [budget, setBudget] = useState(500);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const toggleAllergen = (a: string) => {
    setAllergens((prev) => (prev.includes(a) ? prev.filter((x) => x !== a) : [...prev, a]));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const res =
        mode === 'signup'
          ? await api.signup({
              name: name || email.split('@')[0] || 'Foodie',
              email,
              password,
              city,
              diet,
              allergens,
              default_budget: budget,
            })
          : await api.login(email, password);
      setToken(res.token);
      onAuth(res.user);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Authentication failed');
    } finally {
      setLoading(false);
    }
  };

  const handleQuickDemo = async () => {
    setError('');
    setLoading(true);
    try {
      const res = await api.evalToken({ diet, allergens, city, budget });
      setToken(res.token);
      onAuth(res.profile);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to start demo session');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen w-full flex items-center justify-center p-4 bg-[#F6F5F2]">
      <div className="w-full max-w-4xl grid md:grid-cols-5 surface-card rounded-3xl overflow-hidden shadow-lg">
        {/* Left Brand Column */}
        <div className="md:col-span-2 p-8 flex flex-col justify-between bg-gradient-to-br from-orange-600 to-orange-500 text-white">
          <div>
            <div className="flex items-center gap-3 mb-6">
              <div className="w-11 h-11 rounded-2xl bg-white/20 flex items-center justify-center">
                <Flame className="w-6 h-6 text-white" />
              </div>
              <div>
                <h1 className="font-display text-2xl font-extrabold tracking-tight">Twiggy</h1>
                <p className="text-sm text-orange-100">Smart Food Ordering</p>
              </div>
            </div>
            <p className="text-[15px] text-orange-50 leading-relaxed">
              Order naturally in English or Hinglish. Your diet, allergies, budget, and delivery address are protected automatically on every order.
            </p>
          </div>

          <div className="space-y-3 mt-8">
            {[
              '120 restaurants across 6 Indian cities',
              'Hard allergen & diet protection in code',
              'Always confirms before placing an order',
              'Real-time order tracking from kitchen to door',
            ].map((item) => (
              <div key={item} className="flex items-start gap-2.5 text-[14px] text-white/95">
                <ShieldCheck className="w-4 h-4 shrink-0 mt-1 text-orange-100" />
                <span>{item}</span>
              </div>
            ))}
          </div>
        </div>

        {/* Right Form Column */}
        <div className="md:col-span-3 p-8 bg-white">
          {onClose && (
            <button
              type="button"
              onClick={onClose}
              className="mb-5 inline-flex items-center gap-2 text-sm font-semibold text-zinc-500 transition hover:text-orange-600"
            >
              <ArrowLeft className="h-4 w-4" />
              Back to home
            </button>
          )}
          <div className="flex items-center justify-between mb-6">
            <h2 className="font-display text-2xl font-bold text-zinc-900">
              {mode === 'signup' ? 'Create profile' : 'Sign in'}
            </h2>
            <div className="flex rounded-xl bg-zinc-100 p-1 border border-zinc-200">
              <button
                type="button"
                onClick={() => setMode('signup')}
                className={`px-3.5 py-1.5 text-[13px] font-semibold rounded-lg transition ${
                  mode === 'signup' ? 'bg-white text-orange-600 shadow-sm' : 'text-zinc-500 hover:text-zinc-900'
                }`}
              >
                Sign up
              </button>
              <button
                type="button"
                onClick={() => setMode('login')}
                className={`px-3.5 py-1.5 text-[13px] font-semibold rounded-lg transition ${
                  mode === 'login' ? 'bg-white text-orange-600 shadow-sm' : 'text-zinc-500 hover:text-zinc-900'
                }`}
              >
                Log in
              </button>
            </div>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            {mode === 'signup' && (
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[13px] font-medium text-zinc-600 mb-1">Name</label>
                  <input
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Your name"
                    className="w-full rounded-xl bg-zinc-50 border border-zinc-200 px-3.5 py-2.5 text-[14px] text-zinc-900 focus:outline-none focus:bg-white focus:border-orange-500"
                  />
                </div>
                <div>
                  <label className="block text-[13px] font-medium text-zinc-600 mb-1">City</label>
                  <select
                    value={city}
                    onChange={(e) => setCity(e.target.value)}
                    className="w-full rounded-xl bg-zinc-50 border border-zinc-200 px-3.5 py-2.5 text-[14px] text-zinc-900 focus:outline-none focus:bg-white focus:border-orange-500"
                  >
                    {CITIES.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-[13px] font-medium text-zinc-600 mb-1">Email</label>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com"
                  className="w-full rounded-xl bg-zinc-50 border border-zinc-200 px-3.5 py-2.5 text-[14px] text-zinc-900 focus:outline-none focus:bg-white focus:border-orange-500"
                />
              </div>
              <div>
                <label className="block text-[13px] font-medium text-zinc-600 mb-1">Password</label>
                <input
                  type="password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••"
                  className="w-full rounded-xl bg-zinc-50 border border-zinc-200 px-3.5 py-2.5 text-[14px] text-zinc-900 focus:outline-none focus:bg-white focus:border-orange-500"
                />
              </div>
            </div>

            {mode === 'signup' && (
              <>
                <div>
                  <label className="block text-[13px] font-medium text-zinc-600 mb-1.5">Dietary preference</label>
                  <div className="grid grid-cols-4 gap-2">
                    {DIETS.map((d) => (
                      <button
                        type="button"
                        key={d.value}
                        onClick={() => setDiet(d.value)}
                        className={`py-2 px-2 rounded-xl border text-[13px] font-semibold transition ${
                          diet === d.value ? d.activeClass : 'border-zinc-200 bg-zinc-50 text-zinc-600 hover:bg-zinc-100'
                        }`}
                      >
                        {d.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <label className="block text-[13px] font-medium text-zinc-600 mb-1.5">Allergens to avoid</label>
                  <div className="flex flex-wrap gap-1.5">
                    {ALLERGEN_OPTIONS.map((a) => {
                      const active = allergens.includes(a);
                      return (
                        <button
                          type="button"
                          key={a}
                          onClick={() => toggleAllergen(a)}
                          className={`px-3 py-1 rounded-full text-[13px] font-medium border transition ${
                            active
                              ? 'border-red-500 bg-red-50 text-red-700'
                              : 'border-zinc-200 bg-zinc-50 text-zinc-600 hover:bg-zinc-100'
                          }`}
                        >
                          {a.replace('_', ' ')}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div>
                  <label className="block text-[13px] font-medium text-zinc-600 mb-1">
                    Default budget: <span className="font-bold text-zinc-900">₹{budget}</span>
                  </label>
                  <input
                    type="range"
                    min={150}
                    max={3000}
                    step={50}
                    value={budget}
                    onChange={(e) => setBudget(Number(e.target.value))}
                    className="w-full accent-orange-600"
                  />
                </div>
              </>
            )}

            {error && (
              <div className="rounded-xl bg-red-50 border border-red-200 px-3.5 py-2.5 text-[13px] text-red-700">
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={loading}
              className="w-full brand-btn py-3 rounded-xl font-semibold text-[15px] disabled:opacity-50"
            >
              {loading ? 'Please wait...' : mode === 'signup' ? 'Continue to Twiggy' : 'Sign in'}
            </button>
          </form>

          <div className="mt-4 pt-4 border-t border-zinc-100">
            <button
              type="button"
              disabled={loading}
              onClick={handleQuickDemo}
              className="w-full py-2.5 rounded-xl bg-zinc-100 hover:bg-zinc-200 text-[13px] font-semibold text-zinc-700 flex items-center justify-center gap-2 transition"
            >
              <UserCheck className="w-4 h-4 text-orange-600" />
              Try Instant Demo (uses selected preferences)
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
