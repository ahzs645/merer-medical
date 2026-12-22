import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { useUser } from '../../app/providers/UserProvider';
import { useInterfaceLanguage } from '../../app/providers/InterfaceLanguageProvider';
import { Disclosure } from '../../shared/components/Disclosure';
import { AppPage } from '../../shared/components/AppPage';
import { RecordHeaderButton } from '../../shared/components/records/RecordPageHeader';
import {
  DocumentArrowDownIcon,
  DocumentTextIcon,
  PrinterIcon,
} from '@heroicons/react/24/outline';
import { PacketContentsCard } from './components/PacketContentsCard';
import { SummaryPreview } from './components/SummaryPreview';
import { LocalFileViewer } from './components/LocalFileViewer';
import { ProviderPacketCard } from './components/ProviderPacketCard';
import { RecordPackageCard } from './components/RecordPackageCard';
import { VisitPrepBanner } from './components/VisitPrepBanner';
import { VisitQuestionsCard } from './components/VisitQuestionsCard';
import { usePacketOptions } from './hooks/usePacketOptions';
import { useRecordPackageExport } from './hooks/useRecordPackageExport';
import { useVisitPrepPacket } from './hooks/useVisitPrepPacket';
import { useVisitQuestions } from './hooks/useVisitQuestions';
import {
  buildPacketHtml,
  buildPacketMarkdown,
  downloadBlob,
  filenameDate,
} from './utils/packetExport';

export function VisitPrepTab() {
  const user = useUser();
  const { t } = useInterfaceLanguage();
  const { packet, status } = useVisitPrepPacket();
  const { packetOptions, updatePacketOption } = usePacketOptions();
  const {
    questions,
    visitPurpose,
    updateVisitPurpose,
    questionsSavedAt,
    questionsSaveStatus,
    saveQuestions,
    updateQuestions,
  } = useVisitQuestions();
  const recordPackageExport = useRecordPackageExport();
  const [previewOpen, setPreviewOpen] = useState(false);

  useEffect(() => {
    // Printing must not inherit the app shell's fixed height or nested scroll
    // clipping. The packet portal has a normal document flow for pagination.
    document.documentElement.classList.add('visit-prep-print-view');
    return () =>
      document.documentElement.classList.remove('visit-prep-print-view');
  }, []);

  const patientName = [user.first_name, user.last_name]
    .filter(Boolean)
    .join(' ');

  function downloadMarkdownPacket() {
    if (status !== 'success') return;
    const packetText = buildPacketMarkdown({
      packet,
      questions,
      visitPurpose,
      patientName,
      generatedAt: new Date(),
      options: packetOptions,
    });
    downloadBlob(
      new Blob([packetText], { type: 'text/markdown;charset=utf-8' }),
      `visit-prep-${filenameDate(new Date())}.md`,
    );
  }

  function downloadHtmlPacket() {
    if (status !== 'success') return;
    const html = buildPacketHtml({
      packet,
      questions,
      visitPurpose,
      patientName,
      generatedAt: new Date(),
      options: packetOptions,
    });
    downloadBlob(
      new Blob([html], { type: 'text/html;charset=utf-8' }),
      `visit-prep-${filenameDate(new Date())}.html`,
    );
  }

  return (
    <AppPage banner={<VisitPrepBanner />} allowHeaderScroll>
      <div className="h-full overflow-y-auto bg-gray-50 print:h-auto print:overflow-visible print:bg-white">
        <div className="mx-auto grid w-full max-w-7xl grid-cols-1 gap-4 px-4 py-4 pb-24 sm:px-6 lg:px-8 print:max-w-none print:px-0 print:py-0">
          <VisitQuestionsCard
            visitPurpose={visitPurpose}
            updateVisitPurpose={updateVisitPurpose}
            questions={questions}
            updateQuestions={updateQuestions}
            questionsSavedAt={questionsSavedAt}
            questionsSaveStatus={questionsSaveStatus}
            saveQuestions={saveQuestions}
            includeQuestions={packetOptions.includeQuestions}
          />

          <section className="print:hidden">
            <PacketContentsCard
              packetOptions={packetOptions}
              updatePacketOption={updatePacketOption}
            />
          </section>

          <section
            className="rounded-md bg-white p-4 shadow-sm ring-1 ring-gray-200 print:hidden"
            aria-labelledby="visit-download-heading"
          >
            <h2
              id="visit-download-heading"
              className="text-base font-semibold text-gray-900"
            >
              {t('Your summary')}
            </h2>
            <p
              role={status === 'error' ? 'alert' : 'status'}
              className="text-sm text-gray-600"
            >
              {status === 'success'
                ? t('Nothing is sent to anyone.')
                : status === 'error'
                  ? t(
                      'Unable to load records for this profile. Reload the page to try again.',
                    )
                  : t('Loading records for this profile…')}
            </p>
            <fieldset
              className="mt-3 flex flex-wrap gap-2 disabled:opacity-50"
              disabled={status !== 'success'}
            >
              <legend className="sr-only">{t('Your summary')}</legend>
              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex min-h-9 items-center gap-2 rounded-md bg-primary px-3 py-2 text-sm font-semibold text-white shadow-sm hover:bg-primary-700"
              >
                <PrinterIcon className="h-4 w-4" aria-hidden="true" />
                {t('Print / PDF')}
              </button>
              <button
                type="button"
                aria-expanded={previewOpen}
                onClick={() => setPreviewOpen((open) => !open)}
                className="inline-flex min-h-9 items-center rounded-md bg-white px-3 py-2 text-sm font-semibold text-primary-700 ring-1 ring-inset ring-gray-300 hover:bg-gray-50"
              >
                {previewOpen ? t('Hide preview') : t('Show preview')}
              </button>
            </fieldset>
            {previewOpen && status === 'success' ? (
              <SummaryPreview
                packet={packet}
                questions={questions}
                visitPurpose={visitPurpose}
                patientName={patientName}
                packetOptions={packetOptions}
              />
            ) : null}
            <Disclosure title={t('Other formats')} className="mt-2">
              <fieldset
                className="flex flex-wrap gap-2 disabled:opacity-50"
                disabled={status !== 'success'}
              >
                <legend className="sr-only">{t('Summary format')}</legend>
                <RecordHeaderButton
                  onClick={downloadHtmlPacket}
                  label={t('Download HTML')}
                  icon={DocumentTextIcon}
                />
                <RecordHeaderButton
                  onClick={downloadMarkdownPacket}
                  label={t('Download Markdown')}
                  icon={DocumentArrowDownIcon}
                />
              </fieldset>
            </Disclosure>
          </section>

          <div className="divide-y divide-gray-100 rounded-md bg-white px-4 py-1 shadow-sm ring-1 ring-gray-200 print:hidden">
            <Disclosure title={t('Download a record package instead')}>
              <RecordPackageCard {...recordPackageExport} />
            </Disclosure>
            <Disclosure title={t('Look at a file from this device')}>
              <LocalFileViewer />
            </Disclosure>
          </div>

          {createPortal(
            <div className="visit-prep-print-packet hidden print:block">
              <ProviderPacketCard
                user={user}
                status={status}
                packet={packet}
                packetOptions={packetOptions}
                questions={questions}
                visitPurpose={visitPurpose}
              />
            </div>,
            document.body,
          )}
        </div>
      </div>
    </AppPage>
  );
}
