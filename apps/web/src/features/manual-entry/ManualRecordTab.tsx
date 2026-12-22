import { useLocation } from 'react-router-dom';

import { AppPage } from '../../shared/components/AppPage';
import { ConfirmDeleteDialog } from '../../shared/components/ConfirmDeleteDialog';
import { useUnsavedChangesGuard } from '../../shared/hooks/useUnsavedChangesGuard';
import { RecordPageHeader } from '../../shared/components/records/RecordPageHeader';
import { ALL_RECORD_CATEGORIES } from '../records/recordCategories';
import { ManualRecordForm } from './ManualRecordForm';
import { useManualRecordForm } from './hooks/useManualRecordForm';

/** A link to another "Add …" from here starts that form, not this one renamed. */
export function ManualRecordTab() {
  const { pathname, search } = useLocation();
  return <ManualRecordPage key={`${pathname}${search}`} />;
}

function ManualRecordPage() {
  const form = useManualRecordForm();
  const { t, isEditing, presetAddTitle, returnTo, isDirty, markClean } = form;
  const unsaved = useUnsavedChangesGuard({ isDirty, markClean });

  // "Add medication" used to land on a page headed "Add record" with no way
  // back except the browser button. `returnTo` already names the page whose
  // button you pressed and the record categories already name that route, so
  // both the title and the way out were handed to us and dropped. This uses
  // RecordPageHeader rather than GenericBanner only because the alias exposes
  // no back-link slot.
  const backCategory = ALL_RECORD_CATEGORIES.find(
    (category) => category.to === returnTo,
  );
  const title = isEditing
    ? t('Edit record')
    : presetAddTitle || t('Add record');

  return (
    <AppPage
      banner={
        <RecordPageHeader
          title={title}
          backLink={
            returnTo
              ? {
                  to: returnTo,
                  label: backCategory ? t(backCategory.label) : t('Back'),
                }
              : undefined
          }
        />
      }
    >
      <ManualRecordForm form={form} />
      <ConfirmDeleteDialog
        open={unsaved.asking}
        title={t('Discard unsaved changes?')}
        body={t('What you have typed here is not saved yet.')}
        confirmLabel={t('Discard')}
        cancelLabel={t('Keep editing')}
        onConfirm={unsaved.discard}
        onCancel={unsaved.keepEditing}
      />
    </AppPage>
  );
}
