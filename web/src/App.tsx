import React, { useEffect, useState } from 'react';
import { Flame, MessageSquareText, Moon, PackageCheck, ShieldCheck, Store, Sun } from 'lucide-react';
import { api, getToken, setToken, type CartView, type ChatItem, type OrderView, type UserProfile } from './api';
import { AuthModal } from './components/AuthModal';
import { CartPanel } from './components/CartPanel';
import { ChatPane } from './components/ChatPane';
import { ExploreMenu } from './components/ExploreMenu';
import { LandingPage } from './components/LandingPage';
import { OrderTracker } from './components/OrderTracker';
import { ProfileDrawer } from './components/ProfileDrawer';

type Tab = 'chat' | 'menu' | 'orders';

export const App: React.FC = () => {
  const [user, setUser] = useState<UserProfile | null>(null);
  const [booting, setBooting] = useState(true);
  const [authMode, setAuthMode] = useState<'signup' | 'login' | null>(null);
  const [showLanding, setShowLanding] = useState(false);
  const [tab, setTab] = useState<Tab>('chat');
  const [profileOpen, setProfileOpen] = useState(false);
  const [cart, setCart] = useState<CartView | null>(null);
  const [orders, setOrders] = useState<OrderView[]>([]);
  const [messages, setMessages] = useState<ChatItem[]>([]);
  const [darkMode, setDarkMode] = useState<boolean>(() => {
    try {
      return localStorage.getItem('twiggy_theme') === 'dark';
    } catch {
      return false;
    }
  });

  useEffect(() => {
    document.documentElement.classList.toggle('dark', darkMode);
    try {
      localStorage.setItem('twiggy_theme', darkMode ? 'dark' : 'light');
    } catch {
      // ignore
    }
  }, [darkMode]);

  const refreshData = async () => {
    try {
      const [cartData, ordData] = await Promise.all([api.getCart(), api.listOrders()]);
      setCart(cartData);
      setOrders(ordData.orders);
    } catch {
      // ignore
    }
  };

  useEffect(() => {
    const token = getToken();
    if (!token) {
      setBooting(false);
      return;
    }
    api
      .getProfile()
      .then((res) => {
        setUser(res.user);
        return refreshData();
      })
      .catch(() => setToken(null))
      .finally(() => setBooting(false));
  }, []);

  // Live SSE Order Tracking (G3)
  useEffect(() => {
    if (!user) return;
    const token = getToken();
    if (!token) return;
    const es = new EventSource(`/api/orders/stream?token=${encodeURIComponent(token)}`);
    es.onmessage = (event) => {
      try {
        const data = JSON.parse(event.data);
        if (data.type === 'order_update' && data.order) upsertOrder(data.order);
      } catch {
        // ignore
      }
    };
    return () => es.close();
  }, [user?.id]);

  const upsertOrder = (order: OrderView) => {
    setOrders((prev) => {
      const exists = prev.some((o) => o.id === order.id);
      return exists ? prev.map((o) => (o.id === order.id ? order : o)) : [order, ...prev];
    });
  };

  const handleLogout = () => {
    setToken(null);
    setUser(null);
    setShowLanding(false);
    setCart(null);
    setOrders([]);
    setMessages([]);
    setProfileOpen(false);
  };

  const renderLandingPage = (isAuthenticated: boolean) => (
    <LandingPage
      darkMode={darkMode}
      isAuthenticated={isAuthenticated}
      onSignUp={() => setAuthMode('signup')}
      onLogin={() => setAuthMode('login')}
      onContinue={() => {
        setShowLanding(false);
        setTab('chat');
      }}
      onToggleTheme={() => setDarkMode((current) => !current)}
    />
  );

  if (booting) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#F6F5F2] text-zinc-500 text-base">
        Loading Twiggy Genie...
      </div>
    );
  }

  if (!user) {
    if (!authMode) {
      return renderLandingPage(false);
    }

    return (
      <AuthModal
        initialMode={authMode}
        onClose={() => setAuthMode(null)}
        onAuth={(u) => {
          setUser(u);
          setAuthMode(null);
          refreshData();
        }}
      />
    );
  }

  if (showLanding) return renderLandingPage(true);

  const activeOrder = orders.find((o) => o.status !== 'CANCELLED' && o.status !== 'DELIVERED') || orders[0] || null;

  return (
    <div className="min-h-screen bg-[#F6F5F2] text-zinc-900 flex flex-col">
      {/* Clean Top Navbar */}
      <header className="sticky top-0 z-30 border-b border-zinc-200 bg-white/95 backdrop-blur-md">
        <div className="max-w-[1440px] mx-auto px-4 lg:px-6 h-[68px] flex items-center justify-between gap-4">
          <button
            type="button"
            onClick={() => setShowLanding(true)}
            aria-label="Go to Twiggy Genie home"
            className="flex items-center gap-3 rounded-xl text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-500 focus-visible:ring-offset-2"
          >
            <div className="w-10 h-10 rounded-xl bg-orange-600 flex items-center justify-center shadow-sm">
              <Flame className="w-5 h-5 text-white" />
            </div>
            <div className="hidden sm:block">
              <h1 className="font-display text-lg font-extrabold tracking-tight text-zinc-900 leading-none">
                Twiggy
              </h1>
              <p className="text-[12px] text-zinc-500 mt-0.5">{user.city}</p>
            </div>
          </button>

          <nav className="flex items-center gap-1 bg-zinc-100 p-1 rounded-xl border border-zinc-200">
            {[
              { id: 'chat' as Tab, label: 'Genie Chat', icon: MessageSquareText },
              { id: 'menu' as Tab, label: 'Explore Menu', icon: Store },
              { id: 'orders' as Tab, label: `Orders${orders.length ? ` (${orders.length})` : ''}`, icon: PackageCheck },
            ].map((item) => {
              const Icon = item.icon;
              const active = tab === item.id;
              return (
                <button
                  key={item.id}
                  onClick={() => setTab(item.id)}
                  className={`px-4 py-2 rounded-lg text-[14px] font-semibold flex items-center gap-2 transition ${
                    active ? 'bg-white text-orange-600 shadow-sm' : 'text-zinc-600 hover:text-zinc-900'
                  }`}
                >
                  <Icon className="w-4 h-4" />
                  <span className="hidden sm:inline">{item.label}</span>
                </button>
              );
            })}
          </nav>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setDarkMode((d) => !d)}
              title={darkMode ? 'Switch to light mode' : 'Switch to dark mode'}
              aria-label="Toggle theme"
              className="p-2.5 rounded-xl bg-zinc-50 hover:bg-zinc-100 border border-zinc-200 text-zinc-700 transition"
            >
              {darkMode ? <Sun className="w-4 h-4 text-orange-400" /> : <Moon className="w-4 h-4 text-zinc-600" />}
            </button>

            <button
              onClick={() => setProfileOpen(true)}
              className="flex items-center gap-2.5 px-3.5 py-2 rounded-xl bg-zinc-50 hover:bg-zinc-100 border border-zinc-200 transition text-left"
            >
              <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0" />
              <div className="hidden md:block">
                <p className="text-[14px] font-semibold text-zinc-900 leading-none">{user.name}</p>
                <p className="text-[12px] text-zinc-500 mt-0.5 capitalize">
                  {user.diet}
                  {user.allergens.length > 0 ? ` • ${user.allergens.length} blocked` : ''}
                </p>
              </div>
            </button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 max-w-[1440px] w-full mx-auto p-4 lg:p-6 flex flex-col lg:flex-row gap-5">
        <div className="flex-1 min-w-0">
          {tab === 'chat' && (
            <ChatPane
              user={user}
              messages={messages}
              setMessages={setMessages}
              onCartUpdate={setCart}
              onOrderUpdate={(o) => upsertOrder(o)}
            />
          )}
          {tab === 'menu' && <ExploreMenu city={user.city} onCartChange={setCart} />}
          {tab === 'orders' && <OrderTracker orders={orders} onOrderUpdated={upsertOrder} />}
        </div>

        <CartPanel
          cart={cart}
          activeOrder={activeOrder}
          onCartChange={setCart}
          onOrderPlaced={(o) => {
            upsertOrder(o);
            setTab('orders');
          }}
          onViewOrders={() => setTab('orders')}
        />
      </main>

      {profileOpen && (
        <ProfileDrawer
          user={user}
          onClose={() => setProfileOpen(false)}
          onUpdated={(u) => {
            setUser(u);
            refreshData();
          }}
          onLogout={handleLogout}
        />
      )}
    </div>
  );
};
export default App;
