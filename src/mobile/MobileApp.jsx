import React, { useState } from 'react';
import './MobileApp.css';
import { MobileHeader } from './components/MobileHeader';
import { MobileDashboardView } from './components/MobileDashboardView';
import { MobilePulseView } from './components/MobilePulseView';
import { MobileHeatmapView } from './components/MobileHeatmapView';
import { MobileAnalyticsView } from './components/MobileAnalyticsView';
import { MobileSettingsSheet } from './components/MobileSettingsSheet';
import { ShareCardModal } from '../components/modals/ShareCardModal';
import { AnnouncementBanner } from '../components/common/AnnouncementBanner';
import {
  LayoutDashboard,
  BookOpen,
  Calendar,
  Layers,
  Settings
} from 'lucide-react';
import { executeTwoTierSync } from '../services/authService';

export function MobileApp({
  sessionDate,
  setSessionDate,
  singleSessionAnalytics,
  isLoadingSession = false,
  dailyStatsMap = {},
  dashboardMonthFilter = 'ALL',
  setDashboardMonthFilter,
  availableMonths = [],
  handlePrevMonth,
  handleNextMonth,
  filteredDashboardAnalytics,
  globalECNAnalytics = {},
  sessionScreenshots = [],
  onOpenLightbox,
  archivedJournalNote = '',
  timezone,
  onTimezoneChange,
  userProfile,
  onOpenAuthModal,
  syncState,
  settings,
  onSaveSettings,
  activeBroadcast,
  onDismissBroadcast,
  accounts = [],
  activeAccountId = 'default',
  activeAccount = null,
  onSwitchAccount,
  onOpenAccountsModal,
  licenseCheck,
  onOpenLicenseModal,
  workstationId = '',
  onToast
}) {
  const [activeTab, setActiveTab] = useState('dashboard'); // 'dashboard' | 'session' | 'heatmap' | 'ecn'
  const [showSettingsSheet, setShowSettingsSheet] = useState(false);
  const [showShareModal, setShowShareModal] = useState(false);

  const availableDates = Object.keys(dailyStatsMap || {}).sort().reverse();
  const activeSessionDate = sessionDate && dailyStatsMap[sessionDate]
    ? sessionDate
    : (availableDates.length > 0 ? availableDates[0] : sessionDate);

  const activeAnalytics = singleSessionAnalytics || dailyStatsMap[activeSessionDate] || null;

  const handleSyncNow = async () => {
    try {
      const res = await executeTwoTierSync(dailyStatsMap, { force: true }, activeAccountId);
      if (res && res.success) {
        onToast?.('Cloud sync complete', 'success');
      } else {
        onToast?.(res?.error || 'Sync paused or no changes', 'info');
      }
    } catch (err) {
      onToast?.(err?.message || 'Cloud sync failed', 'error');
    }
  };

  return (
    <div className="mobile-shell">
      <MobileHeader
        timezone={timezone}
        onTimezoneChange={onTimezoneChange}
        userProfile={userProfile}
        onOpenProfile={() => setShowSettingsSheet(true)}
        syncState={syncState}
        onSyncNow={handleSyncNow}
        activeAccount={activeAccount}
        onOpenAccountsModal={onOpenAccountsModal}
      />

      <AnnouncementBanner
        broadcast={activeBroadcast}
        onDismiss={onDismissBroadcast}
      />

      {activeTab === 'dashboard' && (
        <MobileDashboardView
          dailyStatsMap={dailyStatsMap}
          dashboardMonthFilter={dashboardMonthFilter}
          setDashboardMonthFilter={setDashboardMonthFilter}
          availableMonths={availableMonths}
          handlePrevMonth={handlePrevMonth}
          handleNextMonth={handleNextMonth}
          filteredDashboardAnalytics={filteredDashboardAnalytics}
          settings={settings}
          onSelectDate={(d) => setSessionDate(d)}
          onNavigateToSession={() => setActiveTab('session')}
          onNavigateToCalendar={() => setActiveTab('heatmap')}
        />
      )}

      {activeTab === 'session' && (
        <MobilePulseView
          sessionDate={activeSessionDate}
          setSessionDate={setSessionDate}
          availableDates={availableDates}
          dailyStatsMap={dailyStatsMap}
          analytics={activeAnalytics}
          isLoadingSession={isLoadingSession}
          timezone={timezone}
          sessionScreenshots={sessionScreenshots}
          onOpenLightbox={onOpenLightbox}
          archivedJournalNote={archivedJournalNote}
          onOpenShareModal={() => setShowShareModal(true)}
        />
      )}

      {activeTab === 'heatmap' && (
        <MobileHeatmapView
          dailyStatsMap={dailyStatsMap}
          selectedDate={activeSessionDate}
          onSelectDate={(d) => setSessionDate(d)}
          onNavigateToPulse={() => setActiveTab('session')}
        />
      )}

      {activeTab === 'ecn' && (
        <MobileAnalyticsView globalECNAnalytics={globalECNAnalytics} />
      )}

      {/* CLEAN 4-TAB READ-ONLY DOCK */}
      <nav className="mobile-dock">
        <button
          className={`mobile-dock-tab ${activeTab === 'dashboard' ? 'active' : ''}`}
          onClick={() => setActiveTab('dashboard')}
          type="button"
        >
          <LayoutDashboard size={19} className="mobile-dock-icon" />
          <span className="mobile-dock-label">Overview</span>
        </button>

        <button
          className={`mobile-dock-tab ${activeTab === 'session' ? 'active' : ''}`}
          onClick={() => setActiveTab('session')}
          type="button"
        >
          <BookOpen size={19} className="mobile-dock-icon" />
          <span className="mobile-dock-label">Session</span>
        </button>

        <button
          className={`mobile-dock-tab ${activeTab === 'heatmap' ? 'active' : ''}`}
          onClick={() => setActiveTab('heatmap')}
          type="button"
        >
          <Calendar size={19} className="mobile-dock-icon" />
          <span className="mobile-dock-label">Calendar</span>
        </button>

        <button
          className={`mobile-dock-tab ${activeTab === 'ecn' ? 'active' : ''}`}
          onClick={() => setActiveTab('ecn')}
          type="button"
        >
          <Layers size={19} className="mobile-dock-icon" />
          <span className="mobile-dock-label">ECN</span>
        </button>

        <button
          className="mobile-dock-tab"
          onClick={() => setShowSettingsSheet(true)}
          type="button"
        >
          <Settings size={19} className="mobile-dock-icon" />
          <span className="mobile-dock-label">Settings</span>
        </button>
      </nav>

      <MobileSettingsSheet
        isOpen={showSettingsSheet}
        onClose={() => setShowSettingsSheet(false)}
        userProfile={userProfile}
        onOpenAuthModal={onOpenAuthModal}
        onSyncNow={handleSyncNow}
        syncState={syncState}
        timezone={timezone}
        onTimezoneChange={onTimezoneChange}
        settings={settings}
        onSaveSettings={onSaveSettings}
        accounts={accounts}
        activeAccountId={activeAccountId}
        onSwitchAccount={onSwitchAccount}
        onOpenAccountsModal={onOpenAccountsModal}
        licenseCheck={licenseCheck}
        onOpenLicenseModal={onOpenLicenseModal}
        workstationId={workstationId}
      />

      <ShareCardModal
        isOpen={showShareModal}
        sessionStats={activeAnalytics}
        analytics={activeAnalytics}
        sessionDate={activeSessionDate}
        timezone={timezone}
        onClose={() => setShowShareModal(false)}
        onToast={onToast}
      />
    </div>
  );
}
