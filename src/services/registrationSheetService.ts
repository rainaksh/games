import {
  PlayerPrivateInfo,
  PlayerProfile,
  RegistrationSheetRow,
  RgsSystemConfig,
} from '../types/ioisplay';
import {
  appendToSpreadsheet,
  exportUsersToGoogleSheet,
  getWorkspaceToken,
  readSpreadsheetMetadataAndValues,
  updateSpreadsheetRowValues,
} from './googleWorkspaceService';
import { saveRgsSystemConfig } from '../firebase/playerService';

export const REGISTRATION_SHEET_HEADERS = [
  'UID',
  'User ID',
  'Username',
  'Display Name',
  'Full Name',
  'Room ID',
  'Phone',
  'Email',
  'Account Track',
  'Selected Plan',
  'Requested Plan',
  'Approval Status',
  'Admin Note',
  'Sponsor ID',
  'UPI ID',
  'Payment UTR',
  'City / State',
  'Coins',
  'Banned',
  'Registered At',
];

export interface RegistrationRecordSource {
  uid: string;
  player: PlayerProfile;
  priv: PlayerPrivateInfo | null;
  phone: string;
  email: string;
}

function formatCreatedAtIso(createdAt: unknown): string {
  if (!createdAt) return new Date().toISOString();
  if (typeof createdAt === 'number') return new Date(createdAt).toISOString();
  if (createdAt instanceof Date) return createdAt.toISOString();
  if (typeof createdAt === 'object') {
    const maybe = createdAt as { toDate?: () => Date; seconds?: number };
    if (typeof maybe.toDate === 'function') {
      try {
        return maybe.toDate().toISOString();
      } catch {
        return new Date().toISOString();
      }
    }
    if (typeof maybe.seconds === 'number') {
      return new Date(maybe.seconds * 1000).toISOString();
    }
  }
  return new Date().toISOString();
}

export function buildRegistrationSheetRowValues(rec: RegistrationRecordSource): (string | number)[] {
  const u = rec.player;
  const priv = rec.priv;
  return [
    u.uid,
    u.playerCode || '',
    `@${u.username || ''}`,
    u.displayName || '',
    priv?.fullName || u.displayName || '',
    u.roomId || '',
    rec.phone || priv?.phone || '',
    rec.email || priv?.email || '',
    u.accountType || 'free_gaming',
    u.selectedPlanId || 'free_gaming',
    u.requestedPlanId || '',
    u.approvalStatus || 'active',
    u.adminNote || '',
    u.sponsorId || priv?.sponsorInput || '',
    priv?.upiAddress || '',
    priv?.paymentRef || '',
    priv?.cityState || u.country || '',
    u.coins ?? 0,
    u.isBanned ? 'YES' : 'NO',
    formatCreatedAtIso(u.createdAt),
  ];
}

export function parseSheetValuesToRows(values: string[][]): RegistrationSheetRow[] {
  if (!values || values.length <= 1) return [];
  const rows: RegistrationSheetRow[] = [];
  for (let idx = 1; idx < values.length; idx++) {
    const cells = values[idx] || [];
    const uid = (cells[0] || '').trim();
    if (!uid) continue;
    rows.push({
      rowNumber: idx + 1,
      uid,
      playerCode: cells[1] || '',
      username: cells[2] || '',
      displayName: cells[3] || '',
      fullName: cells[4] || '',
      roomId: cells[5] || '',
      phone: cells[6] || '',
      email: cells[7] || '',
      accountType: cells[8] || 'free_gaming',
      selectedPlanId: cells[9] || 'free_gaming',
      requestedPlanId: cells[10] || '',
      approvalStatus: (cells[11] || 'active').toLowerCase(),
      adminNote: cells[12] || '',
      sponsorId: cells[13] || '',
      upiAddress: cells[14] || '',
      paymentRef: cells[15] || '',
      cityState: cells[16] || '',
      coins: cells[17] || '0',
      isBanned: cells[18] || 'NO',
      registeredAt: cells[19] || '',
    });
  }
  return rows;
}

/**
 * Creates a brand-new dedicated Google Sheet for RGS user registrations and saves
 * its spreadsheetId + URL into system_config/rgs_platform so auto-export & Admin
 * Share a single authoritative Sheet across devices.
 */
export async function createDedicatedRegistrationSheet(
  systemConfig: RgsSystemConfig,
  records: RegistrationRecordSource[]
): Promise<{
  spreadsheetId: string;
  spreadsheetUrl: string;
  sheetTitle: string;
  exportedCount: number;
  rows: RegistrationSheetRow[];
}> {
  const matrix: (string | number)[][] = [
    REGISTRATION_SHEET_HEADERS,
    ...records.map(buildRegistrationSheetRowValues),
  ];

  const created = await exportUsersToGoogleSheet({
    title: 'RGS Master User Registrations Sheet',
    rows: matrix,
  });

  const nowIso = new Date().toISOString();
  await saveRgsSystemConfig({
    ...systemConfig,
    registrationSheetId: created.spreadsheetId,
    registrationSheetUrl: created.spreadsheetUrl,
    registrationSheetAutoExport: true,
    registrationSheetLastSyncIso: nowIso,
  });

  const fetched = await fetchDedicatedSheetRecords(created.spreadsheetId);
  return {
    spreadsheetId: created.spreadsheetId,
    spreadsheetUrl: created.spreadsheetUrl,
    sheetTitle: created.sheetTitle,
    exportedCount: records.length,
    rows: fetched.rows,
  };
}

