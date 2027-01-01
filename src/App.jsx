import React, { useState, useEffect, Suspense, lazy } from 'react';
import './App.css';
import { useTradingState } from './hooks/useTradingState';
import { smoothIntradayChartOptions, smoothEquityChartOptions } from './utils/chartConfig';

// Modular Components
import { ErrorBoundary } from './components/common/ErrorBoundary';
import { Sidebar } from './components/common/Sidebar';
import { Header } from './components/common/Header';
import { AnnouncementBanner } from './components/common/AnnouncementBanner';

const SingleSessionView = lazy(() => import('./components/session/SingleSessionView').then(m => ({ default: m.SingleSessionView })));
const DashboardView = lazy(() => import('./components/dashboard/DashboardView').then(m => ({ default: m.DashboardView })));
const ECNAnalyticsView = lazy(() => import('./components/analytics/ECNAnalyticsView').then(m => ({ default: m.ECNAnalyticsView })));
const StockAnalysisView = lazy(() => import('./components/analytics/StockAnalysisView').then(m => ({ default: m.StockAnalysisView })));
const HeatmapView = lazy(() => import('./components/analytics/HeatmapView').then(m => ({ default: m.HeatmapView })));
const ImportLogsView = lazy(() => import('./components/import/ImportLogsView').then(m => ({ default: m.ImportLogsView })));
const SettingsView = lazy(() => import('./components/settings/SettingsView').then(m => ({ default: m.SettingsView })));
const PreImportModal = lazy(() => import('./components/modals/PreImportModal').then(m => ({ default: m.PreImportModal })));
const DeleteConfirmModal = lazy(() => import('./components/modals/DeleteConfirmModal').then(m => ({ default: m.DeleteConfirmModal })));
const AuthProfileModal = lazy(() => import('./components/modals/AuthProfileModal').then(m => ({ default: m.AuthProfileModal })));
const AccountsModal = lazy(() => import('./components/modals/AccountsModal').then(m => ({ default: m.AccountsModal })));
const ForceUpdateModal = lazy(() => import('./components/modals/ForceUpdateModal').then(m => ({ default: m.ForceUpdateModal })));
const DeviceBlockedModal = lazy(() => import('./components/modals/DeviceBlockedModal').then(m => ({ default: m.DeviceBlockedModal })));
const LicenseGateModal = lazy(() => import('./components/modals/LicenseGateModal').then(m => ({ default: m.LicenseGateModal })));
const MandatoryAuthGateModal = lazy(() => import('./components/modals/MandatoryAuthGateModal').then(m => ({ default: m.MandatoryAuthGateModal })));
const MobileApp = lazy(() => import('./mobile/MobileApp').then(m => ({ default: m.MobileApp })));
const MobileAuthScreen = lazy(() => import('./mobile/components/MobileAuthScreen').then(m => ({ default: m.MobileAuthScreen })));

import {
  Chart as ChartJS,
  CategoryScale,
  LinearScale,
  PointElement,
  LineElement,
  BarElement,
  Title,
  Tooltip,
  Legend,
  Filler
} from 'chart.js';
import { CheckCircle, AlertCircle, Info, X } from 'lucide-react';

ChartJS.register(
  CategoryScale,
  LinearScale,
  PointElement,
  LineElement,
  BarElement,
  Title,
  Tooltip,
  Legend,
  Filler
);

