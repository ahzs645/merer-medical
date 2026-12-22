import { useEffect, useMemo, useState } from 'react';

import { useRxDb } from '../../app/providers/RxDbProvider';
import { useUser } from '../../app/providers/UserProvider';
import { ClinicalDocument } from '../../models/clinical-document/ClinicalDocument.type';
import { referenceSex } from '../../shared/utils/administrativeGender';
import { ageInYears } from '../../shared/utils/birthday';
import { getFhirResource } from '../../shared/utils/fhirResource';
import { conceptCodes, firstText } from '../../shared/utils/fhirText';
import { useRecordChangeTick } from '../../shared/utils/recordChangeSignal';
import {
  mapImmunizationDocument,
  wasGiven,
} from '../immunizations/utils/immunizationRecords';
import {
  appliesToPatient,
  evaluateReminder,
  MAINTENANCE_RULES,
  MaintenanceRule,
  Reminder,
  RuleEvidence,
} from './rules';

function recordDate(
  r: Record<string, unknown>,
  doc: ClinicalDocument,
): string | undefined {
  return (
    (r['occurrenceDateTime'] as string) ||
    (r['effectiveDateTime'] as string) ||
    (r['performedDateTime'] as string) ||
    (typeof r['date'] === 'string' ? (r['date'] as string) : undefined) ||
    doc.metadata?.date
  );
}

function latest(dates: (string | undefined)[]): string | undefined {
  return dates
    .filter((d): d is string => Boolean(d))
    .sort((a, b) => b.localeCompare(a))[0];
}

export function useReminders() {
  const db = useRxDb();
  const user = useUser();
  // Refetch when records land — a portal sync or an .emrpkg import
  // writes straight to the collection, and this page reads it once.
  const recordChangeTick = useRecordChangeTick();
  const [reminders, setReminders] = useState<Reminder[]>([]);
  const [status, setStatus] = useState<'loading' | 'success'>('loading');

  useEffect(() => {
    let mounted = true;
    async function load() {
      setStatus('loading');
      const now = new Date();
      const age = ageInYears(user.birthday, now);
      const sex = referenceSex(user.gender);

      const fetch = async (rt: string) =>
        (
          await db.clinical_documents
            .find({
              selector: {
                user_id: user.id,
                'data_record.resource_type': rt,
              },
            })
            .exec()
        ).map((d) => d.toMutableJSON() as ClinicalDocument);

      const [immunizations, observations, procedures] = await Promise.all([
        fetch('immunization'),
        fetch('observation'),
        fetch('procedure'),
      ]);
      if (!mounted) return;

      const doses = immunizations
        .map((doc) => mapImmunizationDocument(doc))
        .filter(wasGiven);
      const obs = observations.map((doc) => {
        const r = getFhirResource<Record<string, unknown>>(doc);
        return {
          loinc: [
            ...(doc.metadata?.loinc_coding ?? []),
            ...conceptCodes(r['code']),
          ],
          date: recordDate(r, doc),
        };
      });
      const procs = procedures.map((doc) => {
        const r = getFhirResource<Record<string, unknown>>(doc);
        return {
          name: (
            doc.metadata?.display_name ||
            firstText(r['code']) ||
            ''
          ).toLowerCase(),
          date: recordDate(r, doc),
        };
      });

      const evidenceFor = (rule: MaintenanceRule): RuleEvidence => {
        const dates: (string | undefined)[] = [];
        if (rule.vaccineKeys) {
          doses.forEach((dose) => {
            if (dose.vaccineKeys.some((k) => rule.vaccineKeys?.includes(k))) {
              dates.push(dose.date);
            }
          });
        }
        if (rule.labLoinc) {
          obs.forEach((o) => {
            if (o.loinc.some((c) => rule.labLoinc?.includes(c))) {
              dates.push(o.date);
            }
          });
        }
        if (rule.procedureKeywords) {
          procs.forEach((p) => {
            if (rule.procedureKeywords?.some((k) => p.name.includes(k))) {
              dates.push(p.date);
            }
          });
        }
        // Two portals often report the same shot; one day is one dose.
        const days = [
          ...new Set(dates.map((d) => d?.slice(0, 10) ?? 'undated')),
        ].sort();
        return {
          lastDate: latest(dates),
          doseCount: days.length,
          ageAtFirstDose:
            days[0] && days[0] !== 'undated'
              ? ageInYears(user.birthday, new Date(days[0]))
              : undefined,
        };
      };

      const result = MAINTENANCE_RULES.filter((rule) =>
        appliesToPatient(rule, age, sex),
      ).map((rule) => evaluateReminder(rule, evidenceFor(rule), now));

      setReminders(result);
      setStatus('success');
    }
    load();
    return () => {
      mounted = false;
    };
  }, [db, user.id, user.birthday, user.gender, recordChangeTick]);

  return { reminders, status };
}

export function dismissedStorageKey(userId: string) {
  return `mere-medical:hm-dismissed:${userId}`;
}

export function readDismissed(userId: string): string[] {
  try {
    const raw = localStorage.getItem(dismissedStorageKey(userId));
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

/**
 * How many reminders are due or overdue and not dismissed. Alerts said "You're
 * all caught up" while this page listed overdue care.
 */
export function useMaintenanceActionCount(): number {
  const user = useUser();
  const { reminders } = useReminders();
  return useMemo(() => {
    const dismissed = readDismissed(user.id);
    return reminders.filter(
      ({ status, rule }) =>
        (status === 'overdue' || status === 'due') &&
        !dismissed.includes(rule.id),
    ).length;
  }, [reminders, user.id]);
}
