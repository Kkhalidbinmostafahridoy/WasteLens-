import React from "react";
import { NAVIGATION_CONFIG } from "@/config/navigation";
import { ChevronLeft, ChevronRight, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { useTheme } from "@/context/ThemeContext";

interface SidebarProps {
  currentTab: string;
  onSelectTab: (tabId: string) => void;
  isAdmin?: boolean;
  isCollapsed?: boolean;
  onToggleCollapse?: () => void;
  isMobileOpen?: boolean;
  onCloseMobile?: () => void;
}

export function Sidebar({
  currentTab,
  onSelectTab,
  isAdmin = false,
  isCollapsed = false,
  onToggleCollapse,
  isMobileOpen = false,
  onCloseMobile,
}: SidebarProps) {
  const { theme } = useTheme();
  const isLight = theme === "light";
  return (
    <>
      {/* Mobile backdrop */}
      {isMobileOpen && (
        <div
          className={`fixed inset-0 z-40 backdrop-blur-sm md:hidden ${isLight ? "bg-slate-400/30" : "bg-slate-950/80"}`}
          onClick={onCloseMobile}
        />
      )}

      <aside
        className={cn(
          "fixed top-16 bottom-0 left-0 z-40 flex flex-col border-r backdrop-blur-md transition-all duration-300 md:static",
          isLight
            ? "border-[#E2E8F0] bg-[#FFFFFF] text-[#0F172A]"
            : "border-[#263244] bg-[#111827] text-[#F8FAFC]",
          isCollapsed ? "w-16" : "w-64",
          isMobileOpen ? "translate-x-0" : "-translate-x-full md:translate-x-0"
        )}
      >
        {/* Mobile Close Button */}
        <div className={`flex items-center justify-between p-3 border-b md:hidden ${isLight ? "border-[#E2E8F0]" : "border-[#263244]"}`}>
          <span className={`text-xs font-semibold ${isLight ? "text-slate-600" : "text-slate-400"}`}>Navigation</span>
          <button
            onClick={onCloseMobile}
            className={`p-1 rounded-lg ${isLight ? "text-slate-500 hover:text-slate-800" : "text-slate-400 hover:text-slate-200"}`}
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Nav Items */}
        <div className="flex-1 overflow-y-auto px-3 py-4 space-y-6">
          {NAVIGATION_CONFIG.map((section, idx) => {
            const visibleItems = section.items.filter(
              (item) => !item.adminOnly || isAdmin
            );

            if (visibleItems.length === 0) return null;

            return (
              <div key={section.title || idx}>
                {!isCollapsed && (
                  <h4 className={`px-3 mb-2 text-[10px] font-bold uppercase tracking-widest ${isLight ? "text-slate-400" : "text-slate-500"}`}>
                    {section.title}
                  </h4>
                )}
                <div className="space-y-1">
                  {visibleItems.map((item) => {
                    const Icon = item.icon;
                    const isActive = currentTab === item.id;

                    return (
                      <button
                        key={item.id}
                        onClick={() => {
                          onSelectTab(item.id);
                          if (onCloseMobile) onCloseMobile();
                        }}
                        title={isCollapsed ? item.label : undefined}
                        className={cn(
                          "w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-xs font-medium transition-all group relative",
                          isActive
                            ? "bg-eco-500/10 text-eco-600 font-semibold border border-eco-500/20 shadow-sm"
                            : isLight
                              ? "text-slate-600 hover:text-slate-900 hover:bg-slate-100/80"
                              : "text-slate-400 hover:text-slate-200 hover:bg-slate-900/60"
                        )}
                      >
                        <Icon
                          className={cn(
                            "h-4 w-4 flex-shrink-0 transition-colors",
                            isActive
                              ? "text-eco-500"
                              : isLight
                                ? "text-slate-500 group-hover:text-slate-700"
                                : "text-slate-500 group-hover:text-slate-300"
                          )}
                        />

                        {!isCollapsed && (
                          <span className="truncate flex-1 text-left">{item.label}</span>
                        )}

                        {!isCollapsed && item.badge && (
                          <span className="px-1.5 py-0.5 rounded text-[9px] font-bold uppercase tracking-wider bg-eco-500/20 text-eco-300 border border-eco-500/30">
                            {item.badge}
                          </span>
                        )}

                        {/* Active Indicator bar */}
                        {isActive && (
                          <span className="absolute right-0 top-2 bottom-2 w-0.5 rounded-l bg-eco-400" />
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>

        {/* Bottom Collapse Toggle (Desktop) */}
        <div className={`p-3 border-t hidden md:block ${isLight ? "border-slate-200/80" : "border-slate-800/80"}`}>
          <button
            onClick={onToggleCollapse}
            className={`w-full flex items-center justify-center p-2 rounded-lg transition-colors ${
              isLight
                ? "text-slate-500 hover:text-slate-800 hover:bg-slate-100"
                : "text-slate-400 hover:text-slate-200 hover:bg-slate-900"
            }`}
            title={isCollapsed ? "Expand sidebar" : "Collapse sidebar"}
          >
            {isCollapsed ? (
              <ChevronRight className="h-4 w-4" />
            ) : (
              <div className="flex items-center gap-2 text-xs font-medium text-slate-400">
                <ChevronLeft className="h-4 w-4" />
                <span>Collapse Navigation</span>
              </div>
            )}
          </button>
        </div>
      </aside>
    </>
  );
}
