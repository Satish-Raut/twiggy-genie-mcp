import React from 'react';
import {
  ArrowRight,
  Check,
  Clock3,
  Flame,
  Leaf,
  MapPin,
  MessageSquareText,
  Moon,
  ShieldCheck,
  Sparkles,
  Sun,
  UtensilsCrossed,
} from 'lucide-react';

interface LandingPageProps {
  darkMode: boolean;
  isAuthenticated: boolean;
  onSignUp: () => void;
  onLogin: () => void;
  onContinue: () => void;
  onToggleTheme: () => void;
}

const features = [
  {
    icon: ShieldCheck,
    title: 'Your needs come first',
    description: 'Dietary preferences, allergens, and your budget are enforced throughout the ordering flow.',
    accent: 'bg-emerald-100 text-emerald-700',
  },
  {
    icon: MessageSquareText,
    title: 'Just say what you want',
    description: 'Tell Genie what sounds good in everyday language. Refine the cart naturally, one turn at a time.',
    accent: 'bg-orange-100 text-orange-700',
  },
  {
    icon: Clock3,
    title: 'Know what happens next',
    description: 'Review your cart before confirming, then follow your order as it makes its way to you.',
    accent: 'bg-sky-100 text-sky-700',
  },
];

export const LandingPage: React.FC<LandingPageProps> = ({
  darkMode,
  isAuthenticated,
  onSignUp,
  onLogin,
  onContinue,
  onToggleTheme,
}) => (
  <div className="min-h-screen bg-[#fffdf9] text-zinc-900 dark:bg-zinc-950 dark:text-zinc-100">
    <header className="sticky top-0 z-30 border-b border-orange-100/80 bg-[#fffdf9]/90 backdrop-blur-xl dark:border-zinc-800 dark:bg-zinc-950/90">
      <div className="mx-auto flex h-[72px] max-w-7xl items-center justify-between px-5 lg:px-8">
        <a href="#" className="flex items-center gap-3" aria-label="Twiggy Genie home">
          <span className="flex h-10 w-10 items-center justify-center rounded-2xl bg-orange-600 shadow-lg shadow-orange-600/20">
            <Flame className="h-5 w-5 text-white" />
          </span>
          <span>
            <span className="block font-display text-lg font-extrabold leading-tight tracking-tight">Twiggy</span>
            <span className="block text-[11px] font-semibold uppercase tracking-[0.16em] text-orange-600">Genie</span>
          </span>
        </a>

        <nav className="hidden items-center gap-8 text-sm font-medium text-zinc-600 md:flex dark:text-zinc-300">
          <a className="transition hover:text-orange-600" href="#how-it-works">How it works</a>
          <a className="transition hover:text-orange-600" href="#why-twiggy">Why Twiggy</a>
        </nav>

        <div className="flex items-center gap-2 sm:gap-3">
          <button
            type="button"
            onClick={onToggleTheme}
            title={darkMode ? 'Switch to light mode' : 'Switch to dark mode'}
            aria-label={darkMode ? 'Switch to light mode' : 'Switch to dark mode'}
            className="flex h-10 w-10 items-center justify-center rounded-xl border border-zinc-200 bg-white text-zinc-700 transition hover:border-orange-200 hover:text-orange-600 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200 dark:hover:border-orange-900"
          >
            {darkMode ? <Sun className="h-4 w-4 text-orange-400" /> : <Moon className="h-4 w-4" />}
          </button>
          {isAuthenticated ? (
            <button
              type="button"
              onClick={onContinue}
              className="rounded-xl bg-orange-600 px-4 py-2.5 text-sm font-bold text-white shadow-md shadow-orange-600/20 transition hover:bg-orange-700"
            >
              Go to Genie
            </button>
          ) : (
            <>
              <button
                type="button"
                onClick={onLogin}
                className="rounded-xl px-3 py-2.5 text-sm font-semibold text-zinc-700 transition hover:bg-orange-50 hover:text-orange-700 dark:text-zinc-200 dark:hover:bg-zinc-800"
              >
                Log in
              </button>
              <button
                type="button"
                onClick={onSignUp}
                className="rounded-xl bg-orange-600 px-4 py-2.5 text-sm font-bold text-white shadow-md shadow-orange-600/20 transition hover:bg-orange-700"
              >
                Get started
              </button>
            </>
          )}
        </div>
      </div>
    </header>

    <main>
      <section className="relative overflow-hidden">
        <div className="pointer-events-none absolute -right-36 -top-32 h-[32rem] w-[32rem] rounded-full bg-orange-200/40 blur-3xl dark:bg-orange-950/30" />
        <div className="pointer-events-none absolute -left-40 bottom-0 h-80 w-80 rounded-full bg-amber-100/70 blur-3xl dark:bg-amber-950/20" />
        <div className="relative mx-auto grid max-w-7xl items-center gap-14 px-5 pb-20 pt-16 md:pb-28 md:pt-24 lg:grid-cols-[1.05fr_0.95fr] lg:gap-10 lg:px-8">
          <div className="max-w-2xl">
            <div className="mb-6 inline-flex items-center gap-2 rounded-full border border-orange-200 bg-white/80 px-3.5 py-2 text-xs font-bold tracking-wide text-orange-700 shadow-sm dark:border-orange-900 dark:bg-zinc-900 dark:text-orange-300">
              <Sparkles className="h-4 w-4" />
              A smarter way to order food
            </div>
            <h1 className="font-display text-5xl font-extrabold leading-[1.06] tracking-[-0.045em] text-zinc-950 sm:text-6xl lg:text-[4.35rem] dark:text-white">
              Tell us what
              <br />
              you&apos;re craving.
              <span className="mt-1 block text-orange-600">We&apos;ll take it from here.</span>
            </h1>
            <p className="mt-6 max-w-xl text-lg leading-8 text-zinc-600 dark:text-zinc-300">
              Meet Genie, your conversational food companion. Find something delicious, build your order in a few words, and stay in control at every step.
            </p>

            <div className="mt-9 flex flex-col gap-3 sm:flex-row">
              <button
                type="button"
                onClick={isAuthenticated ? onContinue : onSignUp}
                className="group inline-flex min-h-14 items-center justify-center gap-3 rounded-2xl bg-orange-600 px-6 text-base font-bold text-white shadow-xl shadow-orange-600/20 transition hover:-translate-y-0.5 hover:bg-orange-700"
              >
                {isAuthenticated ? 'Continue to Genie' : 'Start ordering'}
                <ArrowRight className="h-5 w-5 transition-transform group-hover:translate-x-1" />
              </button>
              <a
                href="#how-it-works"
                className="inline-flex min-h-14 items-center justify-center rounded-2xl border border-zinc-200 bg-white/80 px-6 text-base font-bold text-zinc-700 transition hover:border-orange-200 hover:bg-white dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200 dark:hover:border-orange-900"
              >
                See how it works
              </a>
            </div>

            <div className="mt-8 flex flex-wrap items-center gap-x-6 gap-y-3 text-sm text-zinc-500 dark:text-zinc-400">
              {['You approve every order', 'Diet & allergen aware'].map((item) => (
                <span key={item} className="inline-flex items-center gap-2">
                  <span className="flex h-5 w-5 items-center justify-center rounded-full bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300">
                    <Check className="h-3 w-3" />
                  </span>
                  {item}
                </span>
              ))}
            </div>
          </div>

          <div className="relative mx-auto w-full max-w-[520px]">
            <div className="absolute -inset-5 rounded-[2.5rem] bg-gradient-to-br from-orange-200/60 via-amber-100/50 to-rose-100/60 blur-2xl dark:from-orange-950/40 dark:via-amber-950/20 dark:to-rose-950/30" />
            <div className="relative rounded-[2rem] border border-white/80 bg-white p-5 shadow-[0_30px_90px_-36px_rgba(124,45,18,0.38)] sm:p-7 dark:border-zinc-700 dark:bg-zinc-900">
              <div className="flex items-center justify-between border-b border-zinc-100 pb-4 dark:border-zinc-800">
                <div className="flex items-center gap-3">
                  <span className="flex h-10 w-10 items-center justify-center rounded-2xl bg-orange-600">
                    <Sparkles className="h-5 w-5 text-white" />
                  </span>
                  <div>
                    <p className="font-display text-sm font-extrabold text-zinc-900 dark:text-zinc-100">Genie</p>
                    <p className="text-xs text-emerald-600">Ready to help</p>
                  </div>
                </div>
                <span className="rounded-full bg-emerald-50 px-3 py-1 text-[11px] font-bold text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300">SAFE ORDERING</span>
              </div>

              <div className="space-y-5 py-6">
                <div className="ml-auto max-w-[85%] rounded-2xl rounded-tr-md bg-orange-600 px-4 py-3.5 text-sm leading-6 text-white shadow-md shadow-orange-600/15">
                  Something spicy and vegetarian under ₹300, please.
                </div>
                <div className="max-w-[94%] rounded-2xl rounded-tl-md bg-zinc-50 px-4 py-3.5 text-sm leading-6 text-zinc-700 dark:bg-zinc-800 dark:text-zinc-200">
                  I&apos;ll find a spicy veg option within your budget and check it against your saved preferences.
                </div>
                <div className="rounded-2xl border border-orange-100 bg-[#fffaf4] p-4 dark:border-zinc-700 dark:bg-zinc-800/80">
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex min-w-0 items-center gap-3">
                      <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-amber-200 to-orange-300 text-2xl">🍲</div>
                      <div className="min-w-0">
                        <p className="truncate text-sm font-bold text-zinc-900 dark:text-zinc-100">Paneer Tikka Masala</p>
                        <p className="mt-0.5 text-xs text-zinc-500 dark:text-zinc-400">Spicy · Vegetarian · 25 min</p>
                      </div>
                    </div>
                    <span className="font-display text-sm font-extrabold text-zinc-900 dark:text-zinc-100">₹249</span>
                  </div>
                  <div className="mt-4 flex items-center justify-between border-t border-orange-100 pt-3 dark:border-zinc-700">
                    <span className="text-xs font-medium text-emerald-700 dark:text-emerald-300">✓ Fits your preferences</span>
                    <span className="text-xs font-semibold text-zinc-500 dark:text-zinc-400">Preview before ordering</span>
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-2 rounded-xl border border-zinc-200 bg-white px-4 py-3 text-sm text-zinc-400 dark:border-zinc-700 dark:bg-zinc-950">
                <span className="flex-1">Ask Genie for anything...</span>
                <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-orange-600 text-white">
                  <ArrowRight className="h-4 w-4" />
                </span>
              </div>
            </div>
            <div className="absolute -bottom-5 -left-5 hidden items-center gap-3 rounded-2xl border border-zinc-100 bg-white px-4 py-3 shadow-xl sm:flex dark:border-zinc-700 dark:bg-zinc-900">
              <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300">
                <ShieldCheck className="h-5 w-5" />
              </span>
              <span>
                <span className="block text-xs font-bold text-zinc-900 dark:text-zinc-100">Protected by design</span>
                <span className="block text-[11px] text-zinc-500 dark:text-zinc-400">Preferences checked in code</span>
              </span>
            </div>
          </div>
        </div>
      </section>

      <section className="border-y border-zinc-100 bg-white/75 dark:border-zinc-800 dark:bg-zinc-900/60">
        <div className="mx-auto grid max-w-7xl grid-cols-2 gap-6 px-5 py-8 sm:grid-cols-4 lg:px-8">
          {[
            { value: '120+', label: 'restaurants' },
            { value: '3,000+', label: 'dishes to discover' },
            { value: '6', label: 'Indian cities' },
            { value: 'Always', label: 'your choice to confirm' },
          ].map((item) => (
            <div key={item.label} className="text-center">
              <p className="font-display text-2xl font-extrabold tracking-tight text-zinc-900 sm:text-3xl dark:text-white">{item.value}</p>
              <p className="mt-1 text-xs font-medium text-zinc-500 sm:text-sm dark:text-zinc-400">{item.label}</p>
            </div>
          ))}
        </div>
      </section>

      <section id="why-twiggy" className="mx-auto max-w-7xl px-5 py-20 sm:py-24 lg:px-8">
        <div className="mx-auto max-w-2xl text-center">
          <p className="text-xs font-extrabold uppercase tracking-[0.2em] text-orange-600">Made for real life</p>
          <h2 className="mt-3 font-display text-3xl font-extrabold tracking-tight text-zinc-950 sm:text-4xl dark:text-white">
            Your food. Your rules. Your Genie.
          </h2>
          <p className="mt-4 text-base leading-7 text-zinc-600 dark:text-zinc-300">
            A helpful ordering experience should feel effortless without asking you to compromise on what matters.
          </p>
        </div>
        <div className="mt-12 grid gap-5 md:grid-cols-3">
          {features.map(({ icon: Icon, title, description, accent }) => (
            <article key={title} className="rounded-3xl border border-zinc-100 bg-white p-7 shadow-sm transition hover:-translate-y-1 hover:shadow-lg dark:border-zinc-800 dark:bg-zinc-900">
              <span className={`flex h-12 w-12 items-center justify-center rounded-2xl ${accent}`}>
                <Icon className="h-5 w-5" />
              </span>
              <h3 className="mt-6 font-display text-lg font-extrabold text-zinc-900 dark:text-zinc-100">{title}</h3>
              <p className="mt-2 text-sm leading-6 text-zinc-600 dark:text-zinc-300">{description}</p>
            </article>
          ))}
        </div>
      </section>

      <section id="how-it-works" className="bg-[#f8f4ee] py-20 dark:bg-zinc-900/70 sm:py-24">
        <div className="mx-auto max-w-7xl px-5 lg:px-8">
          <div className="grid gap-12 lg:grid-cols-[0.8fr_1.2fr] lg:items-center">
            <div>
              <p className="text-xs font-extrabold uppercase tracking-[0.2em] text-orange-600">Simple by design</p>
              <h2 className="mt-3 font-display text-3xl font-extrabold tracking-tight text-zinc-950 sm:text-4xl dark:text-white">
                From craving to doorstep in three steps.
              </h2>
              <p className="mt-4 max-w-md text-base leading-7 text-zinc-600 dark:text-zinc-300">
                Explore on your own or let Genie narrow down the options. You stay in charge from the first suggestion to final confirmation.
              </p>
              <button
                type="button"
                onClick={isAuthenticated ? onContinue : onSignUp}
                className="mt-7 inline-flex items-center gap-2 rounded-xl bg-orange-600 px-5 py-3 text-sm font-bold text-white transition hover:bg-orange-700"
              >
                {isAuthenticated ? 'Go to your app' : 'Meet your Genie'} <ArrowRight className="h-4 w-4" />
              </button>
            </div>
            <div className="space-y-4">
              {[
                { number: '01', icon: MessageSquareText, title: 'Tell Genie what sounds good', detail: 'Share a craving, a cuisine, a budget, or just what you need to avoid.' },
                { number: '02', icon: UtensilsCrossed, title: 'Build a cart that fits', detail: 'Browse safe matches, ask for a swap, and see your live cart as it comes together.' },
                { number: '03', icon: MapPin, title: 'Review, confirm, and track', detail: 'Nothing is ordered until you say yes. Follow the order status after it is placed.' },
              ].map(({ number, icon: Icon, title, detail }) => (
                <div key={number} className="flex gap-4 rounded-2xl border border-white bg-white/90 p-5 shadow-sm dark:border-zinc-700 dark:bg-zinc-900">
                  <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-orange-50 text-orange-700 dark:bg-orange-950/50 dark:text-orange-300">
                    <Icon className="h-5 w-5" />
                  </span>
                  <div>
                    <p className="text-[11px] font-extrabold tracking-[0.16em] text-orange-600">{number}</p>
                    <h3 className="mt-1 font-display text-base font-extrabold text-zinc-900 dark:text-zinc-100">{title}</h3>
                    <p className="mt-1 text-sm leading-6 text-zinc-600 dark:text-zinc-300">{detail}</p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      <section className="px-5 py-16 sm:py-20 lg:px-8">
        <div className="relative mx-auto max-w-7xl overflow-hidden rounded-[2rem] bg-gradient-to-br from-orange-600 via-orange-600 to-rose-600 px-7 py-12 text-center text-white shadow-2xl shadow-orange-900/15 sm:px-12 sm:py-16">
          <div className="pointer-events-none absolute -right-12 -top-24 h-72 w-72 rounded-full border-[40px] border-white/10" />
          <div className="pointer-events-none absolute -bottom-32 -left-12 h-72 w-72 rounded-full border-[40px] border-white/10" />
          <div className="relative mx-auto max-w-2xl">
            <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-white/15">
              <Leaf className="h-6 w-6" />
            </span>
            <h2 className="mt-5 font-display text-3xl font-extrabold tracking-tight sm:text-4xl">Ready for your next favorite?</h2>
            <p className="mt-3 text-base leading-7 text-orange-50">
              Set your preferences once. Let Genie help with the rest.
            </p>
            <button
              type="button"
              onClick={isAuthenticated ? onContinue : onSignUp}
              className="mt-7 inline-flex items-center gap-2 rounded-xl bg-white px-5 py-3 text-sm font-extrabold text-orange-700 shadow-lg transition hover:-translate-y-0.5 hover:bg-orange-50"
            >
              {isAuthenticated ? 'Continue to Twiggy Genie' : 'Create your account'} <ArrowRight className="h-4 w-4" />
            </button>
          </div>
        </div>
      </section>
    </main>

    <footer className="border-t border-zinc-100 dark:border-zinc-800">
      <div className="mx-auto flex max-w-7xl flex-col items-center justify-between gap-3 px-5 py-7 text-xs text-zinc-500 sm:flex-row lg:px-8 dark:text-zinc-400">
        <a href="#" className="flex items-center gap-2 font-bold text-zinc-700 dark:text-zinc-200">
          <Flame className="h-4 w-4 text-orange-600" /> Twiggy Genie
        </a>
        <span>Thoughtful food ordering, powered by conversation.</span>
      </div>
    </footer>
  </div>
);
