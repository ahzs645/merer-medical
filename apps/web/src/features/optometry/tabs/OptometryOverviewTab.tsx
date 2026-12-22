import { CurrentPrescriptionPanel } from '../components/CurrentPrescriptionPanel';
import { OptometryCheckupHistoryPanel } from '../components/OptometryCheckupHistoryPanel';
import { OptometryQuickAdd } from '../components/OptometryQuickAdd';
import { useOptometryContext } from '../hooks/useOptometryContext';

/** The numbers on your glasses and your last eye exam; the tabs hold the rest. */
export function OptometryOverviewTab() {
  const { records } = useOptometryContext();

  return (
    <>
      <CurrentPrescriptionPanel records={records} />
      <OptometryCheckupHistoryPanel records={records} latestOnly />
      <OptometryQuickAdd />
    </>
  );
}
