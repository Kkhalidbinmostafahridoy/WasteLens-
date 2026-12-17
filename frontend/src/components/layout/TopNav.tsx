import React, { FormEvent, useState } from "react";
import { Recycle, Bell, Search, User, Menu, LogOut, Lock, Sun, Moon, CheckCircle2, Trash2 } from "lucide-react";
import { StatusIndicator } from "@/components/ui/StatusIndicator";
import { adminLogin, adminLogout } from "@/api/client";
import { useTheme } from "@/context/ThemeContext";
import { ScanNotification } from "@/types/notifications";

interface TopNavProps {
  isOperational?: boolean;
  onMobileMenuToggle?: () => void;
  isAdmin?: boolean;
  onAdminChange?: (isAdmin: boolean) => void;
  onSearch?: (query: string) => void;
  scanNotifications?: ScanNotification[];
  onNotificationsRead?: () => void;
  onClearNotifications?: () => void;
}

export function TopNav({
  isOperational = true,
  onMobileMenuToggle,
  isAdmin = false,
  onAdminChange,
  onSearch,
  scanNotifications = [],
  onNotificationsRead,
  onClearNotifications,
}: TopNavProps) {
  const [searchValue, setSearchValue] = useState("");
  const [showLogin, setShowLogin] = useState(false);
  const [password, setPassword] = useState("");
  const [loginError, setLoginError] = useState<string | null>(null);
  const [isLoggingIn, setIsLoggingIn] = useState(false);
  const [showNotifs, setShowNotifs] = useState(false);
  const { theme, toggleTheme } = useTheme();
  const unreadCount = scanNotifications.filter((item) => !item.read).length;

  async function handleLogin(e: FormEvent) {
    e.preventDefault();
    setIsLoggingIn(true);
    setLoginError(null);
    try {
      await adminLogin(password);
      onAdminChange?.(true);
      setShowLogin(false);
      setPassword("");
    } catch (err: any) {
      setLoginError(err.message || "Invalid admin password");
    } finally {
      setIsLoggingIn(false);
    }
  }

  function handleLogout() {
    adminLogout();
    onAdminChange?.(false);
    setShowLogin(false);
  }

  function submitSearch() {
    onSearch?.(searchValue.trim());
  }

  return (
    <header className={`sticky top-0 z-40 w-full border-b backdrop-blur-md transition-colors duration-300 ${
      theme === "light"
        ? "border-[#E2E8F0] bg-white/90 shadow-sm"
        : "border-[#263244] bg-[#111827]/90"
    }`}>
      <div className="flex h-16 items-center justify-between px-4 sm:px-6">
        <div className="flex items-center gap-3">
          <button
            onClick={onMobileMenuToggle}
            className={`md:hidden p-2 rounded-lg ${
              theme === "light"
                ? "text-slate-600 hover:text-slate-900 hover:bg-slate-100"
                : "text-slate-400 hover:text-slate-200 hover:bg-slate-800/60"
            }`}
            aria-label="Toggle Navigation Menu"
          >
            <Menu className="h-5 w-5" />
          </button>

          <a href="/" className="flex items-center gap-2.5 group">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-sky-500 to-blue-700 text-white shadow-lg shadow-sky-500/20 group-hover:scale-105 transition-transform">
              <Recycle className="h-5 w-5" />
            </div>
            <div>
              <span className={`text-base font-bold tracking-tight ${
                theme === "light"
                  ? "text-[#0F172A]"
                  : "bg-gradient-to-r from-slate-100 to-sky-400 bg-clip-text text-transparent"
              }`}>
                WasteLens
              </span>
              <span className={`hidden sm:inline-block ml-2 text-[10px] font-semibold uppercase tracking-wider px-1.5 py-0.5 rounded border ${
                theme === "light"
                  ? "bg-sky-50 text-[#0284C7] border-sky-200"
                  : "bg-sky-500/10 text-sky-400 border-sky-500/20"
              }`}>
                Research v1.0
              </span>
            </div>
          </a>
        </div>

        <div className="hidden lg:flex items-center w-full max-w-sm mx-4">
          <div className="relative w-full">
            <Search className={`absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 ${
              theme === "light" ? "text-slate-400" : "text-slate-500"
            }`} />
            <input
              type="text"
              value={searchValue}
              onChange={(e) => setSearchValue(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") submitSearch();
              }}
              placeholder="Search history by class or ID..."
              className={`w-full rounded-lg pl-9 pr-4 py-1.5 text-xs focus:outline-none transition-colors ${
                theme === "light"
                  ? "bg-[#F1F5F9] border border-[#E2E8F0] text-[#0F172A] placeholder:text-[#64748B] focus:border-[#0284C7]"
                  : "bg-[#172033] border border-[#263244] text-[#F8FAFC] placeholder:text-[#94A3B8] focus:border-[#38BDF8]"
              }`}
            />
          </div>
        </div>

        <div className="flex items-center gap-3 sm:gap-4">
          <StatusIndicator isOperational={isOperational} />

          {/* Theme Toggle */}
          <button
            onClick={toggleTheme}
            className={`p-2 rounded-lg transition-all duration-300 ${
              theme === "light"
                ? "text-amber-600 hover:text-amber-700 hover:bg-amber-50 bg-amber-50/60"
                : "text-slate-400 hover:text-amber-300 hover:bg-slate-800/60"
            }`}
            aria-label={theme === "dark" ? "Switch to light mode" : "Switch to dark mode"}
            title={theme === "dark" ? "Light Mode" : "Dark Mode"}
          >
            {theme === "dark" ? (
              <Sun className="h-4 w-4 transition-transform duration-300 hover:rotate-12" />
            ) : (
              <Moon className="h-4 w-4 transition-transform duration-300 hover:-rotate-12" />
            )}
          </button>

          {isAdmin ? (
            <button
              onClick={handleLogout}
              className="hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold border bg-purple-500/10 text-purple-400 border-purple-500/30"
              title="Sign out of admin"
            >
              <LogOut className="h-3 w-3" />
              Admin
            </button>
          ) : (
            <button
              onClick={() => setShowLogin((open) => !open)}
              className="hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold border bg-slate-900 text-slate-400 border-slate-800 hover:text-slate-200"
              title="Admin login"
            >
              <Lock className="h-3 w-3" />
              User
            </button>
          )}

          <div className="relative">
            <button
              className={`relative rounded-lg p-2 transition-colors ${theme === "light" ? "text-slate-600 hover:bg-slate-100 hover:text-slate-900" : "text-slate-300 hover:bg-slate-800/70 hover:text-white"}`}
              aria-label={`View scan notifications${unreadCount ? `, ${unreadCount} unread` : ""}`}
              aria-expanded={showNotifs}
              onClick={() => {
                const willOpen = !showNotifs;
                setShowNotifs(willOpen);
                if (willOpen && unreadCount > 0) onNotificationsRead?.();
              }}
            >
              <Bell className={`h-[18px] w-[18px] ${unreadCount > 0 ? "text-sky-500 dark:text-sky-300" : ""}`} />
              {unreadCount > 0 && (
                <span className={`absolute -right-1 -top-1 flex h-[17px] min-w-[17px] items-center justify-center rounded-full border-2 bg-rose-500 px-1 text-[9px] font-extrabold leading-none text-white shadow-sm ${theme === "light" ? "border-white" : "border-[#111827]"}`} aria-hidden="true">
                  {unreadCount > 99 ? "99+" : unreadCount}
                </span>
              )}
            </button>
            {showNotifs && (
              <div className={`absolute right-0 mt-3 z-50 w-[min(360px,calc(100vw-24px))] overflow-hidden rounded-2xl border shadow-2xl ${theme === "light" ? "border-slate-200 bg-white text-slate-800" : "border-slate-700 bg-slate-950 text-slate-100"}`}>
                <div className={`flex items-center justify-between border-b px-4 py-3 ${theme === "light" ? "border-slate-200 bg-slate-50" : "border-slate-800 bg-slate-900"}`}>
                  <div>
                    <div className="flex items-center gap-2 text-xs font-extrabold tracking-wide">
                      <Bell className="h-3.5 w-3.5 text-sky-500 dark:text-sky-300" /> Live scan results
                    </div>
                    <div className={`mt-0.5 text-[10px] ${theme === "light" ? "text-slate-600" : "text-slate-300"}`}>
                      {scanNotifications.length} recent image {scanNotifications.length === 1 ? "result" : "results"}
                    </div>
                  </div>
                  {scanNotifications.length > 0 && (
                    <button onClick={onClearNotifications} className={`inline-flex items-center gap-1 rounded-md px-2 py-1 text-[10px] font-semibold ${theme === "light" ? "text-slate-600 hover:bg-slate-200 hover:text-slate-900" : "text-slate-300 hover:bg-slate-800 hover:text-white"}`}>
                      <Trash2 className="h-3 w-3" /> Clear
                    </button>
                  )}
                </div>
                <div className="max-h-[min(360px,60vh)] overflow-y-auto p-2">
                  {scanNotifications.length === 0 ? (
                    <div className={`rounded-xl border border-dashed p-5 text-center ${theme === "light" ? "border-slate-200 bg-slate-50" : "border-slate-800 bg-slate-900/60"}`}>
                      <CheckCircle2 className={`mx-auto mb-2 h-5 w-5 ${theme === "light" ? "text-slate-400" : "text-slate-500"}`} />
                      <p className="text-xs font-semibold">No scan results yet</p>
                      <p className={`mt-1 text-[10px] ${theme === "light" ? "text-slate-600" : "text-slate-300"}`}>Upload an image and its prediction will appear here live.</p>
                    </div>
                  ) : (
                    <div className="space-y-1.5">
                      {scanNotifications.map((item) => {
                        const pathName = item.inferencePath === "verification" ? "CASCADE VERIFY" : item.inferencePath === "uncertain" ? "UNCERTAIN" : "FAST PATH";
                        const pathStyle = item.inferencePath === "verification"
                          ? theme === "light" ? "border-amber-200 bg-amber-50 text-amber-800" : "border-amber-500/25 bg-amber-500/10 text-amber-200"
                          : item.inferencePath === "uncertain"
                            ? theme === "light" ? "border-orange-200 bg-orange-50 text-orange-800" : "border-orange-500/25 bg-orange-500/10 text-orange-200"
                            : theme === "light" ? "border-emerald-200 bg-emerald-50 text-emerald-800" : "border-emerald-500/25 bg-emerald-500/10 text-emerald-200";
                        return (
                          <div key={item.id} className={`flex items-start gap-3 rounded-xl border p-3 transition-colors ${theme === "light" ? "border-slate-200 bg-white" : "border-slate-800 bg-slate-900/70"}`}>
                            <span className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${item.inferencePath === "verification" ? "bg-amber-500/15 text-amber-500" : item.inferencePath === "uncertain" ? "bg-orange-500/15 text-orange-500" : "bg-emerald-500/15 text-emerald-500"}`}>
                              <CheckCircle2 className="h-4 w-4" />
                            </span>
                            <div className="min-w-0 flex-1">
                              <div className="flex flex-wrap items-center gap-2">
                                <span className="text-xs font-extrabold">{item.predictedClass}</span>
                                <span className={`rounded-md border px-1.5 py-0.5 font-mono text-[10px] font-bold tabular-nums ${theme === "light" ? "border-sky-200 bg-sky-50 text-sky-800" : "border-sky-500/20 bg-sky-500/10 text-sky-200"}`}>{(item.confidence * 100).toFixed(1)}%</span>
                                <span className={`rounded-md border px-1.5 py-0.5 font-mono text-[9px] font-bold ${pathStyle}`}>{pathName}</span>
                              </div>
                              <div className={`mt-1.5 flex flex-wrap gap-x-2 text-[10px] ${theme === "light" ? "text-slate-600" : "text-slate-300"}`}>
                                <span>{new Date(item.createdAt).toLocaleTimeString()}</span><span>·</span><span>{item.source.replace(/_/g, " ")}</span>
                              </div>
                            </div>
                            {!item.read && <span className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-sky-500" title="Unread" />}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>

          <div className="flex items-center gap-2 border-l border-slate-800 pl-3 sm:pl-4">
            <div className="flex h-8 w-8 items-center justify-center rounded-full bg-slate-800 text-slate-300 border border-slate-700 text-xs font-semibold">
              <User className="h-4 w-4 text-eco-400" />
            </div>
          </div>
        </div>
      </div>

      {showLogin && !isAdmin && (
        <form
          onSubmit={handleLogin}
          className="absolute right-4 top-16 z-50 w-72 rounded-xl border border-slate-800 bg-slate-950 p-4 shadow-2xl space-y-3"
        >
          <p className="text-xs font-semibold text-slate-200">Admin login</p>
          <input
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="Admin password"
            className="w-full bg-slate-900 border border-slate-800 rounded-lg px-3 py-2 text-xs text-slate-100 focus:outline-none focus:border-eco-500"
            autoFocus
          />
          {loginError && <p className="text-[11px] text-red-400">{loginError}</p>}
          <button
            type="submit"
            disabled={isLoggingIn || !password}
            className="w-full rounded-lg bg-eco-600 hover:bg-eco-500 disabled:opacity-50 text-white text-xs font-semibold py-2"
          >
            {isLoggingIn ? "Signing in…" : "Sign in"}
          </button>
        </form>
      )}
    </header>
  );
}
