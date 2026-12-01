import { useCallback } from 'react';
import { formatTimeLabel } from '../parser';
import { createFullBackupSnapshot, restoreBackupSnapshot } from '../services/storageService';

/**
 * Handles CSV export, print report, and full JSON backup export/restore.
 */
export function useSessionBackupActions({
  singleSessionAnalytics,
  sessionDate,
  timezone,
  activeAccountId,
  showToast
}) {
  const handleExportCSV = useCallback(() => {
    if (!singleSessionAnalytics || !singleSessionAnalytics.allExecutions) return;
    const headers = ["Timestamp", "Action", "Symbol", "Qty", "Price", "Route", "OrderDesc"];
    const rows = singleSessionAnalytics.allExecutions.map(e => [
      formatTimeLabel(e.dateObj, timezone),
      e.action,
      e.symbol,
      e.execQty,
      e.execPrice,
      e.route,
      `"${(e.orderDesc || '').replace(/"/g, '""')}"`
    ]);
    const csvString = [headers.join(","), ...rows.map(r => r.join(","))].join("\n");
    const blob = new Blob([csvString], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.setAttribute("href", url);
    link.setAttribute("download", `HammerPro_Trades_${sessionDate}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    showToast("CSV export downloaded!", "success");
  }, [singleSessionAnalytics, sessionDate, timezone, showToast]);

  const handlePrintReport = useCallback(() => {
    window.print();
  }, []);

  const handleExportBackup = useCallback(async () => {
    try {
      const snapshot = await createFullBackupSnapshot(activeAccountId);
      const blob = new Blob([JSON.stringify(snapshot, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      const accountSuffix = activeAccountId && activeAccountId !== 'default' ? `_${activeAccountId}` : '';
      link.download = `HammerPro_Backup${accountSuffix}_${new Date().toISOString().slice(0, 10)}.json`;
      link.click();
      URL.revokeObjectURL(url);
      showToast("Full backup archive downloaded!", "success");
    } catch (err) {
      showToast("Backup export failed.", "error");
    }
  }, [showToast, activeAccountId]);

  const handleImportBackup = useCallback(async (e) => {
    const file = e.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = async (evt) => {
      try {
        const parsed = JSON.parse(evt.target.result);
        const res = await restoreBackupSnapshot(parsed);
        if (res) {
          showToast("Backup restored! Reloading data...", "success");
          setTimeout(() => window.location.reload(), 1200);
        }
      } catch (err) {
        showToast("Failed to parse backup JSON file.", "error");
      }
    };
    reader.readAsText(file);
  }, [showToast]);

  return {
    handleExportCSV,
    handlePrintReport,
    handleExportBackup,
    handleImportBackup
  };
}
