import React, { useState } from "react";
import { TopNav } from "./TopNav";
import { Sidebar } from "./Sidebar";
import { useTheme } from "@/context/ThemeContext";
import { ScanNotification } from "@/types/notifications";

interface AppLayoutProps {
  children: React.ReactNode;
  currentTab: string;
  onSelectTab: (tabId: string) => void;
  isOperational?: boolean;
  isAdmin?: boolean;
  onAdminChange?: (isAdmin: boolean) => void;
  onSearch?: (query: string) => void;
  scanNotifications?: ScanNotification[];
  onNotificationsRead?: () => void;
  onClearNotifications?: () => void;
}

export function AppLayout({
  children,
  currentTab,
  onSelectTab,
  isOperational = true,
  isAdmin = false,
  onAdminChange,
  onSearch,
  scanNotifications,
  onNotificationsRead,
  onClearNotifications,
}: AppLayoutProps) {
  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState(false);
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const { theme } = useTheme();

  return (
    <div className={`min-h-screen flex flex-col font-sans transition-colors duration-300 ${
      theme === "light"
        ? "bg-[#F8FAFC] text-[#0F172A]"
        : "bg-[#0B1120] text-[#F8FAFC]"
    }`}>
      {/* Top Navbar */}
      <TopNav
        isOperational={isOperational}
        onMobileMenuToggle={() => setIsMobileMenuOpen(!isMobileMenuOpen)}
        isAdmin={isAdmin}
        onAdminChange={onAdminChange}
        onSearch={onSearch}
        scanNotifications={scanNotifications}
        onNotificationsRead={onNotificationsRead}
        onClearNotifications={onClearNotifications}
      />

      {/* Main Container */}
      <div className="flex-1 flex w-full">
        {/* Persistent Desktop & Mobile Drawer Sidebar */}
        <Sidebar
          currentTab={currentTab}
          onSelectTab={onSelectTab}
          isAdmin={isAdmin}
          isCollapsed={isSidebarCollapsed}
          onToggleCollapse={() => setIsSidebarCollapsed(!isSidebarCollapsed)}
          isMobileOpen={isMobileMenuOpen}
          onCloseMobile={() => setIsMobileMenuOpen(false)}
        />

        {/* Content Area */}
        <main className="flex-1 min-w-0 p-4 sm:p-6 lg:p-8 overflow-y-auto">
          <div className="max-w-7xl mx-auto space-y-6">
            {children}
          </div>
        </main>
      </div>
    </div>
  );
}