export default function App() {
  const state = useTradingState();
  const [isMobileMode, setIsMobileMode] = useState(() => {
    return typeof window !== 'undefined' && window.innerWidth <= 768;
  });

  useEffect(() => {
    const handleResize = () => {
      setIsMobileMode(window.innerWidth <= 768);
    };
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  const renderSharedModals = () => (
    <Suspense fallback={null}>
      {state.showAuthModal && (
        <AuthProfileModal
          isOpen={state.showAuthModal}
          onClose={() => state.setShowAuthModal(false)}
          onToast={state.showToast}
          dailyStatsMap={state.dailyStatsMap}
          userProfile={state.userProfile}
          onProfileUpdated={state.handleAuthenticatedUser}
          onSignOut={() => state.handleAuthenticatedUser(null)}
          activeAccountId={state.activeAccountId}
        />
      )}

      {state.showAccountsModal && (
        <AccountsModal
          isOpen={state.showAccountsModal}
          onClose={() => state.setShowAccountsModal(false)}
          accounts={state.accounts}
          activeAccountId={state.activeAccountId}
          onSwitchAccount={state.handleSwitchAccount}
          onCreateAccount={state.handleCreateAccount}
          onUpdateAccount={state.handleUpdateAccount}
          onDeleteAccount={state.handleDeleteAccount}
        />
      )}

      {state.showPreImportModal && (
        <PreImportModal
          isOpen={state.showPreImportModal}
          report={state.preImportReport}
          selectedDate={state.selectedDate}
          onClose={() => state.setShowPreImportModal(false)}
          onConfirm={state.handleConfirmImport}
        />
      )}

      {Boolean(state.deleteConfirmationDate) && (
        <DeleteConfirmModal
          isOpen={!!state.deleteConfirmationDate}
          date={state.deleteConfirmationDate}
          onClose={() => state.setDeleteConfirmationDate(null)}
          onConfirm={state.handleConfirmDeleteLog}
        />
      )}

      {Boolean(state.versionStatus?.forceUpdate) && (
        <ForceUpdateModal versionStatus={state.versionStatus} />
      )}

      {Boolean(state.hubBlockStatus?.isBlocked) && (
        <DeviceBlockedModal
          blockStatus={state.hubBlockStatus}
          isRechecking={state.isRecheckingBlock}
          onRecheck={state.handleRecheckHubAccess}
        />
      )}

      {(!state.userProfile || !state.userProfile.id) && (
        <MandatoryAuthGateModal
          isOpen={!state.userProfile || !state.userProfile.id}
          onAuthenticated={state.handleAuthenticatedUser}
          onToast={state.showToast}
        />
      )}

      {state.showLicenseModal && (
        <LicenseGateModal
          isOpen={state.showLicenseModal}
          licenseCheck={state.licenseCheck}
          userProfile={state.userProfile}
          onLicenseActivated={state.handleRecheckLicense}
          onClose={() => state.setShowLicenseModal(false)}
        />
      )}
    </Suspense>
  );

  // Render isolated Mobile Quick-Check App on mobile viewports
  if (isMobileMode) {
    if (!state.userProfile) {
      return (
        <>
          {state.toastMessage && (
            <div className="toast-container">
              <div className={`toast-item toast-${state.toastMessage.type}`}>
                {state.toastMessage.type === 'success' && <CheckCircle size={18} />}
                {state.toastMessage.type === 'error' && <AlertCircle size={18} />}
                {state.toastMessage.type === 'info' && <Info size={18} />}
                <span>{state.toastMessage.msg}</span>
              </div>
            </div>
          )}
          <Suspense fallback={<div style={{ padding: '2rem', textAlign: 'center', color: 'var(--text-muted)' }}>Loading...</div>}>
            <MobileAuthScreen
              onLoginSuccess={(profile) => {
                state.setUserProfile(profile);
              }}
              onToast={state.showToast}
            />
          </Suspense>
        </>
      );
    }

    return (
      <>
        {state.toastMessage && (
          <div className="toast-container">
            <div className={`toast-item toast-${state.toastMessage.type}`}>
              {state.toastMessage.type === 'success' && <CheckCircle size={18} />}
              {state.toastMessage.type === 'error' && <AlertCircle size={18} />}
              {state.toastMessage.type === 'info' && <Info size={18} />}
              <span>{state.toastMessage.msg}</span>
            </div>
          </div>
        )}

        {/* Lightbox Modal Image Overlay */}
        {state.activeLightboxImg && (
          <div className="lightbox-modal" onClick={() => state.setActiveLightboxImg(null)}>
            <div className="lightbox-content" onClick={(e) => e.stopPropagation()}>
              <button className="lightbox-close-btn" onClick={() => state.setActiveLightboxImg(null)}>
                <X size={18} />
              </button>
              <img src={state.activeLightboxImg} alt="Enlarged Session Screenshot" />
            </div>
          </div>
        )}

        <Suspense fallback={<div style={{ padding: '2rem', textAlign: 'center', color: 'var(--text-muted)' }}>Loading...</div>}>
          <MobileApp
            sessionDate={state.sessionDate}
            setSessionDate={state.setSessionDate}
            singleSessionAnalytics={state.singleSessionAnalytics}
            isLoadingSession={state.isLoadingSession}
            dailyStatsMap={state.dailyStatsMap}
            dashboardMonthFilter={state.dashboardMonthFilter}
            setDashboardMonthFilter={state.setDashboardMonthFilter}
            availableMonths={state.availableMonths}
            handlePrevMonth={state.handlePrevMonth}
            handleNextMonth={state.handleNextMonth}
            filteredDashboardAnalytics={state.filteredDashboardAnalytics}
            globalECNAnalytics={state.globalECNAnalytics}
            sessionScreenshots={state.sessionScreenshots}
            onOpenLightbox={(img) => state.setActiveLightboxImg(img)}
            archivedJournalNote={state.archivedJournalNote}
            timezone={state.timezone}
            onTimezoneChange={state.handleTimezoneChange}
            userProfile={state.userProfile}
            onOpenAuthModal={() => state.setShowAuthModal(true)}
            syncState={state.syncState}
            settings={state.settings}
            onSaveSettings={state.handleSaveSettings}
            activeBroadcast={state.activeBroadcast}
            onDismissBroadcast={state.handleDismissBroadcast}
            accounts={state.accounts}
            activeAccountId={state.activeAccountId}
            activeAccount={state.activeAccount}
            onSwitchAccount={state.handleSwitchAccount}
            onOpenAccountsModal={() => state.setShowAccountsModal(true)}
            licenseCheck={state.licenseCheck}
            onOpenLicenseModal={() => state.setShowLicenseModal(true)}
            workstationId={state.workstationId}
            onToast={state.showToast}
          />
        </Suspense>

        {renderSharedModals()}
      </>
    );
  }

  return (
    <div className="app-container">
      {/* Floating Toast Notification Container */}
      {state.toastMessage && (
        <div className="toast-container">
          <div className={`toast-item toast-${state.toastMessage.type}`}>
            {state.toastMessage.type === 'success' && <CheckCircle size={18} />}
            {state.toastMessage.type === 'error' && <AlertCircle size={18} />}
            {state.toastMessage.type === 'info' && <Info size={18} />}
            <span>{state.toastMessage.msg}</span>
          </div>
        </div>
      )}

      {/* Lightbox Modal Image Overlay */}
      {state.activeLightboxImg && (
        <div className="lightbox-modal" onClick={() => state.setActiveLightboxImg(null)}>
          <div className="lightbox-content" onClick={(e) => e.stopPropagation()}>
            <button className="lightbox-close-btn" onClick={() => state.setActiveLightboxImg(null)}>
              <X size={18} />
            </button>
            <img src={state.activeLightboxImg} alt="Enlarged Closing Screenshot" />
          </div>
        </div>
      )}

      {/* Sidebar Navigation */}
      <Sidebar
        currentView={state.currentView}
        setCurrentView={state.setCurrentView}
        userProfile={state.userProfile}
        onOpenAuthModal={() => state.setShowAuthModal(true)}
        hasUnsyncedChanges={state.hasUnsyncedChanges}
      />

      {/* Main Content Area */}
      <div className="main-content">
        {/* Global Admin Broadcast Announcement Banner */}
        <AnnouncementBanner
          broadcast={state.activeBroadcast}
          onDismiss={state.handleDismissBroadcast}
        />

        {/* Top Header */}
        <Header
          currentView={state.currentView}
          setCurrentView={state.setCurrentView}
          timezone={state.timezone}
          onTimezoneChange={state.handleTimezoneChange}
          singleSessionAnalytics={state.singleSessionAnalytics}
          onExportCSV={state.handleExportCSV}
          onPrintReport={state.handlePrintReport}
          userProfile={state.userProfile}
          onOpenAuthModal={() => state.setShowAuthModal(true)}
          syncState={state.syncState}
          hasUnsyncedChanges={state.hasUnsyncedChanges}
          activeAccount={state.activeAccount}
          onOpenAccountsModal={() => state.setShowAccountsModal(true)}
        />

        {/* View Router Protected with Error Boundary + Lazy View Suspense */}
        <ErrorBoundary resetKey={state.currentView} onReset={() => state.setCurrentView('dashboard')}>
          <Suspense
            fallback={
              <div className="card view-skeleton-fallback">
                <div className="skeleton-line" style={{ width: '32%', height: '20px' }} />
                <div className="skeleton-line" style={{ width: '100%', height: '120px', marginTop: '14px' }} />
                <div className="skeleton-line" style={{ width: '100%', height: '220px', marginTop: '14px' }} />
              </div>
            }
          >
            <div className="view-fade-enter" key={state.currentView}>
          {state.currentView === 'singleSession' && (
            <SingleSessionView
              sessionDate={state.sessionDate}
              isLoadingSession={state.isLoadingSession}
              setSessionDate={state.setSessionDate}
              singleSessionAnalytics={state.singleSessionAnalytics}
              dailyStatsMap={state.dailyStatsMap}
              settings={state.settings}
              timezone={state.timezone}
              sessionTab={state.sessionTab}
              setSessionTab={state.setSessionTab}
              expandedStockFills={state.expandedStockFills}
              toggleStockFillDrawer={state.toggleStockFillDrawer}
              sessionScreenshots={state.sessionScreenshots}
              onAddScreenshots={state.handleInlineScreenshotSelect}
              onDeleteScreenshot={state.handleDeleteSessionScreenshot}
              onOpenLightbox={(img) => state.setActiveLightboxImg(img)}
              archivedJournalNote={state.archivedJournalNote}
              editingSessionLog={state.editingSessionLog}
              setEditingSessionLog={state.setEditingSessionLog}
              onSaveEditedSessionLog={state.handleSaveEditedSessionLog}
              onCopyRawLog={state.handleCopyRawLog}
              showSessionCalendar={state.showSessionCalendar}
              setShowSessionCalendar={state.setShowSessionCalendar}
              sessionPopYear={state.sessionPopYear}
              setSessionPopYear={state.setSessionPopYear}
              sessionPopMonth={state.sessionPopMonth}
              setSessionPopMonth={state.setSessionPopMonth}
              sessionCalendarRef={state.sessionCalendarRef}
              smoothIntradayChartOptions={smoothIntradayChartOptions}
            />
          )}

          {state.currentView === 'dashboard' && (
            <DashboardView
              dashboardMonthFilter={state.dashboardMonthFilter}
              setDashboardMonthFilter={state.setDashboardMonthFilter}
              availableMonths={state.availableMonths}
              handlePrevMonth={state.handlePrevMonth}
              handleNextMonth={state.handleNextMonth}
              filteredDashboardAnalytics={state.filteredDashboardAnalytics}
              hourlyAnalytics={state.hourlyAnalytics}
              settings={state.settings}
              timezone={state.timezone}
              smoothEquityChartOptions={smoothEquityChartOptions}
            />
          )}

          {state.currentView === 'ecnAnalytics' && (
            <ECNAnalyticsView
              globalECNAnalytics={state.globalECNAnalytics}
            />
          )}

          {state.currentView === 'stockAnalysis' && (
            <StockAnalysisView
              stockViewMode={state.stockViewMode}
              setStockViewMode={state.setStockViewMode}
              tickerStats={state.overallAnalytics?.tickerStats || []}
              selectedStockTicker={state.selectedStockTicker}
              setSelectedStockTicker={state.setSelectedStockTicker}
              stockMarketMeta={state.stockMarketMeta}
              onRefreshStockMeta={state.handleRefreshStockMeta}
              customStockSearchInput={state.customStockSearchInput}
              setCustomStockSearchInput={state.setCustomStockSearchInput}
              selectedStockPersonalHistory={state.selectedStockPersonalHistory}
              settings={state.settings}
              timezone={state.timezone}
              onInspectSession={(date) => {
                state.setSessionDate(date);
                state.setCurrentView('singleSession');
              }}
            />
          )}

          {state.currentView === 'heatmap' && (
            <HeatmapView
              heatmapData={state.heatmapData}
              heatmapActiveOnly={state.heatmapActiveOnly}
              setHeatmapActiveOnly={state.setHeatmapActiveOnly}
              dailyStatsMap={state.dailyStatsMap}
              getHeatmapDayColor={state.getHeatmapDayColor}
              selectedHeatmapYear={state.selectedHeatmapYear}
              setSelectedHeatmapYear={state.setSelectedHeatmapYear}
              availableYears={state.availableYears}
              settings={state.settings}
              onSelectDate={(date) => {
                state.setSessionDate(date);
                state.setCurrentView('singleSession');
              }}
            />
          )}

          {state.currentView === 'pasteLogs' && (
            <ImportLogsView
              selectedDate={state.selectedDate}
              setSelectedDate={state.setSelectedDate}
              showImportCalendar={state.showImportCalendar}
              setShowImportCalendar={state.setShowImportCalendar}
              importPopYear={state.importPopYear}
              setImportPopYear={state.setImportPopYear}
              importPopMonth={state.importPopMonth}
              setImportPopMonth={state.setImportPopMonth}
              importCalendarRef={state.importCalendarRef}
              dailyStatsMap={state.dailyStatsMap}
              settings={state.settings}
              onSaveSettings={state.handleSaveSettings}
              pastedText={state.pastedText}
              setPastedText={state.setPastedText}
              onPasteChange={state.handlePasteChange}
              pendingScreenshots={state.pendingScreenshots}
              setPendingScreenshots={state.setPendingScreenshots}
              onFileSelect={state.handleFileSelect}
              onRemovePendingScreenshot={state.handleRemovePendingScreenshot}
              onTriggerPreImport={state.handleTriggerPreImport}
              onTriggerManualPreImport={state.handleTriggerManualPreImport}
              onSaveManualSession={state.handleSaveManualSession}
              logs={state.logs}
              onInspectSession={(date) => {
                state.setSessionDate(date);
                state.setCurrentView('singleSession');
              }}
              onDeleteLog={state.handleDeleteLog}
            />
          )}

          {state.currentView === 'settings' && (
            <SettingsView
              settings={state.settings}
              availableMonths={state.availableMonths}
              onSaveSettings={state.handleSaveSettings}
              timezone={state.timezone}
              onTimezoneChange={state.handleTimezoneChange}
              updateStatus={state.updateStatus}
              checkingUpdate={state.checkingUpdate}
              availableUpdateVersion={state.availableUpdateVersion}
              isInstallingUpdate={state.isInstallingUpdate}
              downloadProgress={state.downloadProgress}
              onManualCheckUpdate={state.handleManualCheckUpdate}
              onInstallUpdate={state.handleInstallUpdate}
              onExportBackup={state.handleExportBackup}
              onImportBackup={state.handleImportBackup}
              userProfile={state.userProfile}
              onOpenAuthModal={() => state.setShowAuthModal(true)}
              licenseCheck={state.licenseCheck}
              workstationId={state.workstationId}
            />
          )}
            </div>
          </Suspense>
        </ErrorBoundary>

        {renderSharedModals()}
      </div>
    </div>
  );
}
