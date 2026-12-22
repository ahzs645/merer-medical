import { DocumentArrowDownIcon } from '@heroicons/react/24/outline';

import { CheckboxField } from './CheckboxField';
import { OtherDownloadDoors } from '../../../shared/components/OtherDownloadDoors';
import { useInterfaceLanguage } from '../../../app/providers/InterfaceLanguageProvider';

export function RecordPackageCard({
  includeAttachments,
  setIncludeAttachments,
  includeAuditTrail,
  setIncludeAuditTrail,
  passwordProtect,
  setPasswordProtect,
  exportPassphrase,
  setExportPassphrase,
  exportBusy,
  exportError,
  downloadRecordPackage,
}: {
  includeAttachments: boolean;
  setIncludeAttachments: (checked: boolean) => void;
  includeAuditTrail: boolean;
  setIncludeAuditTrail: (checked: boolean) => void;
  passwordProtect: boolean;
  setPasswordProtect: (checked: boolean) => void;
  exportPassphrase: string;
  setExportPassphrase: (value: string) => void;
  exportBusy: boolean;
  exportError?: string | null;
  downloadRecordPackage: () => void;
}) {
  const { t } = useInterfaceLanguage();
  return (
    <div>
      <p className="text-sm text-gray-600">
        {t(
          'A file with all of this person’s records, not only what you chose above. Your visit notes are in the summary, not in this file.',
        )}
      </p>
      <div className="mt-3 grid gap-2">
        <CheckboxField
          checked={includeAttachments}
          label="Include embedded PDFs and attachments"
          onChange={setIncludeAttachments}
        />
        <CheckboxField
          checked={includeAuditTrail}
          label="Include audit trail"
          onChange={setIncludeAuditTrail}
        />
        <CheckboxField
          checked={passwordProtect}
          label="Password-protect package"
          onChange={setPasswordProtect}
        />
        {passwordProtect ? (
          <label className="block text-sm">
            <span className="font-medium text-gray-700">Export password</span>
            <input
              type="password"
              value={exportPassphrase}
              onChange={(event) => setExportPassphrase(event.target.value)}
              className="mt-1 block w-full rounded-md border-gray-300 text-sm shadow-sm focus:border-primary focus:ring-primary"
            />
          </label>
        ) : null}
        <button
          type="button"
          onClick={downloadRecordPackage}
          disabled={exportBusy || (passwordProtect && !exportPassphrase.trim())}
          className="mt-1 inline-flex min-h-9 w-fit items-center gap-2 rounded-md bg-primary px-3 py-2 text-sm font-semibold text-white shadow-sm hover:bg-primary-700 disabled:cursor-not-allowed disabled:bg-gray-300"
        >
          <DocumentArrowDownIcon className="h-4 w-4" />
          {exportBusy ? 'Preparing...' : 'Download .emrpkg'}
        </button>
      </div>
      {exportError && (
        <p role="alert" className="mt-3 text-sm text-red-700">
          {t(exportError)}
        </p>
      )}
      <OtherDownloadDoors from="visit-prep" />
    </div>
  );
}