/**
 * Fetches live rows directly from the dedicated Google Sheet.
 */
export async function fetchDedicatedSheetRecords(spreadsheetId: string): Promise<{
  spreadsheetId: string;
  spreadsheetUrl: string;
  title: string;
  firstSheetTitle: string;
  rows: RegistrationSheetRow[];
}> {
  const data = await readSpreadsheetMetadataAndValues(spreadsheetId, 'A1:T1000');
  return {
    spreadsheetId: data.spreadsheetId,
    spreadsheetUrl:
      data.spreadsheetUrl || `https://docs.google.com/spreadsheets/d/${data.spreadsheetId}/edit`,
    title: data.title,
    firstSheetTitle: data.firstSheetTitle,
    rows: parseSheetValuesToRows(data.rows),
  };
}

/**
 * Automatically exports any newly registered users in Firestore whose UIDs are not yet
 * present in the dedicated Google Sheet. Returns the updated sheet rows & newly exported count.
 */
export async function autoExportNewRegistrationsToSheet(params: {
  spreadsheetId: string;
  systemConfig: RgsSystemConfig;
  records: RegistrationRecordSource[];
  syncMetadataTimestamp?: boolean;
}): Promise<{
  newlyExportedCount: number;
  rows: RegistrationSheetRow[];
  firstSheetTitle: string;
  spreadsheetUrl: string;
}> {
  const current = await fetchDedicatedSheetRecords(params.spreadsheetId);
  const existingUids = new Set(current.rows.map((r) => r.uid));

  const missingRecords = params.records.filter(
    (rec) => rec.uid && !existingUids.has(rec.uid)
  );

  if (missingRecords.length > 0) {
    const toAppend = missingRecords.map(buildRegistrationSheetRowValues);
    await appendToSpreadsheet(params.spreadsheetId, toAppend);
  }

  if (params.syncMetadataTimestamp !== false && missingRecords.length > 0) {
    await saveRgsSystemConfig({
      ...params.systemConfig,
      registrationSheetId: params.spreadsheetId,
      registrationSheetUrl:
        params.systemConfig.registrationSheetUrl || current.spreadsheetUrl,
      registrationSheetAutoExport: params.systemConfig.registrationSheetAutoExport !== false,
      registrationSheetLastSyncIso: new Date().toISOString(),
    }).catch(() => undefined);
  }

  const refreshed =
    missingRecords.length > 0 ? await fetchDedicatedSheetRecords(params.spreadsheetId) : current;

  return {
    newlyExportedCount: missingRecords.length,
    rows: refreshed.rows,
    firstSheetTitle: refreshed.firstSheetTitle,
    spreadsheetUrl: refreshed.spreadsheetUrl,
  };
}

/**
 * Updates a specific user's row in the dedicated Google Sheet immediately when Admin approves/rejects in Firestore.
 */
export async function syncUserRecordBackToSheet(params: {
  spreadsheetId: string;
  record: RegistrationRecordSource;
}): Promise<boolean> {
  if (!getWorkspaceToken() || !params.spreadsheetId) return false;
  try {
    const sheetData = await fetchDedicatedSheetRecords(params.spreadsheetId);
    const match = sheetData.rows.find((r) => r.uid === params.record.uid);
    const rowValues = buildRegistrationSheetRowValues(params.record);

    if (match) {
      await updateSpreadsheetRowValues({
        spreadsheetId: params.spreadsheetId,
        sheetTitle: sheetData.firstSheetTitle,
        rowNumber: match.rowNumber,
        rowValues,
      });
    } else {
      await appendToSpreadsheet(params.spreadsheetId, [rowValues]);
    }
    return true;
  } catch {
    return false;
  }
}

/**
 * Best-effort immediate export hook called right after user registration if the current
 * browser session happens to have an active Google Workspace OAuth token.
 * When no token is present (normal member browser), Firestore still stores the complete
 * registration and autoExportNewRegistrationsToSheet picks it up automatically for Admin.
 */
export async function tryImmediateRegistrationSheetExport(
  sheetId: string | undefined,
  profile: PlayerProfile,
  priv?: PlayerPrivateInfo | null
): Promise<boolean> {
  if (!sheetId || !getWorkspaceToken()) return false;
  try {
    const row = buildRegistrationSheetRowValues({
      uid: profile.uid,
      player: profile,
      priv: priv || null,
      phone: priv?.phone || '',
      email: priv?.email || '',
    });
    const existing = await fetchDedicatedSheetRecords(sheetId);
    if (!existing.rows.some((r) => r.uid === profile.uid)) {
      await appendToSpreadsheet(sheetId, [row]);
    }
    return true;
  } catch {
    return false;
  }
}
